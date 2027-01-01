// Unit tests for the protected production bundle (scripts/build-web.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWeb, RUNTIME_FILES } from '../scripts/build-web.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function listFiles(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(full, base)));
    } else {
      files.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return files;
}

test('build-web publishes only runtime files and obfuscates the main client logic', async () => {
  const out = await mkdtemp(path.join(os.tmpdir(), 'ylh-build-'));
  try {
    await buildWeb({ outDir: out, quiet: true });
    const files = (await listFiles(out)).sort();

    // Every runtime file (and every file the service worker caches) exists.
    for (const file of RUNTIME_FILES) {
      assert.ok(files.includes(file), `missing runtime file: ${file}`);
    }
    for (const asset of [
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/icon-maskable-512.png',
      'icons/apple-touch-icon.png',
      'fonts/cairo-arabic.woff2',
      'fonts/cairo-latin.woff2',
      'bg/promo-bg.webp',
    ]) {
      assert.ok(files.includes(asset), `missing asset: ${asset}`);
    }
    const sourceSw = await readFile(path.join(ROOT, 'sw.js'), 'utf8');
    const shellBlock = sourceSw.match(/const APP_SHELL = \[([\s\S]*?)\];/);
    assert.ok(shellBlock, 'APP_SHELL not found in sw.js');
    const shellPaths = [...shellBlock[1].matchAll(/\.\/([^'"]+)/g)].map((match) => match[1]);
    assert.ok(shellPaths.length >= 10);
    for (const shellPath of shellPaths) {
      assert.ok(files.includes(shellPath), `service worker caches a missing file: ${shellPath}`);
    }

    // Repository internals, tests, docs, tooling and secrets must never be deployed.
    for (const file of files) {
      assert.equal(file.startsWith('tests/'), false, `leaked test file: ${file}`);
      assert.equal(file.startsWith('worker/'), false, `leaked worker source: ${file}`);
      assert.equal(file.startsWith('.github/'), false, `leaked workflow: ${file}`);
      assert.equal(
        file.startsWith('scripts/') && !file.startsWith('scripts/lib/'),
        false,
        `leaked script: ${file}`,
      );
    }
    for (const forbidden of [
      'README.md',
      'DECISIONS.md',
      'BUILD.md',
      'package.json',
      'package-lock.json',
      'firestore.rules',
      'firebase.json',
      '.gitignore',
      '.tournament-webhook',
      'scripts/lib/discord-notify.mjs',
      'scripts/build-web.mjs',
      'tests/e2e.spec.mjs',
      'worker/index.js',
      'worker/wrangler.toml',
    ]) {
      assert.equal(files.includes(forbidden), false, `forbidden file in bundle: ${forbidden}`);
    }

    // app.js is transformed/obfuscated and no client file contains a Discord webhook URL.
    const appSource = await readFile(path.join(ROOT, 'app.js'), 'utf8');
    const appBuilt = await readFile(path.join(out, 'app.js'), 'utf8');
    assert.notEqual(appBuilt, appSource);
    assert.match(appBuilt, /_0x[0-9a-f]{4,}/);
    assert.equal(/discord\.com\/api\/webhooks\//.test(appBuilt), false);
    const tournamentConfigBuilt = await readFile(path.join(out, 'tournament-config.js'), 'utf8');
    assert.equal(/discord\.com\/api\/webhooks\//.test(tournamentConfigBuilt), false);
    assert.ok(tournamentConfigBuilt.includes('ylh-ai.yousefmagdy51.workers.dev/tournament'));

    // Every generated JS/CSS file carries the proprietary copyright banner.
    for (const file of [
      'app.js',
      'sw.js',
      'theme-init.js',
      'config.js',
      'tournament-config.js',
      'support-config.js',
      'default-channels.mjs',
      'scripts/lib/validate.mjs',
      'scripts/lib/merge.mjs',
      'scripts/lib/support.mjs',
      'scripts/lib/tournament.mjs',
      'style.css',
    ]) {
      const built = await readFile(path.join(out, file), 'utf8');
      assert.ok(built.startsWith('/*! Yousef Live Hub'), `missing copyright banner: ${file}`);
      assert.ok(built.includes('Yousef Magdy'), `missing copyright owner: ${file}`);
    }
    assert.equal(files.includes('LICENSE'), false, 'LICENSE is not a runtime file');

    // CSS is minified too.
    const styleSource = await readFile(path.join(ROOT, 'style.css'), 'utf8');
    const styleBuilt = await readFile(path.join(out, 'style.css'), 'utf8');
    assert.ok(styleBuilt.length < styleSource.length);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});
