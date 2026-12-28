#!/usr/bin/env node
// Injects the Discord tournament webhook into tournament-config.js at deploy /
// native-build time, so the webhook never lives in the public repository.
//
// Usage:
//   DISCORD_TOURNAMENT_WEBHOOK="https://discord.com/api/webhooks/..." \
//     node scripts/inject-tournament-webhook.mjs [target-file ...]
//
// When the env var is missing, a local .tournament-webhook file (gitignored)
// is used if present. With neither, the placeholder is left untouched and
// tournament registration stays closed in the built app.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDiscordWebhookUrl } from './lib/tournament.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const targets = process.argv.slice(2);
if (targets.length === 0) targets.push('tournament-config.js');

async function resolveWebhook() {
  const fromEnv = (process.env.DISCORD_TOURNAMENT_WEBHOOK || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const fromFile = (await readFile(path.join(ROOT, '.tournament-webhook'), 'utf8')).trim();
    if (fromFile) return fromFile;
  } catch {
    // No local webhook file: registration stays closed.
  }
  return '';
}

const webhook = await resolveWebhook();
if (!webhook) {
  console.log('[tournament] DISCORD_TOURNAMENT_WEBHOOK is not set; tournament registration stays closed.');
  process.exit(0);
}
if (!isDiscordWebhookUrl(webhook)) {
  console.error('[tournament] DISCORD_TOURNAMENT_WEBHOOK is not a valid Discord webhook URL.');
  process.exit(1);
}

for (const target of targets) {
  const file = path.resolve(ROOT, target);
  const before = await readFile(file, 'utf8');
  const pattern = /webhookUrl:\s*'[^']*'/;
  if (!pattern.test(before)) {
    console.error(`[tournament] webhookUrl placeholder not found in ${target}`);
    process.exit(1);
  }
  const after = before.replace(pattern, `webhookUrl: '${webhook}'`);
  await writeFile(file, after, 'utf8');
  console.log(`[tournament] injected Discord webhook into ${target}`);
}
