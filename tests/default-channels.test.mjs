// Unit tests for the built-in channels shipped in default-channels.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_CHANNELS } from '../default-channels.mjs';
import { validateChannel } from '../scripts/lib/validate.mjs';

test('built-in channels are valid channel payloads', () => {
  assert.equal(DEFAULT_CHANNELS.length, 2);
  for (const channel of DEFAULT_CHANNELS) {
    const result = validateChannel({
      name: channel.name,
      platform: channel.platform,
      url: channel.url,
      order: channel.order,
    });
    assert.equal(result.valid, true, JSON.stringify(result.errors));
    assert.equal(result.value.url, channel.url);
  }
});

test('built-in channels point to the second TikTok account and the WhatsApp channel with their real names', () => {
  const [tiktok, whatsapp] = DEFAULT_CHANNELS;
  assert.equal(tiktok.name, 'Ci9・MGRIM');
  assert.equal(tiktok.platform, 'tiktok');
  assert.equal(tiktok.url, 'https://www.tiktok.com/@mgrim.ci9');
  assert.equal(tiktok.order, 30);
  assert.equal(whatsapp.name, 'Ci9٠joe and Ci9٠mogrem');
  assert.equal(whatsapp.platform, 'other');
  assert.equal(whatsapp.url, 'https://whatsapp.com/channel/0029VbDIKA8CcW4gzBUFFx3B');
  assert.equal(whatsapp.order, 40);
});
