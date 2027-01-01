#!/usr/bin/env node
// Builds the protected production bundle for GitHub Pages.
//
// - Copies only the runtime files the browser/PWA needs (no tests, docs,
//   scripts, worker source, package files or secrets).
// - Minifies CSS/JS modules with esbuild and obfuscates app.js (the main client
//   logic) with javascript-obfuscator.
// - The original source files in the repository stay readable for development;
//   only this dist/ output is uploaded to GitHub Pages.

import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';
import JavaScriptObfuscator from 'javascript-obfuscator';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Runtime files copied as-is (browser assets/documents).
const STATIC_FILES = [
  'index.html',
  'manifest.json',
  'privacy.html',
  'terms.html',
  'live.json',
  'version.json',
  '.nojekyll',
];

// Runtime CSS files minified with esbuild.
const STYLE_FILES = ['style.css'];

// Runtime CSS/JS files minified with esbuild (ES modules keep their imports).
const CLIENT_MODULES = [
  'config.js',
  'default-channels.mjs',
  'tournament-config.js',
  'support-config.js',
  'scripts/lib/validate.mjs',
  'scripts/lib/merge.mjs',
  'scripts/lib/support.mjs',
  'scripts/lib/tournament.mjs',
];

// Classic scripts minified with esbuild.
const CLASSIC_SCRIPTS = ['sw.js', 'theme-init.js'];

// Main application logic: minified then obfuscated.
const MAIN_SCRIPT = 'app.js';

// Runtime directories copied recursively.
const RUNTIME_DIRS = ['icons', 'fonts', 'bg'];

// Copyright banner prepended to every generated JS/CSS file in the bundle.
export const COPYRIGHT_BANNER =
  '/*! Yousef Live Hub — Copyright (c) 2026-2027 Yousef Magdy (يوسف مجدي). ' +
  'All rights reserved. Proprietary and confidential — unauthorized copying, ' +
  'modification or distribution is prohibited. */\n';

export const RUNTIME_FILES = Object.freeze([
  ...STATIC_FILES,
  ...STYLE_FILES,
  ...CLASSIC_SCRIPTS,
  ...CLIENT_MODULES,
  MAIN_SCRIPT,
]);

const OBFUSCATOR_OPTIONS = Object.freeze({
  compact: true,
  target: 'browser',
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: false,
  renameProperties: false,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  debugProtection: false,
  disableConsoleOutput: false,
  selfDefending: false,
  simplify: true,
  splitStrings: false,
  stringArray: true,
  stringArrayThreshold: 0.75,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayIndexShift: true,
  stringArrayWrappersCount: 1,
  stringArrayWrappersType: 'variable',
  stringArrayEncoding: [],
  numbersToExpressions: false,
  transformObjectKeys: false,
  unicodeEscapeSequence: false,
  ignoreImports: true,
  sourceMap: false,
  log: false,
  seed: 20270101,
});

async function minify(code, { format = 'esm', loader = 'js' } = {}) {
  const result = await transform(code, {
    loader,
    format,
    target: 'es2020',
    minify: true,
    legalComments: 'none',
  });
  return result.code;
}

async function transformClientModule(file) {
  const code = await readFile(path.join(ROOT, file), 'utf8');
  return `${COPYRIGHT_BANNER}${await minify(code, { format: 'esm' })}`;
}

async function transformClassicScript(file) {
  const code = await readFile(path.join(ROOT, file), 'utf8');
  return `${COPYRIGHT_BANNER}${await minify(code, { format: undefined })}`;
}

async function transformStyle(file) {
  const code = await readFile(path.join(ROOT, file), 'utf8');
  return `${COPYRIGHT_BANNER}${await minify(code, { loader: 'css', format: undefined })}`;
}

async function buildMainScript() {
  const source = await readFile(path.join(ROOT, MAIN_SCRIPT), 'utf8');
  // Minify first so property/identifier names and whitespace shrink before
  // obfuscation; the banner is prepended after obfuscation so it stays intact.
  const minified = await minify(source, { format: 'esm' });
  const obfuscated = JavaScriptObfuscator.obfuscate(minified, OBFUSCATOR_OPTIONS).getObfuscatedCode();
  return `${COPYRIGHT_BANNER}${obfuscated}`;
}

export async function buildWeb({ outDir = path.join(ROOT, 'dist'), quiet = false } = {}) {
  const out = path.resolve(outDir);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  for (const file of STATIC_FILES) {
    await cp(path.join(ROOT, file), path.join(out, file));
  }
  for (const dir of RUNTIME_DIRS) {
    await cp(path.join(ROOT, dir), path.join(out, dir), { recursive: true });
  }
  for (const file of STYLE_FILES) {
    await writeFile(path.join(out, file), await transformStyle(file), 'utf8');
  }

  for (const file of CLIENT_MODULES) {
    const target = path.join(out, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, await transformClientModule(file), 'utf8');
  }
  for (const file of CLASSIC_SCRIPTS) {
    await writeFile(path.join(out, file), await transformClassicScript(file), 'utf8');
  }
  await writeFile(path.join(out, MAIN_SCRIPT), await buildMainScript(), 'utf8');
  if (!quiet) {
    console.log(`Protected web bundle ready at ${path.relative(ROOT, out) || out}/`);
  }
  return out;
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const argIndex = process.argv.indexOf('--out');
  const outDir = argIndex > -1 ? process.argv[argIndex + 1] : path.join(ROOT, 'dist');
  await buildWeb({ outDir });
}
