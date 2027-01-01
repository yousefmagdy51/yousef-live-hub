// Unit tests for the public support/donation configuration normalizer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  normalizeSupportConfig,
  buildAppSupportOverview,
  validateChannelSupport,
  validateAppSupport,
  getChannelSupportView,
  SUPPORT_DEFAULTS,
  SUPPORT_LIMITS,
  CHANNEL_SUPPORT_TEXT,
  APP_SUPPORT_ERRORS,
} from '../scripts/lib/support.mjs';
import { supportConfig } from '../support-config.js';

test('empty support config has no content and uses safe Arabic defaults', () => {
  const data = normalizeSupportConfig(undefined);
  assert.equal(data.hasContent, false);
  assert.equal(data.donationUrl, '');
  assert.deepEqual(data.wallets, []);
  assert.equal(data.title, SUPPORT_DEFAULTS.title);
  assert.equal(data.message, SUPPORT_DEFAULTS.message);
  assert.equal(data.donationLabel, SUPPORT_DEFAULTS.donationLabel);
  assert.equal(data.note, '');
});

test('normalizes a donation link and cash wallets', () => {
  const data = normalizeSupportConfig({
    title: '  ساعدنا  ',
    message: 'رسالة الدعم',
    note: 'ملاحظة',
    donationLabel: 'تبرع الآن',
    donationUrl: 'https://ko-fi.com/yousef',
    wallets: [
      { id: 'vodafone-cash', label: 'فودافون كاش', value: '01012345678' },
      { id: 'orange-cash', label: 'اورنج كاش', value: '01298765432' },
    ],
  });
  assert.equal(data.hasContent, true);
  assert.equal(data.title, 'ساعدنا');
  assert.equal(data.message, 'رسالة الدعم');
  assert.equal(data.note, 'ملاحظة');
  assert.equal(data.donationLabel, 'تبرع الآن');
  assert.equal(data.donationUrl, 'https://ko-fi.com/yousef');
  assert.deepEqual(data.wallets, [
    { id: 'vodafone-cash', label: 'فودافون كاش', value: '01012345678' },
    { id: 'orange-cash', label: 'اورنج كاش', value: '01298765432' },
  ]);
});

test('rejects unsafe or non-https donation links', () => {
  for (const bad of [
    'http://example.com/donate',
    'javascript:alert(1)',
    'data:text/html,hi',
    'https://user:pass@example.com/donate',
    'https://',
    '/relative/path',
    42,
    null,
  ]) {
    const data = normalizeSupportConfig({ donationUrl: bad });
    assert.equal(data.donationUrl, '', `expected rejection for ${String(bad)}`);
    assert.equal(data.hasContent, false);
  }
});

test('drops incomplete wallets and keeps only complete ones', () => {
  const data = normalizeSupportConfig({
    wallets: [
      null,
      { label: 'فودافون كاش', value: '' },
      { label: '  ', value: '01000000000' },
      { id: 'instapay', label: 'إنستاباي', value: '  name@instapay  ' },
      'not-an-object',
    ],
  });
  assert.deepEqual(data.wallets, [{ id: 'instapay', label: 'إنستاباي', value: 'name@instapay' }]);
  assert.equal(data.hasContent, true);
});

test('makes duplicate wallet ids unique and limits the list length', () => {
  const data = normalizeSupportConfig({
    wallets: [
      { id: 'cash', label: 'أول', value: '1' },
      { id: 'cash', label: 'تاني', value: '2' },
      { id: 'CASH!', label: 'تالت', value: '3' },
      { label: 'بدون id', value: '4' },
    ],
  });
  assert.deepEqual(
    data.wallets.map((wallet) => wallet.id),
    ['cash', 'cash-2', 'cash-3', 'wallet-4']
  );

  const many = Array.from({ length: SUPPORT_LIMITS.walletsMax + 5 }, (_, index) => ({
    label: `محفظة ${index + 1}`,
    value: `010000000${index}`,
  }));
  const limited = normalizeSupportConfig({ wallets: many });
  assert.equal(limited.wallets.length, SUPPORT_LIMITS.walletsMax);
  assert.equal(limited.wallets[0].label, 'محفظة 1');
});

test('trims and clamps overly long strings', () => {
  const data = normalizeSupportConfig({
    title: 'x'.repeat(SUPPORT_LIMITS.titleMax + 50),
    message: 'm'.repeat(SUPPORT_LIMITS.messageMax + 50),
    note: 'n'.repeat(SUPPORT_LIMITS.noteMax + 50),
    donationLabel: 'l'.repeat(SUPPORT_LIMITS.labelMax + 50),
    wallets: [
      {
        label: 'a'.repeat(SUPPORT_LIMITS.labelMax + 20),
        value: '1'.repeat(SUPPORT_LIMITS.valueMax + 20),
      },
    ],
  });
  assert.equal(data.title.length, SUPPORT_LIMITS.titleMax);
  assert.equal(data.message.length, SUPPORT_LIMITS.messageMax);
  assert.equal(data.note.length, SUPPORT_LIMITS.noteMax);
  assert.equal(data.donationLabel.length, SUPPORT_LIMITS.labelMax);
  assert.equal(data.wallets[0].label.length, SUPPORT_LIMITS.labelMax);
  assert.equal(data.wallets[0].value.length, SUPPORT_LIMITS.valueMax);
});

test('shipped support-config.js is safe to load and keeps secrets out', async () => {
  assert.equal(typeof supportConfig, 'object');
  const normalized = normalizeSupportConfig(supportConfig);
  assert.equal(normalized.name, 'يوسف مجدي');
  assert.equal(normalized.title, 'ادعم يوسف مجدي');
  assert.equal(normalized.hasContent, true);
  assert.deepEqual(
    normalized.wallets.map((wallet) => [wallet.label, wallet.value]),
    [['يوسف مجدي', '01224400611']]
  );
  const source = await readFile(new URL('../support-config.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /AIza|GEMINI|webhook|token/i);
});

test('validateChannelSupport treats empty values as no support fields', () => {
  const result = validateChannelSupport({
    donationUrl: '   ',
    wallets: [
      { label: '', value: '' },
      { label: '  ', value: '  ' },
      null,
    ],
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.value, {});
});

test('validateChannelSupport keeps a safe https link and complete wallets', () => {
  const result = validateChannelSupport({
    donationUrl: '  https://example.com/support/ci9  ',
    wallets: [
      { label: '  فودافون كاش ', value: ' 01012345678 ' },
      { label: '', value: '' },
      { label: 'إنستاباي', value: 'name@instapay' },
    ],
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, {
    supportDonationUrl: 'https://example.com/support/ci9',
    supportWallets: [
      { label: 'فودافون كاش', value: '01012345678' },
      { label: 'إنستاباي', value: 'name@instapay' },
    ],
  });
});

test('validateChannelSupport rejects unsafe donation links', () => {
  for (const bad of [
    'http://example.com/donate',
    'javascript:alert(1)',
    'https://user:pass@example.com/donate',
    '/relative/path',
  ]) {
    const result = validateChannelSupport({ donationUrl: bad });
    assert.equal(result.valid, false, `expected rejection for ${bad}`);
    assert.equal(result.errors.supportDonationUrl, 'رابط الدعم لازم يبدأ بـ https:// ويكون صحيح');
    assert.equal(result.value.supportDonationUrl, undefined);
  }
});

test('validateChannelSupport rejects half-filled and oversized wallet rows', () => {
  const missingValue = validateChannelSupport({
    wallets: [{ label: 'فودافون كاش', value: '' }],
  });
  assert.equal(missingValue.valid, false);
  assert.equal(missingValue.errors.supportWallets, 'اكتب اسم المحفظة والرقم مع بعض، أو امسح الصف');
  assert.equal(missingValue.value.supportWallets, undefined);

  const missingLabel = validateChannelSupport({
    wallets: [{ label: '', value: '01012345678' }],
  });
  assert.equal(missingLabel.valid, false);
  assert.ok(missingLabel.errors.supportWallets);

  const longLabel = validateChannelSupport({
    wallets: [{ label: 'a'.repeat(SUPPORT_LIMITS.labelMax + 1), value: '010' }],
  });
  assert.equal(longLabel.valid, false);
  assert.match(longLabel.errors.supportWallets, /60/);

  const longValue = validateChannelSupport({
    wallets: [{ label: 'محفظة', value: '1'.repeat(SUPPORT_LIMITS.valueMax + 1) }],
  });
  assert.equal(longValue.valid, false);
  assert.match(longValue.errors.supportWallets, /80/);
});

test('validateChannelSupport caps the number of wallets', () => {
  const many = Array.from({ length: SUPPORT_LIMITS.walletsMax + 1 }, (_, index) => ({
    label: `محفظة ${index + 1}`,
    value: `010000000${index}`,
  }));
  const result = validateChannelSupport({ wallets: many });
  assert.equal(result.valid, false);
  assert.equal(result.errors.supportWallets, `أقصى عدد محافظ ${SUPPORT_LIMITS.walletsMax}`);
  assert.equal(result.value.supportWallets.length, SUPPORT_LIMITS.walletsMax);
});

test('getChannelSupportView derives channel-specific support UI data', () => {
  const empty = getChannelSupportView({ name: 'قناة بدون دعم' });
  assert.equal(empty.hasContent, false);
  assert.equal(empty.title, 'ادعم قناة بدون دعم');
  assert.equal(empty.message, CHANNEL_SUPPORT_TEXT.message);
  assert.equal(empty.donationLabel, CHANNEL_SUPPORT_TEXT.donationLabel);
  assert.equal(getChannelSupportView({}).title, 'ادعم القناة');

  const filled = getChannelSupportView({
    name: 'يوتيوب',
    supportDonationUrl: 'https://example.com/support/youtube',
    supportWallets: [{ label: 'فودافون كاش', value: '01012345678' }],
  });
  assert.equal(filled.hasContent, true);
  assert.equal(filled.title, 'ادعم يوتيوب');
  assert.equal(filled.donationUrl, 'https://example.com/support/youtube');
  assert.equal(filled.donationLabel, 'تبرع للقناة');
  assert.deepEqual(
    filled.wallets.map((wallet) => [wallet.label, wallet.value]),
    [['فودافون كاش', '01012345678']]
  );

  const invalid = getChannelSupportView({
    name: 'قناة',
    supportDonationUrl: 'http://insecure.example',
    supportWallets: [{ label: 'فودافون كاش', value: '' }],
  });
  assert.equal(invalid.hasContent, false);
});

test('validateAppSupport accepts empty fields (hides support) and trims values', () => {
  const empty = validateAppSupport({
    donationUrl: '   ',
    wallets: [
      { label: '', value: '' },
      { label: '  ', value: '  ' },
      null,
    ],
  });
  assert.equal(empty.valid, true);
  assert.deepEqual(empty.errors, {});
  assert.deepEqual(empty.value, { name: '', donationUrl: '', wallets: [] });

  const filled = validateAppSupport({
    donationUrl: '  https://example.com/donate/app  ',
    wallets: [
      { label: '  يوسف مجدي ', value: ' 01012345678 ' },
      { label: '', value: '' },
      { label: 'أحمد', value: '01298765432' },
    ],
  });
  assert.equal(filled.valid, true);
  assert.deepEqual(filled.errors, {});
  assert.deepEqual(filled.value, {
    name: '',
    donationUrl: 'https://example.com/donate/app',
    wallets: [
      { label: 'يوسف مجدي', value: '01012345678' },
      { label: 'أحمد', value: '01298765432' },
    ],
  });
});

test('slot name drives the support title and is validated', () => {
  const named = normalizeSupportConfig({ name: '  محمد علي  ', title: 'عنوان قديم' });
  assert.equal(named.name, 'محمد علي');
  assert.equal(named.title, 'ادعم محمد علي');
  assert.equal(normalizeSupportConfig({ name: '   ' }).title, SUPPORT_DEFAULTS.title);

  const valid = validateAppSupport({ name: '  يوسف مجدي  ' });
  assert.equal(valid.valid, true);
  assert.equal(valid.value.name, 'يوسف مجدي');

  const tooLong = validateAppSupport({ name: 'a'.repeat(SUPPORT_LIMITS.nameMax + 1) });
  assert.equal(tooLong.valid, false);
  assert.equal(tooLong.errors.name, APP_SUPPORT_ERRORS.nameMax);
  assert.equal(tooLong.value.name, '');

  const trimmed = validateAppSupport({ name: 'x'.repeat(SUPPORT_LIMITS.nameMax) });
  assert.equal(trimmed.valid, true);
  assert.equal(trimmed.value.name.length, SUPPORT_LIMITS.nameMax);
});

test('validateAppSupport accepts cash entries with an empty donation link', () => {
  const result = validateAppSupport({
    donationUrl: '',
    wallets: [{ label: 'يوسف مجدي', value: '01224400611' }],
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, {
    name: '',
    donationUrl: '',
    wallets: [{ label: 'يوسف مجدي', value: '01224400611' }],
  });
});

test('validateAppSupport rejects unsafe donation links and incomplete cash rows', () => {
  for (const bad of ['http://example.com/donate', 'javascript:alert(1)', 'https://user:pass@example.com/x', '/x']) {
    const result = validateAppSupport({ donationUrl: bad });
    assert.equal(result.valid, false, `expected rejection for ${bad}`);
    assert.equal(result.errors.donationUrl, APP_SUPPORT_ERRORS.donationUrl);
    assert.equal(result.value.donationUrl, '');
  }

  const missingNumber = validateAppSupport({
    wallets: [{ label: 'يوسف مجدي', value: '' }],
  });
  assert.equal(missingNumber.valid, false);
  assert.equal(missingNumber.errors.wallets, APP_SUPPORT_ERRORS.walletMissing);

  const missingName = validateAppSupport({
    wallets: [{ label: '', value: '01224400611' }],
  });
  assert.equal(missingName.valid, false);
  assert.equal(missingName.errors.wallets, APP_SUPPORT_ERRORS.walletMissing);

  const longName = validateAppSupport({
    wallets: [{ label: 'a'.repeat(SUPPORT_LIMITS.labelMax + 1), value: '010' }],
  });
  assert.equal(longName.valid, false);
  assert.equal(longName.errors.wallets, APP_SUPPORT_ERRORS.walletLabelMax);

  const longValue = validateAppSupport({
    wallets: [{ label: 'يوسف', value: '1'.repeat(SUPPORT_LIMITS.valueMax + 1) }],
  });
  assert.equal(longValue.valid, false);
  assert.equal(longValue.errors.wallets, APP_SUPPORT_ERRORS.walletValueMax);

  const many = Array.from({ length: SUPPORT_LIMITS.walletsMax + 1 }, (_, index) => ({
    label: `صاحب ${index + 1}`,
    value: `010000000${index}`,
  }));
  const capped = validateAppSupport({ wallets: many });
  assert.equal(capped.valid, false);
  assert.equal(capped.errors.wallets, APP_SUPPORT_ERRORS.walletsMax);
  assert.equal(capped.value.wallets.length, SUPPORT_LIMITS.walletsMax);
});

test('buildAppSupportOverview returns empty for empty slots and reuses a single slot unchanged', () => {
  const empty = buildAppSupportOverview({}, {}, {});
  assert.equal(empty.hasContent, false);

  const primaryOnly = buildAppSupportOverview(
    {
      name: 'Ci9.joe',
      donationUrl: 'https://example.com/joe',
      wallets: [{ label: 'yousef', value: '010' }],
    },
    {},
    { title: 'ادعم يوسف لايف هب', donationLabel: 'تبرع للتطبيق' },
  );
  assert.equal(primaryOnly.title, 'ادعم Ci9.joe');
  assert.equal(primaryOnly.donationUrl, 'https://example.com/joe');
  assert.equal(primaryOnly.wallets.length, 1);
  assert.equal(primaryOnly.donateLinks, undefined);

  const secondaryOnly = buildAppSupportOverview(
    {},
    {
      name: 'Ci9.mogrem',
      donationUrl: 'https://example.com/mogrem',
      wallets: [],
    },
    { title: 'ادعم يوسف لايف هب' },
  );
  assert.equal(secondaryOnly.title, 'ادعم Ci9.mogrem');
  assert.equal(secondaryOnly.donationUrl, 'https://example.com/mogrem');
  assert.equal(secondaryOnly.wallets.length, 0);
});

test('buildAppSupportOverview combines both slots and surfaces the second slot donation link', () => {
  const base = {
    name: 'يوسف مجدي',
    title: 'ادعم يوسف لايف هب',
    message: 'رسالة التطبيق',
    note: 'ملاحظة التطبيق',
    donationLabel: 'تبرع للتطبيق',
  };
  const overview = buildAppSupportOverview(
    {
      name: 'Ci9.joe',
      donationUrl: '',
      wallets: [{ label: 'yousef magdy', value: '01224400611' }],
    },
    {
      name: 'Ci9.mogrem',
      donationUrl: 'https://tikalert-eg.com/mgrimci9',
      wallets: [{ label: 'محمد', value: '01011977952' }],
    },
    base,
  );
  assert.equal(overview.hasContent, true);
  assert.equal(overview.title, 'ادعم يوسف لايف هب');
  assert.equal(overview.message, 'رسالة التطبيق');
  assert.equal(overview.note, 'ملاحظة التطبيق');
  assert.equal(overview.donationUrl, 'https://tikalert-eg.com/mgrimci9');
  assert.equal(overview.donationLabel, 'تبرع للتطبيق');
  assert.deepEqual(overview.donateLinks, [
    { label: 'تبرع للتطبيق', url: 'https://tikalert-eg.com/mgrimci9' },
  ]);
  assert.deepEqual(
    overview.wallets.map((wallet) => [wallet.label, wallet.value]),
    [
      ['yousef magdy', '01224400611'],
      ['محمد', '01011977952'],
    ],
  );
  assert.equal(new Set(overview.wallets.map((wallet) => wallet.id)).size, 2);
});

test('buildAppSupportOverview keeps both donation links and unique wallet ids when both slots collide', () => {
  const overview = buildAppSupportOverview(
    {
      name: 'Ci9.joe',
      donationUrl: 'https://example.com/joe',
      wallets: [{ id: 'cash-wallet', label: 'yousef', value: '010' }],
    },
    {
      name: 'Ci9.mogrem',
      donationUrl: 'https://example.com/mogrem',
      wallets: [{ id: 'cash-wallet', label: 'محمد', value: '011' }],
    },
    { title: 'ادعم يوسف لايف هب', donationLabel: 'تبرع للتطبيق' },
  );
  assert.deepEqual(overview.donateLinks, [
    { label: 'تبرع للتطبيق', url: 'https://example.com/joe' },
    { label: 'تبرع لـ Ci9.mogrem', url: 'https://example.com/mogrem' },
  ]);
  assert.equal(overview.donationUrl, 'https://example.com/joe');
  assert.equal(overview.wallets.length, 2);
  assert.notEqual(overview.wallets[0].id, overview.wallets[1].id);
});
