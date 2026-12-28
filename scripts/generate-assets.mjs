#!/usr/bin/env node
// Generates branded launcher icons, adaptive icons, splash screens and store
// artwork for the Capacitor Android/iOS shells from a single vector source.
// Usage: npm run assets:generate

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (...parts) => path.join(ROOT, ...parts);

const COLORS = {
  blue: '#3F6EF6',
  mid: '#2E7BE8',
  teal: '#22B8D5',
  live: '#FF5C7A',
  white: '#FFFFFF',
  darkBg: '#070B14',
  darkText: '#EEF4FF',
  darkMuted: '#8FD8F2',
  lightBg: '#F2F6FC',
  lightText: '#0F172A',
  lightMuted: '#0E7490',
};

const GRADIENT_DEFS = `
  <linearGradient id="brand" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${COLORS.blue}"/>
    <stop offset="0.55" stop-color="${COLORS.mid}"/>
    <stop offset="1" stop-color="${COLORS.teal}"/>
  </linearGradient>
`;

// Brand mark (play button + live dot), centred on (0,0) in a 1024-unit box.
function mark(scale = 1) {
  return `<g transform="scale(${scale})">
    <polygon points="-108,-168 -108,168 164,0" fill="${COLORS.white}"/>
    <circle cx="170" cy="-192" r="86" fill="${COLORS.white}"/>
    <circle cx="170" cy="-192" r="56" fill="${COLORS.live}"/>
  </g>`;
}

function iconSvg({ rounded = false, foreground = false } = {}) {
  const background = foreground
    ? ''
    : rounded
      ? `<rect width="1024" height="1024" rx="220" fill="url(#brand)"/>`
      : `<rect width="1024" height="1024" fill="url(#brand)"/>`;
  const scale = foreground ? 0.84 : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
    <defs>${GRADIENT_DEFS}</defs>
    ${background}
    <g transform="translate(512 512)">${mark(scale)}</g>
  </svg>`;
}

function roundIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
    <defs>${GRADIENT_DEFS}</defs>
    <circle cx="512" cy="512" r="512" fill="url(#brand)"/>
    <g transform="translate(512 512)">${mark(1)}</g>
  </svg>`;
}

function backgroundSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
    <defs>${GRADIENT_DEFS}</defs>
    <rect width="1024" height="1024" fill="url(#brand)"/>
  </svg>`;
}

function splashSvg(width, height, { dark = true, withText = true } = {}) {
  const min = Math.min(width, height);
  const bg = dark ? COLORS.darkBg : COLORS.lightBg;
  const text = dark ? COLORS.darkText : COLORS.lightText;
  const muted = dark ? COLORS.darkMuted : COLORS.lightMuted;
  const glowA = dark ? '0.22' : '0.16';
  const glowB = dark ? '0.2' : '0.12';
  const cx = width / 2;
  const size = Math.round(min * 0.26);
  const cy = Math.round(height / 2 - min * 0.08);
  const rx = Math.round(size * 0.24);
  const x = Math.round(cx - size / 2);
  const y = Math.round(cy - size / 2);
  const markScale = (size / 1024) * 1;
  const titleSize = Math.round(min * 0.072);
  const subSize = Math.round(min * 0.028);
  const titleY = Math.round(cy + size / 2 + min * 0.115);
  const subY = Math.round(titleY + min * 0.075);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      ${GRADIENT_DEFS}
      <radialGradient id="glowA" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#22D3EE" stop-opacity="${glowA}"/>
        <stop offset="1" stop-color="#22D3EE" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glowB" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#6366F1" stop-opacity="${glowB}"/>
        <stop offset="1" stop-color="#6366F1" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="${bg}"/>
    <circle cx="${Math.round(width * 0.82)}" cy="${Math.round(height * 0.16)}" r="${Math.round(min * 0.62)}" fill="url(#glowA)"/>
    <circle cx="${Math.round(width * 0.12)}" cy="${Math.round(height * 0.86)}" r="${Math.round(min * 0.58)}" fill="url(#glowB)"/>
    <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="url(#brand)"/>
    <g transform="translate(${cx} ${cy}) scale(${markScale})">${mark(1)}</g>
    ${
      withText
        ? `<text x="${cx}" y="${titleY}" text-anchor="middle" font-family="Cairo, Segoe UI, Tahoma, sans-serif" font-weight="800" font-size="${titleSize}" fill="${text}">يوسف لايف هب</text>
    <text x="${cx}" y="${subY}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="600" font-size="${subSize}" letter-spacing="${Math.round(subSize * 0.28)}" fill="${muted}">YOUSEF LIVE HUB</text>`
        : ''
    }
  </svg>`;
}

function featureGraphicSvg() {
  const width = 1024;
  const height = 500;
  const size = 236;
  const cx = 822;
  const cy = height / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      ${GRADIENT_DEFS}
      <radialGradient id="glowA" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#22D3EE" stop-opacity="0.28"/>
        <stop offset="1" stop-color="#22D3EE" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glowB" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#6366F1" stop-opacity="0.28"/>
        <stop offset="1" stop-color="#6366F1" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="#070B14"/>
    <circle cx="840" cy="40" r="360" fill="url(#glowA)"/>
    <circle cx="90" cy="470" r="340" fill="url(#glowB)"/>
    <rect x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" rx="${Math.round(size * 0.24)}" fill="url(#brand)"/>
    <g transform="translate(${cx} ${cy}) scale(${size / 1024})">${mark(1)}</g>
    <text x="666" y="222" text-anchor="end" font-family="Cairo, Segoe UI, Tahoma, sans-serif" font-weight="800" font-size="86" fill="#EEF4FF">يوسف لايف هب</text>
    <text x="666" y="286" text-anchor="end" font-family="Cairo, Segoe UI, Tahoma, sans-serif" font-weight="600" font-size="34" fill="#A5D8F3">كل قنواتك وحالة اللايف في مكان واحد</text>
    <text x="666" y="340" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-weight="600" font-size="24" letter-spacing="5" fill="#22D3EE">YOUSEF LIVE HUB</text>
  </svg>`;
}

async function renderSvg(svg, width, height) {
  let pipeline = sharp(Buffer.from(svg), { density: 96 });
  if (width && height) pipeline = pipeline.resize(width, height);
  return pipeline.png().toBuffer();
}

async function writePng(file, buffer) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, buffer);
}

async function main() {
  // --- Source assets (committed, reusable) ---
  const iconOnly = await renderSvg(iconSvg(), 1024, 1024).then((b) => sharp(b).removeAlpha().png().toBuffer());
  const iconForeground = await renderSvg(iconSvg({ foreground: true }), 1024, 1024);
  const iconBackground = await renderSvg(backgroundSvg(), 1024, 1024).then((b) => sharp(b).removeAlpha().png().toBuffer());
  const splashDark = await renderSvg(splashSvg(2732, 2732, { dark: true }), 2732, 2732);
  const splashLight = await renderSvg(splashSvg(2732, 2732, { dark: false }), 2732, 2732);
  const featureGraphic = await renderSvg(featureGraphicSvg(), 1024, 500);

  await writePng(rel('assets', 'icon-only.png'), iconOnly);
  await writePng(rel('assets', 'icon-foreground.png'), iconForeground);
  await writePng(rel('assets', 'icon-background.png'), iconBackground);
  await writePng(rel('assets', 'splash-dark.png'), splashDark);
  await writePng(rel('assets', 'splash-light.png'), splashLight);
  await writePng(rel('assets', 'feature-graphic-1024x500.png'), featureGraphic);

  // --- Store artwork ---
  await writePng(rel('store', 'play-icon-512.png'), await sharp(iconOnly).resize(512, 512).png().toBuffer());
  await writePng(rel('store', 'icon-1024.png'), iconOnly);
  await writePng(rel('store', 'feature-graphic-1024x500.png'), featureGraphic);

  // --- Android ---
  const resDir = rel('android', 'app', 'src', 'main', 'res');
  const legacySizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  const adaptiveSizes = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
  const roundedIcon = await renderSvg(iconSvg({ rounded: true }), 1024, 1024);
  const roundIcon = await renderSvg(roundIconSvg(), 1024, 1024);

  for (const [density, size] of Object.entries(legacySizes)) {
    const dir = path.join(resDir, `mipmap-${density}`);
    await writePng(path.join(dir, 'ic_launcher.png'), await sharp(roundedIcon).resize(size, size).png().toBuffer());
    await writePng(path.join(dir, 'ic_launcher_round.png'), await sharp(roundIcon).resize(size, size).png().toBuffer());
  }
  for (const [density, size] of Object.entries(adaptiveSizes)) {
    const dir = path.join(resDir, `mipmap-${density}`);
    await writePng(
      path.join(dir, 'ic_launcher_foreground.png'),
      await sharp(iconForeground).resize(size, size).png().toBuffer()
    );
    await writePng(
      path.join(dir, 'ic_launcher_background.png'),
      await sharp(iconBackground).resize(size, size).png().toBuffer()
    );
  }

  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  await writeFile(path.join(resDir, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptiveXml);
  await writeFile(path.join(resDir, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptiveXml);
  await writeFile(
    path.join(resDir, 'values', 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${COLORS.blue}</color>
</resources>
`
  );

  const splashTargets = [
    ['drawable', 480, 320],
    ['drawable-land-mdpi', 480, 320],
    ['drawable-land-hdpi', 800, 480],
    ['drawable-land-xhdpi', 1280, 720],
    ['drawable-land-xxhdpi', 1600, 960],
    ['drawable-land-xxxhdpi', 1920, 1280],
    ['drawable-port-mdpi', 320, 480],
    ['drawable-port-hdpi', 480, 800],
    ['drawable-port-xhdpi', 720, 1280],
    ['drawable-port-xxhdpi', 960, 1600],
    ['drawable-port-xxxhdpi', 1280, 1920],
  ];
  for (const [folder, w, h] of splashTargets) {
    const buffer = await renderSvg(splashSvg(w, h, { dark: true }), w, h);
    await writePng(path.join(resDir, folder, 'splash.png'), buffer);
  }

  // --- iOS ---
  const iosAssets = rel('ios', 'App', 'App', 'Assets.xcassets');
  await writePng(path.join(iosAssets, 'AppIcon.appiconset', 'AppIcon-512@2x.png'), iconOnly);
  for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    await writePng(path.join(iosAssets, 'Splash.imageset', name), splashDark);
  }

  console.log('Brand assets generated: assets/, store/, android res, ios Assets.xcassets');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
