#!/usr/bin/env node
// Builds the minimal static bundle used by the native shells (Capacitor/Tauri).
// Copies only runtime files (no tests, no dev tooling) into dist-native/.

import { execFileSync } from 'node:child_process';
import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist-native');

const FILES = [
  'index.html',
  'style.css',
  'app.js',
  'config.js',
  'default-channels.mjs',
  'tournament-config.js',
  'support-config.js',
  'theme-init.js',
  'manifest.json',
  'privacy.html',
  'terms.html',
  'sw.js',
  'live.json',
  'version.json',
  '.nojekyll',
];

const DIRS = ['icons', 'fonts', 'scripts/lib'];

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const file of FILES) {
  await cp(path.join(ROOT, file), path.join(OUT, file));
}

for (const dir of DIRS) {
  await cp(path.join(ROOT, dir), path.join(OUT, dir), { recursive: true });
}

// Inject the Discord webhook into the copied bundle only, so the source file in
// the public repository keeps its empty placeholder. Uses the
// DISCORD_TOURNAMENT_WEBHOOK env var or a local .tournament-webhook file; with
// neither, tournament registration stays closed in the native build.
execFileSync(
  process.execPath,
  [path.join(ROOT, 'scripts', 'inject-tournament-webhook.mjs'), 'dist-native/tournament-config.js'],
  { stdio: 'inherit' }
);

console.log(`Native web bundle ready at ${path.relative(ROOT, OUT)}/`);
