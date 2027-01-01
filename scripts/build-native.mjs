#!/usr/bin/env node
// Builds the minimal static bundle used by the native shells (Capacitor/Tauri).
// Copies only runtime files (no tests, no dev tooling) into dist-native/.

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

const DIRS = ['icons', 'fonts', 'bg'];
const LIBS = [
  'scripts/lib/validate.mjs',
  'scripts/lib/merge.mjs',
  'scripts/lib/support.mjs',
  'scripts/lib/tournament.mjs',
];

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const file of FILES) {
  await cp(path.join(ROOT, file), path.join(OUT, file));
}

for (const dir of DIRS) {
  await cp(path.join(ROOT, dir), path.join(OUT, dir), { recursive: true });
}

for (const lib of LIBS) {
  await mkdir(path.dirname(path.join(OUT, lib)), { recursive: true });
  await cp(path.join(ROOT, lib), path.join(OUT, lib));
}

// Tournament registration goes through the Cloudflare Worker
// (registrationEndpoint in tournament-config.js), so no Discord webhook is
// embedded in the native bundle.
console.log(`Native web bundle ready at ${path.relative(ROOT, OUT)}/`);
