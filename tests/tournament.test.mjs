// Unit tests for the tournament registration validation and Discord payload.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  TOURNAMENT_LIMITS,
  isDiscordWebhookUrl,
  normalizeWhatsApp,
  validateRegistration,
  buildRegistrationPayload,
} from '../scripts/lib/tournament.mjs';
import { tournamentConfig } from '../tournament-config.js';

test('tournament config points to the official Discord invite and no public webhook', () => {
  assert.equal(tournamentConfig.discordInviteUrl, 'https://discord.gg/KwyqKfuC6M');
  assert.equal(tournamentConfig.discordServerName, 'JOE');
  assert.equal(tournamentConfig.webhookUrl, '');
});

test('isDiscordWebhookUrl accepts only real Discord webhook URLs', () => {
  assert.equal(isDiscordWebhookUrl('https://discord.com/api/webhooks/123456789012345678/AbC_123-xyz'), true);
  assert.equal(isDiscordWebhookUrl('https://discordapp.com/api/webhooks/123456789012345678/AbC_123-xyz'), true);
  assert.equal(isDiscordWebhookUrl('  https://canary.discord.com/api/webhooks/1/token_1  '), true);

  assert.equal(isDiscordWebhookUrl(''), false);
  assert.equal(isDiscordWebhookUrl(null), false);
  assert.equal(isDiscordWebhookUrl('http://discord.com/api/webhooks/1/token'), false);
  assert.equal(isDiscordWebhookUrl('https://evil.example/api/webhooks/1/token'), false);
  assert.equal(isDiscordWebhookUrl('https://discord.com.evil.example/api/webhooks/1/token'), false);
  assert.equal(isDiscordWebhookUrl('https://discord.com/api/webhooks/abc/token'), false);
  assert.equal(isDiscordWebhookUrl('https://discord.com/api/webhooks/1/token?wait=true'), false);
  assert.equal(isDiscordWebhookUrl('https://discord.com/api/webhooks/1/token/extra'), false);
});

test('normalizeWhatsApp removes formatting and converts 00 to +', () => {
  assert.equal(normalizeWhatsApp('+20 101 234 5678'), '+201012345678');
  assert.equal(normalizeWhatsApp('(010) 1234-5678'), '01012345678');
  assert.equal(normalizeWhatsApp('0020 101 234 5678'), '+201012345678');
  assert.equal(normalizeWhatsApp('   '), '');
});

test('validateRegistration accepts valid player data and normalizes it', () => {
  const result = validateRegistration({
    playerName: '  يوسف   أحمد  ',
    gameId: '  PUBG-778899 ',
    whatsapp: '+20 101 234 5678',
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.value, {
    playerName: 'يوسف أحمد',
    gameId: 'PUBG-778899',
    whatsapp: '+201012345678',
  });
});

test('validateRegistration reports Arabic errors for every invalid field', () => {
  const empty = validateRegistration({});
  assert.equal(empty.valid, false);
  assert.equal(empty.value, null);
  assert.equal(empty.errors.playerName, 'اكتب اسم اللاعب');
  assert.equal(empty.errors.gameId, 'اكتب الـ ID بتاعك');
  assert.equal(empty.errors.whatsapp, 'اكتب رقم الواتساب');

  const short = validateRegistration({ playerName: 'ي', gameId: '1', whatsapp: '1234567' });
  assert.equal(short.errors.playerName, 'اسم اللاعب قصير جدًا');
  assert.equal(short.errors.gameId, 'الـ ID قصير جدًا');
  assert.equal(short.errors.whatsapp, 'رقم الواتساب مش مكتوب صح');

  const tooLong = validateRegistration({
    playerName: 'ا'.repeat(TOURNAMENT_LIMITS.playerNameMax + 1),
    gameId: '1'.repeat(TOURNAMENT_LIMITS.gameIdMax + 1),
    whatsapp: '1'.repeat(TOURNAMENT_LIMITS.whatsappMaxDigits + 1),
  });
  assert.match(tooLong.errors.playerName, /60/);
  assert.match(tooLong.errors.gameId, /40/);
  assert.equal(tooLong.errors.whatsapp, 'رقم الواتساب مش مكتوب صح');

  const badFormats = validateRegistration({
    playerName: 'يوسف\nسطر تاني',
    gameId: 'ID\twith-tab',
    whatsapp: '01012345678abc',
  });
  assert.equal(badFormats.errors.playerName, 'اسم اللاعب فيه رموز غير مسموحة');
  assert.equal(badFormats.errors.gameId, 'الـ ID فيه رموز غير مسموحة');
  assert.equal(badFormats.errors.whatsapp, 'رقم الواتساب مش مكتوب صح');

  // A local Egyptian number (11 digits, leading 0) is accepted as-is.
  const local = validateRegistration({
    playerName: 'لاعب تجريبي',
    gameId: '1234567890',
    whatsapp: '01012345678',
  });
  assert.equal(local.valid, true);
  assert.equal(local.value.whatsapp, '01012345678');
});

test('buildRegistrationPayload builds a safe Discord embed and never includes the account email', () => {
  const payload = buildRegistrationPayload(
    { playerName: 'يوسف أحمد', gameId: 'PUBG-778899', whatsapp: '+201012345678' },
    // Even if a caller passes an account object, it must be ignored.
    { email: 'player@example.com' }
  );
  assert.equal(payload.username, 'تسجيل البطولات');
  assert.deepEqual(payload.allowed_mentions, { parse: [] });
  assert.equal(payload.embeds.length, 1);
  const [embed] = payload.embeds;
  assert.equal(embed.title, 'تسجيل جديد في البطولة');
  assert.equal(typeof embed.timestamp, 'string');
  assert.ok(Number.isFinite(Date.parse(embed.timestamp)));
  assert.deepEqual(embed.fields, [
    { name: 'اسم اللاعب', value: 'يوسف أحمد', inline: false },
    { name: 'الـ ID', value: 'PUBG-778899', inline: true },
    { name: 'واتساب', value: '+201012345678', inline: true },
  ]);

  // Privacy regression guard: no account email anywhere in the outgoing body.
  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes('player@example.com'), false);
  assert.equal(serialized.includes('حساب التطبيق'), false);

  const local = buildRegistrationPayload({
    playerName: 'لاعب',
    gameId: '1234',
    whatsapp: '01012345678',
  });
  assert.equal(local.embeds[0].fields.length, 3);
});

test('inject script replaces the placeholder only in its target and rejects invalid URLs', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const script = path.join(root, 'scripts', 'inject-tournament-webhook.mjs');
  const targetName = `.tmp-tournament-config-${process.pid}.js`;
  const target = path.join(root, targetName);
  const placeholder = "export const tournamentConfig = Object.freeze({ webhookUrl: '' });\n";
  const webhook = 'https://discord.com/api/webhooks/123456789012345678/test-token_abc';

  await writeFile(target, placeholder, 'utf8');
  try {
    execFileSync(process.execPath, [script, targetName], {
      cwd: root,
      env: { ...process.env, DISCORD_TOURNAMENT_WEBHOOK: webhook },
      stdio: 'pipe',
    });
    const injected = await readFile(target, 'utf8');
    assert.ok(injected.includes(`webhookUrl: '${webhook}'`));

    // An invalid value fails the script and leaves the target untouched.
    await writeFile(target, placeholder, 'utf8');
    assert.throws(() => {
      execFileSync(process.execPath, [script, targetName], {
        cwd: root,
        env: { ...process.env, DISCORD_TOURNAMENT_WEBHOOK: 'https://evil.example/hook' },
        stdio: 'pipe',
      });
    });
    assert.equal(await readFile(target, 'utf8'), placeholder);
  } finally {
    await rm(target, { force: true });
  }
});
