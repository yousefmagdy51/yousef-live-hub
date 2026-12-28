#!/usr/bin/env node
// Captures store-ready screenshots (dark/light) from the deployed PWA.
// Usage: npm run store:screenshots
// Optional: STORE_URL=http://127.0.0.1:4173/ npm run store:screenshots

import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'store', 'screenshots');
const URL = process.env.STORE_URL || 'https://yousefmagdy51.github.io/yousef-live-hub/';

const TARGETS = [
  { name: 'android-phone', width: 360, height: 800, scale: 3, secondary: 'login' }, // 1080x2400
  { name: 'ios-6.7', width: 430, height: 932, scale: 3, secondary: 'login' }, // 1290x2796
  { name: 'ios-ipad-13', width: 1024, height: 1366, scale: 2 }, // 2048x2732
  { name: 'desktop', width: 1440, height: 900, scale: 1 }, // 1440x900
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });

try {
  for (const target of TARGETS) {
    for (const theme of ['dark', 'light']) {
      const context = await browser.newContext({
        viewport: { width: target.width, height: target.height },
        deviceScaleFactor: target.scale,
        locale: 'ar-EG',
        colorScheme: theme,
        reducedMotion: 'reduce',
      });
      await context.addInitScript((value) => {
        try {
          window.localStorage.setItem('ylh-theme', value);
        } catch {
          // ignore
        }
      }, theme);
      const page = await context.newPage();
      await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('#public-channels-list .channel-card', { timeout: 30000 });
      await page.waitForFunction(
        (value) => document.documentElement.dataset.theme === value,
        theme
      );
      await page.evaluate(() => (document.fonts ? document.fonts.ready : true));
      await page.waitForTimeout(600);

      await page.screenshot({
        path: path.join(OUT, `${target.name}-${theme}-landing.png`),
        animations: 'disabled',
      });

      if (target.secondary === 'login') {
        await page.evaluate(() => {
          const card = document.getElementById('auth-card');
          if (!card) return;
          const y = card.getBoundingClientRect().top + window.scrollY - 16;
          window.scrollTo(0, Math.max(0, y));
        });
        await page.waitForTimeout(350);
        await page.screenshot({
          path: path.join(OUT, `${target.name}-${theme}-login.png`),
          animations: 'disabled',
        });
      }

      console.log(`captured ${target.name} ${theme}`);
      await context.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`Store screenshots ready in ${path.relative(ROOT, OUT)}/`);
