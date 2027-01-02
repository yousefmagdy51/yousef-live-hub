// Yousef Live Hub - main client logic.
// Handles Firebase Authentication (email/password + Google), the home page,
// the admin dashboard, live.json polling and the PWA glue.
// Source runs directly in dev/tests; the published GitHub Pages bundle is
// built (minified + obfuscated) by scripts/build-web.mjs into dist/.

import { firebaseConfig, FIREBASE_SDK_VERSION, LIVE_POLL_INTERVAL_MS, AI_REVIEW_ENDPOINT } from './config.js';
import {
  PLATFORMS,
  PLATFORM_LABELS,
  OPTIONAL_CHANNEL_FIELDS,
  PASSWORD_MIN_LENGTH,
  isSafeHttpsUrl,
  isValidEmail,
  validateChannel,
} from './scripts/lib/validate.mjs';
import { mergeChannels, isLiveDataFresh } from './scripts/lib/merge.mjs';
import { DEFAULT_CHANNELS } from './default-channels.mjs';
import { tournamentConfig } from './tournament-config.js';
import { supportConfig } from './support-config.js';
import {
  normalizeSupportConfig,
  buildAppSupportOverview,
  validateChannelSupport,
  validateAppSupport,
  getChannelSupportView,
  SUPPORT_LIMITS,
} from './scripts/lib/support.mjs';
import { validateRegistration } from './scripts/lib/tournament.mjs';

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);

const els = {
  offlineBanner: $('offline-banner'),
  updateBanner: $('update-banner'),
  updateBannerText: $('update-banner-text'),
  updateBannerLink: $('update-banner-link'),
  updateBannerDismiss: $('update-banner-dismiss'),
  loadingScreen: $('loading-screen'),

  // Landing / Auth screen
  authScreen: $('auth-screen'),
  authCard: $('auth-card'),
  landingLoginBtn: $('landing-login-btn'),
  landingRegisterBtn: $('landing-register-btn'),
  publicLiveSection: $('public-live-section'),
  publicLiveList: $('public-live-list'),
  publicLiveStatusLine: $('public-live-status-line'),
  publicLiveUnavailable: $('public-live-unavailable'),
  publicChannelsLoading: $('public-channels-loading'),
  publicChannelsError: $('public-channels-error'),
  publicRetryChannelsBtn: $('public-retry-channels-btn'),
  publicChannelsEmpty: $('public-channels-empty'),
  publicChannelsList: $('public-channels-list'),
  authTabs: $('auth-tabs'),
  tabLogin: $('tab-login'),
  tabRegister: $('tab-register'),
  loginForm: $('login-form'),
  loginEmail: $('login-email'),
  loginPassword: $('login-password'),
  loginMessage: $('login-message'),
  loginSubmit: $('login-submit'),
  forgotLink: $('forgot-link'),
  registerForm: $('register-form'),
  registerEmail: $('register-email'),
  registerPassword: $('register-password'),
  registerMessage: $('register-message'),
  registerSubmit: $('register-submit'),
  forgotForm: $('forgot-form'),
  forgotEmail: $('forgot-email'),
  forgotMessage: $('forgot-message'),
  forgotSubmit: $('forgot-submit'),
  forgotBack: $('forgot-back'),
  authDivider: $('auth-divider'),
  googleBtn: $('google-btn'),
  authGlobalMessage: $('auth-global-message'),

  // Home screen
  homeScreen: $('home-screen'),
  homeUserEmail: $('home-user-email'),
  homeUserNameRow: $('home-user-name-row'),
  homeUserName: $('home-user-name'),
  homeUserAvatar: $('home-user-avatar'),
  shareOpenBtn: $('share-open-btn'),
  refreshLiveBtn: $('refresh-live-btn'),
  notifyBtn: $('notify-btn'),
  notifyBtnLabel: $('notify-btn-label'),
  adminOpenBtn: $('admin-open-btn'),
  logoutBtn: $('logout-btn'),
  verifyNotice: $('verify-notice'),
  liveStatusLine: $('live-status-line'),
  liveUnavailable: $('live-unavailable'),
  liveSection: $('live-section'),
  liveList: $('live-list'),
  channelsLoading: $('channels-loading'),
  channelsError: $('channels-error'),
  retryChannelsBtn: $('retry-channels-btn'),
  channelsEmpty: $('channels-empty'),
  channelsList: $('channels-list'),
  deleteAccountBtn: $('delete-account-btn'),
  accountZone: $('account-zone'),
  aliasForm: $('alias-form'),
  aliasAvatar: $('alias-avatar'),
  aliasCurrentName: $('alias-current-name'),
  aliasCurrentEmail: $('alias-current-email'),
  aliasNameInput: $('alias-name-input'),
  aliasSaveBtn: $('alias-save-btn'),
  aliasClearBtn: $('alias-clear-btn'),
  aliasMessage: $('alias-message'),
  bottomNavHome: $('bottom-nav-home'),
  bottomNavAccount: $('bottom-nav-account'),
  bottomNavStats: $('bottom-nav-stats'),
  bottomNavChat: $('bottom-nav-chat'),
  tournamentOpenBtn: $('tournament-open-btn'),
  tournamentCardDiscordLink: $('tournament-card-discord-link'),

  // Chat screen
  chatScreen: $('chat-screen'),
  chatBackBtn: $('chat-back-btn'),
  chatModeNote: $('chat-mode-note'),
  chatModeToggle: $('chat-mode-toggle'),
  chatLoading: $('chat-loading'),
  chatError: $('chat-error'),
  chatEmpty: $('chat-empty'),
  chatMessages: $('chat-messages'),
  chatGuestNotice: $('chat-guest-notice'),
  chatGuestLoginBtn: $('chat-guest-login-btn'),
  chatBannedNotice: $('chat-banned-notice'),
  chatForm: $('chat-form'),
  chatInput: $('chat-input'),
  chatSendBtn: $('chat-send-btn'),
  chatFormMessage: $('chat-form-message'),
  chatAiPanel: $('chat-ai-panel'),
  chatProfileRow: $('chat-profile-row'),
  chatProfileAvatar: $('chat-profile-avatar'),
  chatProfileUploadBtn: $('chat-profile-upload-btn'),
  chatProfileInput: $('chat-profile-input'),
  chatProfileMessage: $('chat-profile-message'),
  chatAiReviewBtn: $('chat-ai-review-btn'),
  chatAiClearBtn: $('chat-ai-clear-btn'),
  chatAiStatus: $('chat-ai-status'),
  chatAiResults: $('chat-ai-results'),

  // Tournament registration screen
  tournamentScreen: $('tournament-screen'),
  tournamentBackBtn: $('tournament-back-btn'),
  tournamentDiscordLink: $('tournament-discord-link'),
  tournamentForm: $('tournament-form'),
  tournamentPlayerName: $('tournament-player-name'),
  tournamentGameId: $('tournament-game-id'),
  tournamentWhatsapp: $('tournament-whatsapp'),
  tournamentClosed: $('tournament-closed'),
  tournamentMessage: $('tournament-message'),
  tournamentSubmit: $('tournament-submit'),
  tournamentSuccess: $('tournament-success'),
  tournamentSuccessText: $('tournament-success-text'),

  // Admin screen
  adminScreen: $('admin-screen'),
  adminBackBtn: $('admin-back-btn'),
  adminLogoutBtn: $('admin-logout-btn'),
  channelFormTitle: $('channel-form-title'),
  channelForm: $('channel-form'),
  channelName: $('channel-name'),
  channelPlatform: $('channel-platform'),
  channelUrl: $('channel-url'),
  channelYoutubeId: $('channel-youtube-id'),
  channelTwitchLogin: $('channel-twitch-login'),
  channelKickSlug: $('channel-kick-slug'),
  channelOrder: $('channel-order'),
  channelSupportUrl: $('channel-support-url'),
  channelSupportWallets: $('channel-support-wallets'),
  channelSupportAddWallet: $('channel-support-add-wallet'),
  channelSubmit: $('channel-submit'),
  channelCancelEdit: $('channel-cancel-edit'),
  adminLoading: $('admin-loading'),
  adminChannelsError: $('admin-channels-error'),
  adminRetryChannelsBtn: $('admin-retry-channels-btn'),
  adminEmpty: $('admin-empty'),
  adminDefaultsNote: $('admin-defaults-note'),
  adminDefaultsList: $('admin-defaults-list'),
  adminChannelsList: $('admin-channels-list'),

  // Admin: app-wide support settings (donation link + cash number/owner name)
  adminSupportPanel: $('admin-support-panel'),
  adminSupportForm: $('admin-support-form'),
  appSupportName: $('app-support-name'),
  appSupportUrl: $('app-support-url'),
  appSupportWallets: $('app-support-wallets'),
  appSupportAddWallet: $('app-support-add-wallet'),
  adminSupportSubmit: $('admin-support-submit'),
  adminSupportMessage: $('admin-support-message'),
  adminSupportPanel2: $('admin-support-panel-2'),
  adminSupportForm2: $('admin-support-form-2'),
  appSupportName2: $('app-support-name-2'),
  appSupportUrl2: $('app-support-url-2'),
  appSupportWallets2: $('app-support-wallets-2'),
  appSupportAddWallet2: $('app-support-add-wallet-2'),
  adminSupportSubmit2: $('admin-support-submit-2'),
  adminSupportMessage2: $('admin-support-message-2'),

  // Admin stats
  adminStatsPanel: $('admin-stats-panel'),
  adminNoneNotice: $('admin-none-notice'),
  adminChannelFormPanel: $('admin-channel-form-panel'),
  adminChannelsPanel: $('admin-channels-panel'),
  statsVisits: $('stats-visits'),
  statsInstalls: $('stats-installs'),
  statsLogins: $('stats-logins'),
  statsNote: $('stats-note'),

  // Admin: chat bans & admin grants
  adminBansPanel: $('admin-bans-panel'),
  adminBansError: $('admin-bans-error'),
  adminBansEmpty: $('admin-bans-empty'),
  adminBansList: $('admin-bans-list'),
  adminAdminsPanel: $('admin-admins-panel'),
  adminGrantForm: $('admin-grant-form'),
  adminGrantTitle: $('admin-grant-title'),
  adminGrantUid: $('admin-grant-uid'),
  adminGrantEmail: $('admin-grant-email'),
  adminGrantName: $('admin-grant-name'),
  adminGrantSubmit: $('admin-grant-submit'),
  adminGrantCancel: $('admin-grant-cancel'),
  adminGrantMessage: $('admin-grant-message'),
  adminList: $('admin-list'),
  adminListEmpty: $('admin-list-empty'),
  adminListError: $('admin-list-error'),

  // Share sheet
  shareModal: $('share-modal'),
  shareCloseBtn: $('share-close-btn'),
  shareLinkText: $('share-link-text'),
  shareWhatsapp: $('share-whatsapp'),
  shareTelegram: $('share-telegram'),
  shareFacebook: $('share-facebook'),
  shareX: $('share-x'),
  shareCopyBtn: $('share-copy-btn'),
  shareNativeBtn: $('share-native-btn'),
  shareMessage: $('share-message'),

  // Install app sheet
  landingInstallBtn: $('landing-install-btn'),
  installOpenBtn: $('install-open-btn'),
  installModal: $('install-modal'),
  installCloseBtn: $('install-close-btn'),
  installPromptBtn: $('install-prompt-btn'),
  installCopyBtn: $('install-copy-btn'),
  installDesc: $('install-desc'),
  installMessage: $('install-message'),

  // Support / donation sheet
  landingSupportBtn: $('landing-support-btn'),
  supportCard: $('support-card'),
  supportCardTitle: $('support-card-title'),
  supportCardText: $('support-card-text'),
  supportOpenBtn: $('support-open-btn'),
  supportCard2: $('support-card-2'),
  supportCardTitle2: $('support-card-title-2'),
  supportCardText2: $('support-card-text-2'),
  supportOpenBtn2: $('support-open-btn-2'),
  footerSupportLink: $('footer-support-link'),
  supportModal: $('support-modal'),
  supportCloseBtn: $('support-close-btn'),
  supportTitle: $('support-title'),
  supportDesc: $('support-desc'),
  supportDonateLinks: $('support-donate-links'),
  supportWalletsWrap: $('support-wallets-wrap'),
  supportWallets: $('support-wallets'),
  supportNote: $('support-note'),
  supportMessage: $('support-message'),

  toast: $('toast'),
};

// Local storage keys (all best-effort: storage can be blocked in private mode).
const THEME_KEY = 'ylh-theme';
const NOTIFY_KEY = 'ylh-notify';
const INSTALL_KEY = 'ylh-install-tracked';
const SESSION_VISIT_KEY = 'ylh-visit-logged';

const EVENT_TYPES = Object.freeze(['visit', 'install', 'login']);
const THEME_COLORS = Object.freeze({ dark: '#070b14', light: '#f2f6fc' });

// Granular admin permissions. Admins whose `admins/{uid}` document has no
// `permissions` field are the main/owner admin and keep full access.
const ADMIN_PERMISSIONS = Object.freeze(['channels', 'stats', 'chatBan', 'chatDelete', 'chatMode']);
// Firebase Auth UIDs are opaque alphanumeric IDs; rejecting dots/@/spaces stops
// owners from pasting an email (or its local part) instead of the User UID.
const ADMIN_UID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const ADMIN_PERMISSION_LABELS = Object.freeze({
  channels: 'إدارة القنوات',
  stats: 'الإحصائيات',
  chatBan: 'حظر الأعضاء',
  chatDelete: 'حذف الرسائل',
  chatMode: 'وضع الشات',
});

// Admin-only AI chat review (optional; served by worker/index.js).
const AI_REVIEW_MAX_MESSAGES = 50;
const AI_REVIEW_TIMEOUT_MS = 30000;
const AI_HEALTH_TIMEOUT_MS = 6000;
const AI_CATEGORY_LABELS = Object.freeze({
  spam: 'سبام',
  abuse: 'إساءة',
  scam: 'نصب واحتيال',
  threat: 'تهديد',
  other: 'محتاج مراجعة',
});
const AI_SEVERITY_LABELS = Object.freeze({
  high: 'خطورة عالية',
  medium: 'خطورة متوسطة',
  low: 'خطورة منخفضة',
});
const AI_SEVERITY_RANK = Object.freeze({ high: 3, medium: 2, low: 1 });

const AVATAR_TONES = Object.freeze([
  'avatar-tone-0',
  'avatar-tone-1',
  'avatar-tone-2',
  'avatar-tone-3',
  'avatar-tone-4',
  'avatar-tone-5',
]);

const APP_SHARE_URL = 'https://yousefmagdy51.github.io/yousef-live-hub/';
const APP_SHARE_TEXT = 'جرّب تطبيق Yousef Live Hub — كل القنوات واللايف في مكان واحد:';

// ---------------------------------------------------------------------------
// Constants and app state
// ---------------------------------------------------------------------------

// Auth error codes that fall back to a redirect instead of failing (FR-AUTH-4).
const GOOGLE_REDIRECT_FALLBACK_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
]);

// Arabic messages for Firebase error codes (FR-AUTH-9).
const ERROR_MESSAGES = {
  'auth/invalid-email': 'الإيميل مش مكتوب صح',
  'auth/missing-email': 'اكتب الإيميل',
  'auth/user-disabled': 'الحساب ده متوقف',
  'auth/user-not-found': 'الإيميل أو الباسورد غلط',
  'auth/wrong-password': 'الإيميل أو الباسورد غلط',
  'auth/invalid-credential': 'الإيميل أو الباسورد غلط',
  'auth/invalid-login-credentials': 'الإيميل أو الباسورد غلط',
  'auth/email-already-in-use': 'الإيميل ده مستخدم قبل كده',
  'auth/weak-password': 'الباسورد لازم يكون 8 حروف على الأقل',
  'auth/too-many-requests': 'محاولات كتير، استنى شوية وجرب تاني',
  'auth/network-request-failed': 'مفيش اتصال بالإنترنت، اتأكد من النت وجرب تاني',
  'auth/popup-closed-by-user': 'اتقفلت نافذة Google، جرب تاني',
  'auth/popup-blocked': 'المتصفح منع نافذة Google، جرب تاني',
  'auth/cancelled-popup-request': 'اتلغت محاولة الدخول، جرب تاني',
  'auth/operation-not-allowed': 'طريقة الدخول دي مش مفعّلة دلوقتي',
  'auth/account-exists-with-different-credential': 'الإيميل ده مسجل بطريقة دخول تانية',
  'auth/requires-recent-login': 'لازم تسجل خروج وتدخل تاني قبل حذف الحساب',
  'auth/credential-already-in-use': 'الحساب ده مستخدم بالفعل',
  'auth/internal-error': 'حصل خطأ غير متوقع، جرب تاني',
  'permission-denied': 'مش مسموح لك بالعملية دي',
  'unavailable': 'مفيش اتصال بالإنترنت، جرب تاني',
};

let backend = null;

const state = {
  user: null,
  isAdmin: false,
  isOwner: false,
  adminPermissions: [],
  admins: [],
  adminBans: [],
  editingAdminUid: null,
  channels: [],
  channelsStatus: 'idle', // idle | loading | ready | error
  liveData: null,
  liveAvailable: true,
  liveLoading: false,
  editingId: null,
  formBusy: false,
  tournamentBusy: false,
  authMode: 'login',
  theme: 'dark',
  notifyEnabled: false,
};

let currentScreen = 'loading';
let currentUid = null;
let authEpoch = 0;
let channelsUnsub = null;
let liveTimer = null;
let liveFetchToken = 0;
let toastTimer = null;
let pendingAuthError = null;
let notifiedLiveIds = null;
let statsToken = 0;

// Chat state
let chatMessagesUnsub = null;
let chatSettingsUnsub = null;
let chatBanUnsub = null;
let chatMessages = [];
let chatMode = 'all';
let chatBanned = false;
let chatSendBusy = false;

// AI chat review state (admin-only)
let aiReview = null; // { summary, flags: [{ id, category, severity, reason }], reviewed }
let aiReviewBusy = false;
let aiHealth = 'unknown'; // unknown | checking | ready | unconfigured | offline
let aiStatus = { text: '', type: '' }; // type: '' | 'success' | 'error'
let aiHealthToken = 0;
let aiDoneDeleted = new Set();
let aiDoneBanned = new Set();

// Admin panel subscriptions (banned list + admin grants)
let adminBansUnsub = null;
let adminAdminsUnsub = null;
let shareLastFocus = null;

// PWA install helper state (Chrome/Edge prompt + manual fallback instructions)
let deferredInstallPrompt = null;
let installLastFocus = null;
let installCompleted = false;

// Support / donation state: two app-wide slots (primary from support-config.js
// overridden by Firestore `appSettings/support`, and an optional extra slot
// stored in `appSettings/support-2` that starts empty) plus the channel
// currently shown in the shared support sheet (app or one channel).
const APP_SUPPORT_SLOTS = Object.freeze(['primary', 'secondary']);
const staticSupportData = normalizeSupportConfig(supportConfig);
const staticSecondarySupportData = normalizeSupportConfig({
  ...supportConfig,
  name: '',
  title: 'ادعم التطبيق',
  donationUrl: '',
  wallets: [],
});
let appSupportDocs = { primary: null, secondary: null };
const supportSlots = {
  primary: staticSupportData,
  secondary: staticSecondarySupportData,
};
let activeSupportData = supportSlots.primary;
let activeSupportSource = 'app';
let activeSupportSlot = 'primary';
let supportLastFocus = null;
let appSupportUnsub = null;
const adminSupportDirty = { primary: false, secondary: false };
const adminSupportBusy = { primary: false, secondary: false };

function hasAdminPermission(permission) {
  if (!state.isAdmin) return false;
  if (state.isOwner) return true;
  return state.adminPermissions.includes(permission);
}

// ---------------------------------------------------------------------------
// User avatars (photo thumbnail with an initial-letter fallback)
// ---------------------------------------------------------------------------

function userDisplayName(user) {
  if (!user) return 'عضو';
  // The in-app alias (if the user set one) always wins over the name that
  // came from the sign-in provider (e.g. the Google account name).
  if (typeof user.aliasName === 'string' && user.aliasName.trim()) return user.aliasName.trim();
  if (user.displayName) return user.displayName;
  if (user.email) return user.email.split('@')[0];
  return 'عضو';
}

// ---------------------------------------------------------------------------
// In-app alias name ("الاسم المستعار")
// ---------------------------------------------------------------------------
// Signing in with Google (or email/password) never changes: the alias is
// only the name shown inside the app (home header + chat). It is stored in
// Firestore at `users/{uid}` (`aliasName`), mirrored to a per-user
// localStorage fallback so the chosen name still applies on this device if
// the Firestore rules have not been published yet. The Auth profile
// displayName is deliberately left untouched, so clearing the alias goes
// straight back to the original provider name.

const ALIAS_MIN_LENGTH = 2;
const ALIAS_MAX_LENGTH = 30;
const ALIAS_STORAGE_PREFIX = 'ylh-alias:';

function aliasStorageKey(uid) {
  return uid ? `${ALIAS_STORAGE_PREFIX}${uid}` : '';
}

function normalizeAliasName(value) {
  return String(value || '')
    // Drop control characters, then collapse whitespace runs to one space.
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function validateAliasName(value) {
  const alias = normalizeAliasName(value);
  if (!alias) return 'اكتب الاسم المستعار الأول';
  if (Array.from(alias).length < ALIAS_MIN_LENGTH) {
    return `الاسم المستعار قصير أوي، لازم ${ALIAS_MIN_LENGTH} حروف على الأقل`;
  }
  if (Array.from(alias).length > ALIAS_MAX_LENGTH) {
    return `الاسم المستعار طويل أوي، الحد ${ALIAS_MAX_LENGTH} حرف`;
  }
  if (/[<>]/.test(alias)) return 'الاسم المستعار ماينفعش يكون فيه < أو >';
  return '';
}

function readLocalAlias(uid) {
  const key = aliasStorageKey(uid);
  if (!key) return '';
  try {
    return normalizeAliasName(window.localStorage.getItem(key)).slice(0, ALIAS_MAX_LENGTH);
  } catch {
    return '';
  }
}

function writeLocalAlias(uid, alias) {
  const key = aliasStorageKey(uid);
  if (!key) return;
  try {
    if (alias) window.localStorage.setItem(key, alias);
    else window.localStorage.removeItem(key);
  } catch {
    // Ignore storage failures (private mode / quota).
  }
}

let aliasBusy = false;

function syncAliasUI() {
  const user = state.user;
  const alias = user && typeof user.aliasName === 'string' ? user.aliasName.trim() : '';
  const shownName = userDisplayName(user);

  if (els.homeUserNameRow) els.homeUserNameRow.hidden = !alias;
  if (els.homeUserName) els.homeUserName.textContent = alias;
  if (els.aliasCurrentName) els.aliasCurrentName.textContent = user ? shownName : '—';
  if (els.aliasCurrentEmail) els.aliasCurrentEmail.textContent = user ? user.email || '' : '';
  if (els.aliasAvatar) {
    fillAvatar(els.aliasAvatar, user ? user.photoURL : '', shownName, user ? user.uid : 'guest');
  }
  if (els.aliasClearBtn) els.aliasClearBtn.hidden = !alias;
  // Never clobber text the user is typing right now.
  if (els.aliasNameInput && document.activeElement !== els.aliasNameInput) {
    els.aliasNameInput.value = alias;
  }
}

function avatarInitial(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return 'ع';
  return Array.from(trimmed)[0].toUpperCase();
}

function avatarToneClass(seed) {
  let hash = 0;
  for (const ch of String(seed || '')) {
    hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function fillAvatar(container, photoURL, name, seed) {
  if (!container) return;
  container.classList.remove(...AVATAR_TONES);
  container.classList.add(avatarToneClass(seed || name));
  const initial = document.createElement('span');
  initial.className = 'user-avatar-initial';
  initial.textContent = avatarInitial(name);
  container.replaceChildren(initial);
  const url = typeof photoURL === 'string' ? photoURL.trim() : '';
  // Uploaded profile pictures are small resized data URLs (see the chat
  // profile-picture upload); account photos are https URLs. Both are safe.
  const isDataImage = /^data:image\/(?:jpeg|png|webp);base64,/i.test(url);
  if (url && (isSafeHttpsUrl(url) || isDataImage)) {
    const img = document.createElement('img');
    img.className = 'user-avatar-img';
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.src = url;
    img.addEventListener('error', () => img.remove());
    container.appendChild(img);
  }
}

function createUserAvatar(photoURL, name, seed, extraClass = '') {
  const wrap = document.createElement('span');
  wrap.className = `user-avatar${extraClass ? ` ${extraClass}` : ''}`;
  wrap.setAttribute('aria-hidden', 'true');
  fillAvatar(wrap, photoURL, name, seed);
  return wrap;
}

// ---------------------------------------------------------------------------
// Small UI helpers
// ---------------------------------------------------------------------------

function showToast(message, type = 'success') {
  els.toast.textContent = message;
  els.toast.dataset.type = type;
  els.toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  els.toast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, type === 'error' ? 8000 : 4500);
}

function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  if (busy) button.setAttribute('aria-busy', 'true');
  else button.removeAttribute('aria-busy');
}

function authErrorMessage(error) {
  const code = error && typeof error.code === 'string' ? error.code : '';
  return ERROR_MESSAGES[code] || 'حصل خطأ، جرب تاني';
}

function firestoreErrorMessage(error) {
  const code = error && typeof error.code === 'string' ? error.code : '';
  if (code === 'permission-denied') return 'مش مسموح لك بالعملية دي';
  if (code === 'not-found') return 'القناة دي مش موجودة، جرب تحدّث الصفحة';
  if (code === 'unavailable' || code === 'auth/network-request-failed') {
    return 'مفيش اتصال بالإنترنت، جرب تاني';
  }
  return 'حصل خطأ، جرب تاني';
}

function showFormMessage(element, message, type = 'error') {
  element.textContent = message;
  element.hidden = false;
  element.classList.toggle('is-success', type === 'success');
}

function hideFormMessage(element) {
  element.textContent = '';
  element.hidden = true;
  element.classList.remove('is-success');
}

function formatCount(count, one, two, few, many) {
  if (count === 1) return one;
  if (count === 2) return two;
  if (count >= 3 && count <= 10) return `${count} ${few}`;
  return `${count} ${many}`;
}

// Human-friendly relative time for live.json updatedAt (no exact seconds).
function formatRelativeTime(timestampMs, nowMs) {
  const diff = Math.max(0, nowMs - timestampMs);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'دلوقتي';
  if (minutes < 60) {
    return `من ${formatCount(minutes, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')}`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `من ${formatCount(hours, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}`;
  }
  const days = Math.floor(hours / 24);
  return `من ${formatCount(days, 'يوم', 'يومين', 'أيام', 'يوم')}`;
}

// Client-side UUID v4 for new channel document IDs (section 7.1).
function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// ---------------------------------------------------------------------------
// Local preferences: theme and live notifications
// ---------------------------------------------------------------------------

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage failures (private mode / quota).
  }
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLORS[theme] || THEME_COLORS.dark);
}

function initTheme() {
  const saved = readStorage(THEME_KEY);
  applyTheme(saved === 'light' ? 'light' : 'dark');
  for (const btn of document.querySelectorAll('.theme-toggle')) {
    btn.addEventListener('click', () => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      writeStorage(THEME_KEY, next);
    });
  }
}

// ---------------------------------------------------------------------------
// Animated promotional background
// ---------------------------------------------------------------------------
// Decorative fixed layer behind every screen (#app-bg in index.html): the
// artwork drifts slowly while CSS auroras, light sweeps and glowing beams run
// on the compositor, and a small canvas adds drifting glow particles.
// It never intercepts input, pauses when the tab is hidden, honours
// prefers-reduced-motion / Save-Data, and throttles to ~30fps with a capped
// device pixel ratio to stay light on CPU, GPU and battery.

function initAnimatedBackground() {
  const root = $('app-bg');
  const canvas = $('app-bg-canvas');
  if (!root || !canvas || typeof canvas.getContext !== 'function') return;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const reduceQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  const connection =
    navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = Boolean(connection && connection.saveData);
  const DPR_CAP = 1.5;
  const FRAME_INTERVAL_MS = 34; // ambient particles look smooth at ~30fps
  const SPRITE_SIZE = 48;

  let width = 0;
  let height = 0;
  let particles = [];
  let sprites = [];
  let rafId = 0;
  let lastTime = 0;
  let staticOnly = false;
  let resizeTimer = 0;

  function makeGlowSprite(inner, mid, outer) {
    const sprite = document.createElement('canvas');
    sprite.width = SPRITE_SIZE;
    sprite.height = SPRITE_SIZE;
    const sctx = sprite.getContext('2d');
    if (!sctx) return null;
    const half = SPRITE_SIZE / 2;
    const gradient = sctx.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(0.28, mid);
    gradient.addColorStop(0.62, outer);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = gradient;
    sctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    return sprite;
  }

  function buildSprites() {
    sprites = [
      makeGlowSprite('rgba(224, 247, 255, 0.95)', 'rgba(103, 232, 249, 0.55)', 'rgba(59, 130, 246, 0.2)'),
      makeGlowSprite('rgba(237, 233, 254, 0.95)', 'rgba(167, 139, 250, 0.5)', 'rgba(139, 92, 246, 0.2)'),
      makeGlowSprite('rgba(255, 228, 238, 0.95)', 'rgba(251, 113, 133, 0.48)', 'rgba(225, 29, 72, 0.18)'),
    ].filter(Boolean);
  }

  function createParticles() {
    const area = Math.max(1, width * height);
    const count = Math.min(44, Math.max(16, Math.round(area / 36000)));
    particles = Array.from({ length: count }, () => {
      const roll = Math.random();
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size: 5 + Math.random() * 9,
        vx: (Math.random() - 0.5) * 6,
        vy: -(3 + Math.random() * 8),
        alpha: 0.22 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        twinkle: 0.5 + Math.random() * 1.1,
        sprite: sprites[roll < 0.68 ? 0 : roll < 0.88 ? 1 : 2] || sprites[0] || null,
      };
    });
  }

  function draw(stepMs) {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const step = stepMs / 1000;
    for (const particle of particles) {
      if (step > 0) {
        particle.x += particle.vx * step;
        particle.y += particle.vy * step;
        particle.phase += particle.twinkle * step;
        if (particle.y < -20) {
          particle.y = height + 20;
          particle.x = Math.random() * width;
        }
        if (particle.x < -20) particle.x = width + 20;
        else if (particle.x > width + 20) particle.x = -20;
      }
      if (!particle.sprite) continue;
      const twinkle = 0.6 + 0.4 * Math.sin(particle.phase);
      ctx.globalAlpha = Math.max(0, Math.min(1, particle.alpha * twinkle));
      ctx.drawImage(
        particle.sprite,
        particle.x - particle.size / 2,
        particle.y - particle.size / 2,
        particle.size,
        particle.size
      );
    }
    ctx.globalAlpha = 1;
  }

  function measure() {
    width = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
    height = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    createParticles();
    draw(0);
  }

  function frame(now) {
    rafId = 0;
    if (staticOnly || document.hidden) return;
    if (!lastTime) lastTime = now;
    const elapsed = now - lastTime;
    if (elapsed >= FRAME_INTERVAL_MS) {
      lastTime = now;
      draw(Math.min(elapsed, 120));
    }
    rafId = window.requestAnimationFrame(frame);
  }

  function start() {
    if (staticOnly || document.hidden) return;
    if (rafId) return;
    if (typeof window.requestAnimationFrame !== 'function') {
      staticOnly = true;
      root.classList.add('is-static');
      return;
    }
    lastTime = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  function stop() {
    if (rafId && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    rafId = 0;
  }

  function syncMotion() {
    const reduced = Boolean(reduceQuery && reduceQuery.matches);
    staticOnly = reduced || saveData;
    root.classList.toggle('is-static', staticOnly);
    if (staticOnly) {
      stop();
      draw(0);
    } else {
      start();
    }
  }

  function handleResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      measure();
      if (staticOnly) draw(0);
    }, 150);
  }

  buildSprites();
  measure();
  syncMotion();

  window.addEventListener('resize', handleResize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    document.documentElement.classList.toggle('app-bg-paused', document.hidden);
    if (document.hidden) stop();
    else syncMotion();
  });
  if (reduceQuery) {
    if (typeof reduceQuery.addEventListener === 'function') {
      reduceQuery.addEventListener('change', syncMotion);
    } else if (typeof reduceQuery.addListener === 'function') {
      reduceQuery.addListener(syncMotion);
    }
  }
}

function notificationsSupported() {
  return typeof window.Notification !== 'undefined';
}

function updateNotifyButton() {
  if (!els.notifyBtn) return;
  const enabled = state.notifyEnabled && notificationsSupported();
  els.notifyBtn.setAttribute('aria-pressed', String(enabled));
  if (els.notifyBtnLabel) {
    els.notifyBtnLabel.textContent = enabled ? 'التنبيهات مفعّلة' : 'تنبيهات اللايف';
  }
}

function currentLiveIds() {
  return getMergedChannels().filter((item) => item.state.effectiveLive).map((item) => item.channel.id);
}

async function handleNotifyClick() {
  if (!notificationsSupported()) {
    showToast('المتصفح ده مش بيدعم الإشعارات', 'error');
    return;
  }
  if (state.notifyEnabled) {
    state.notifyEnabled = false;
    writeStorage(NOTIFY_KEY, '0');
    updateNotifyButton();
    showToast('تم إيقاف تنبيهات اللايف', 'success');
    return;
  }
  let permission = window.Notification.permission;
  if (permission === 'default' && typeof window.Notification.requestPermission === 'function') {
    try {
      permission = await window.Notification.requestPermission();
    } catch {
      permission = 'denied';
    }
  }
  if (permission !== 'granted') {
    showToast('لازم تسمح بالإشعارات من المتصفح الأول', 'error');
    return;
  }
  state.notifyEnabled = true;
  writeStorage(NOTIFY_KEY, '1');
  notifiedLiveIds = new Set(currentLiveIds());
  updateNotifyButton();
  showToast('تم تفعيل تنبيهات اللايف', 'success');
}

function initNotifyPreference() {
  state.notifyEnabled =
    readStorage(NOTIFY_KEY) === '1' &&
    notificationsSupported() &&
    window.Notification.permission === 'granted';
  updateNotifyButton();
  if (els.notifyBtn) els.notifyBtn.addEventListener('click', handleNotifyClick);
}

function showLiveNotification(item) {
  const name = channelDisplayName(item.channel) || 'قناة';
  const title = `${name} طلعت لايف دلوقتي!`;
  const options = {
    body: 'اضغط عشان تفتح البث المباشر',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: `ylh-live-${item.channel.id}`,
    data: { url: item.state.href || location.href },
  };
  const fallback = () => {
    try {
      const notification = new window.Notification(title, options);
      notification.onclick = () => {
        window.focus();
        if (options.data.url) window.open(options.data.url, '_blank', 'noopener');
      };
    } catch {
      // Notifications are a progressive enhancement; never block rendering.
    }
  };
  if (navigator.serviceWorker && navigator.serviceWorker.ready) {
    navigator.serviceWorker.ready
      .then((registration) => registration.showNotification(title, options))
      .catch(fallback);
  } else {
    fallback();
  }
}

function maybeNotifyLive(merged) {
  if (!state.notifyEnabled || !notificationsSupported()) return;
  if (window.Notification.permission !== 'granted') return;
  const liveItems = merged.filter((item) => item.state.effectiveLive);
  const liveIds = new Set(liveItems.map((item) => item.channel.id));
  if (notifiedLiveIds === null) {
    notifiedLiveIds = liveIds;
    return;
  }
  const fresh = liveItems.filter((item) => !notifiedLiveIds.has(item.channel.id));
  notifiedLiveIds = liveIds;
  for (const item of fresh) showLiveNotification(item);
}

// ---------------------------------------------------------------------------
// Anonymous usage events (no personal data) and admin statistics
// ---------------------------------------------------------------------------

function logEvent(type) {
  if (!EVENT_TYPES.includes(type)) return;
  if (!backend || typeof backend.logEvent !== 'function') return;
  try {
    Promise.resolve(backend.logEvent(type)).catch(() => {});
  } catch {
    // Analytics must never break the app.
  }
}

function trackVisitOnce() {
  try {
    if (window.sessionStorage.getItem(SESSION_VISIT_KEY)) return;
    window.sessionStorage.setItem(SESSION_VISIT_KEY, '1');
  } catch {
    // Session storage blocked: still count the visit once per page load.
  }
  logEvent('visit');
}

function isStandaloneDisplay() {
  const mediaMatch =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return mediaMatch || window.navigator.standalone === true;
}

function trackInstallIfNeeded() {
  if (!isStandaloneDisplay()) return;
  if (readStorage(INSTALL_KEY) === '1') return;
  writeStorage(INSTALL_KEY, '1');
  logEvent('install');
}

function formatStat(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toLocaleString('en-US') : '—';
}

async function loadAdminStats() {
  const token = ++statsToken;
  if (els.statsNote) els.statsNote.hidden = true;
  try {
    if (!backend || typeof backend.getStats !== 'function') throw new Error('stats_unavailable');
    const stats = await backend.getStats();
    if (token !== statsToken) return;
    els.statsVisits.textContent = formatStat(stats && stats.visits);
    els.statsInstalls.textContent = formatStat(stats && stats.installs);
    els.statsLogins.textContent = formatStat(stats && stats.logins);
  } catch {
    if (token !== statsToken) return;
    els.statsVisits.textContent = '—';
    els.statsInstalls.textContent = '—';
    els.statsLogins.textContent = '—';
    if (els.statsNote) els.statsNote.hidden = false;
  }
}

// ---------------------------------------------------------------------------
// Backend: real Firebase SDK (dynamic import) or Playwright test fake
// ---------------------------------------------------------------------------

async function createFirebaseBackend() {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
  const [appSdk, authSdk, storeSdk] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
  ]);

  const app = appSdk.initializeApp(firebaseConfig);
  const auth = authSdk.getAuth(app);
  try {
    // Session survives closing the browser (FR-AUTH-7).
    await authSdk.setPersistence(auth, authSdk.browserLocalPersistence);
  } catch {
    // Fall back to the SDK default persistence if the browser rejects it.
  }
  // Full offline support: Firestore persistent cache keeps previously loaded
  // channels and admin data available without a network connection.
  let db;
  try {
    db = storeSdk.initializeFirestore(app, {
      localCache: storeSdk.persistentLocalCache({
        tabManager: storeSdk.persistentMultipleTabManager(),
      }),
    });
  } catch {
    db = storeSdk.getFirestore(app);
  }
  const googleProvider = new authSdk.GoogleAuthProvider();

  const toUser = (firebaseUser) =>
    firebaseUser
      ? {
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          emailVerified: firebaseUser.emailVerified === true,
          displayName: firebaseUser.displayName || '',
          photoURL: firebaseUser.photoURL || '',
        }
      : null;

  return {
    onAuthChange(callback) {
      return authSdk.onAuthStateChanged(auth, (firebaseUser) => callback(toUser(firebaseUser)));
    },

    async getRedirectResult() {
      const result = await authSdk.getRedirectResult(auth);
      return result ? toUser(result.user) : null;
    },

    async signUp(email, password) {
      const credential = await authSdk.createUserWithEmailAndPassword(auth, email, password);
      let verificationSent = true;
      try {
        await authSdk.sendEmailVerification(credential.user);
      } catch {
        verificationSent = false;
      }
      return { user: toUser(credential.user), verificationSent };
    },

    async signInWithEmail(email, password) {
      const credential = await authSdk.signInWithEmailAndPassword(auth, email, password);
      return toUser(credential.user);
    },

    async signInWithGooglePopup() {
      const credential = await authSdk.signInWithPopup(auth, googleProvider);
      return toUser(credential.user);
    },

    async signInWithGoogleRedirect() {
      await authSdk.signInWithRedirect(auth, googleProvider);
    },

    async sendPasswordReset(email) {
      await authSdk.sendPasswordResetEmail(auth, email);
    },

    async signOut() {
      await authSdk.signOut(auth);
    },

    async getIdToken() {
      if (!auth.currentUser) return '';
      try {
        return await auth.currentUser.getIdToken();
      } catch {
        return '';
      }
    },

    async reloadUser() {
      if (!auth.currentUser) return null;
      await authSdk.reload(auth.currentUser);
      return toUser(auth.currentUser);
    },

    // In-app alias name stored at users/{uid}.aliasName. The Auth profile
    // displayName (usually the Google account name) is never touched, so
    // clearing the alias restores the provider name everywhere.
    async getAliasName(uid) {
      if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return '';
      const snapshot = await storeSdk.getDoc(storeSdk.doc(db, 'users', uid));
      if (!snapshot.exists()) return '';
      const data = snapshot.data() || {};
      return typeof data.aliasName === 'string' ? data.aliasName.trim().slice(0, 30) : '';
    },

    async setAliasName(uid, aliasName) {
      const user = auth.currentUser;
      if (!user || user.uid !== uid) {
        const error = new Error('no current user');
        error.code = 'auth/no-current-user';
        throw error;
      }
      const clean = String(aliasName || '').trim();
      await storeSdk.setDoc(
        storeSdk.doc(db, 'users', uid),
        { aliasName: clean, updatedAt: storeSdk.serverTimestamp() },
        { merge: true },
      );
      return clean;
    },

    // Uploaded profile picture (small resized data URL) at
    // users/{uid}.profilePhotoURL. Chat-only: the Auth photoURL used by the
    // home header is never touched, and messages snapshot this URL so other
    // members see the same picture.
    async getProfilePhoto(uid) {
      if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return '';
      const snapshot = await storeSdk.getDoc(storeSdk.doc(db, 'users', uid));
      if (!snapshot.exists()) return '';
      const data = snapshot.data() || {};
      const value = typeof data.profilePhotoURL === 'string' ? data.profilePhotoURL : '';
      return /^data:image\/(?:jpeg|png|webp);base64,/i.test(value) ? value.slice(0, 65536) : '';
    },

    async setProfilePhoto(uid, profilePhotoURL) {
      const user = auth.currentUser;
      if (!user || user.uid !== uid) {
        const error = new Error('no current user');
        error.code = 'auth/no-current-user';
        throw error;
      }
      const clean = String(profilePhotoURL || '');
      if (clean && !/^data:image\/(?:jpeg|png|webp);base64,/.test(clean)) {
        const error = new Error('invalid profile photo');
        error.code = 'invalid-argument';
        throw error;
      }
      await storeSdk.setDoc(
        storeSdk.doc(db, 'users', uid),
        { profilePhotoURL: clean, updatedAt: storeSdk.serverTimestamp() },
        { merge: true },
      );
      return clean;
    },

    async deleteAccount() {
      const user = auth.currentUser;
      if (!user) {
        const error = new Error('no current user');
        error.code = 'auth/no-current-user';
        throw error;
      }
      // Section 7.3: remove the matching admins/{uid} document when allowed.
      // The mandated rules set admins write to false, so this is best-effort;
      // leftover admin documents must be removed from the Console (DECISIONS.md).
      try {
        await storeSdk.deleteDoc(storeSdk.doc(db, 'admins', user.uid));
      } catch {
        // permission-denied is expected with the mandated rules.
      }
      // Best-effort cleanup of the in-app alias profile document.
      try {
        await storeSdk.deleteDoc(storeSdk.doc(db, 'users', user.uid));
      } catch {
        // Ignore: the Auth account deletion below is what matters.
      }
      await authSdk.deleteUser(user);
    },

    async getAdminInfo(uid) {
      const empty = { admin: false, owner: false, permissions: [] };
      if (!uid) return empty;
      try {
        const snapshot = await storeSdk.getDoc(storeSdk.doc(db, 'admins', uid));
        if (!snapshot.exists()) return empty;
        const data = snapshot.data() || {};
        // Legacy admin documents without a `permissions` field are the main
        // (owner) admin and keep full access, mirroring firestore.rules.
        if (!Object.prototype.hasOwnProperty.call(data, 'permissions')) {
          return { admin: true, owner: true, permissions: [...ADMIN_PERMISSIONS] };
        }
        const permissions = Array.isArray(data.permissions)
          ? data.permissions.filter((p) => ADMIN_PERMISSIONS.includes(p))
          : [];
        return { admin: true, owner: false, permissions };
      } catch (error) {
        if (error && error.code === 'permission-denied') return empty;
        throw error;
      }
    },

    subscribeAdmins(callback) {
      return storeSdk.onSnapshot(
        storeSdk.collection(db, 'admins'),
        (snapshot) => {
          const items = snapshot.docs.map((docSnap) => {
            const d = docSnap.data() || {};
            const hasPermissions = Object.prototype.hasOwnProperty.call(d, 'permissions');
            return {
              id: docSnap.id,
              email: typeof d.email === 'string' ? d.email : '',
              displayName: typeof d.displayName === 'string' ? d.displayName : '',
              permissions: hasPermissions
                ? (Array.isArray(d.permissions)
                  ? d.permissions.filter((p) => ADMIN_PERMISSIONS.includes(p))
                  : [])
                : null,
            };
          });
          callback(items, null);
        },
        (error) => callback([], error),
      );
    },

    async saveAdmin(uid, { email, displayName, permissions, addedBy, isEdit }) {
      const ref = storeSdk.doc(db, 'admins', uid);
      const cleanPermissions = (Array.isArray(permissions) ? permissions : [])
        .filter((p) => ADMIN_PERMISSIONS.includes(p));
      if (isEdit) {
        await storeSdk.updateDoc(ref, {
          email: email || '',
          displayName: displayName || '',
          permissions: cleanPermissions,
          updatedAt: storeSdk.serverTimestamp(),
        });
      } else {
        await storeSdk.setDoc(ref, {
          email: email || '',
          displayName: displayName || '',
          permissions: cleanPermissions,
          addedBy,
          createdAt: storeSdk.serverTimestamp(),
          updatedAt: storeSdk.serverTimestamp(),
        });
      }
    },

    async deleteAdmin(uid) {
      await storeSdk.deleteDoc(storeSdk.doc(db, 'admins', uid));
    },

    subscribeChannels(onData, onError) {
      // Live updates from Firestore (FR-HOME-5); sorting is done client-side.
      return storeSdk.onSnapshot(
        storeSdk.collection(db, 'channels'),
        (snapshot) => {
          onData(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
        },
        (error) => onError(error)
      );
    },

    async setChannel(id, fields) {
      await storeSdk.setDoc(storeSdk.doc(db, 'channels', id), {
        ...fields,
        manualLive: false,
        createdAt: storeSdk.serverTimestamp(),
        updatedAt: storeSdk.serverTimestamp(),
      });
    },

    async updateChannel(id, fields, removeFields = []) {
      const data = { ...fields, updatedAt: storeSdk.serverTimestamp() };
      for (const key of removeFields) {
        data[key] = storeSdk.deleteField();
      }
      await storeSdk.updateDoc(storeSdk.doc(db, 'channels', id), data);
    },

    async deleteChannel(id) {
      await storeSdk.deleteDoc(storeSdk.doc(db, 'channels', id));
    },

    subscribeAppSupport(callback) {
      let active = true;
      const current = { primary: null, secondary: null };
      const handleSnapshot = (slot) => (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          current[slot] = null;
        } else {
          const d = snap.data() || {};
          current[slot] = {
            name: typeof d.name === 'string' ? d.name : '',
            donationUrl: typeof d.donationUrl === 'string' ? d.donationUrl : '',
            wallets: Array.isArray(d.wallets) ? d.wallets : [],
          };
        }
        callback(
          {
            primary: current.primary ? { ...current.primary } : null,
            secondary: current.secondary ? { ...current.secondary } : null,
          },
          null,
        );
      };
      const onError = (error) => {
        if (active) callback(null, error);
      };
      const unsubPrimary = storeSdk.onSnapshot(
        storeSdk.doc(db, 'appSettings', 'support'),
        handleSnapshot('primary'),
        onError,
      );
      const unsubSecondary = storeSdk.onSnapshot(
        storeSdk.doc(db, 'appSettings', 'support-2'),
        handleSnapshot('secondary'),
        onError,
      );
      return () => {
        active = false;
        unsubPrimary();
        unsubSecondary();
      };
    },

    async saveAppSupport({ name, donationUrl, wallets }, adminUid, slot = 'primary') {
      const docId = slot === 'secondary' ? 'support-2' : 'support';
      const ref = storeSdk.doc(db, 'appSettings', docId);
      await storeSdk.setDoc(ref, {
        name: typeof name === 'string' ? name : '',
        donationUrl: typeof donationUrl === 'string' ? donationUrl : '',
        wallets: (Array.isArray(wallets) ? wallets : []).map((wallet) => ({
          label: typeof wallet.label === 'string' ? wallet.label : '',
          value: typeof wallet.value === 'string' ? wallet.value : '',
        })),
        updatedAt: storeSdk.serverTimestamp(),
        updatedBy: adminUid,
      });
    },

    async setManualLive(id, value) {
      await storeSdk.updateDoc(storeSdk.doc(db, 'channels', id), {
        manualLive: value === true,
        updatedAt: storeSdk.serverTimestamp(),
      });
    },

    // Anonymous usage events; failures are ignored by the caller.
    async logEvent(type) {
      if (!EVENT_TYPES.includes(type)) return;
      await storeSdk.addDoc(storeSdk.collection(db, 'events'), {
        type,
        createdAt: storeSdk.serverTimestamp(),
      });
    },

    async getStats() {
      const pairs = [
        ['visit', 'visits'],
        ['install', 'installs'],
        ['login', 'logins'],
      ];
      const entries = await Promise.all(
        pairs.map(async ([type, key]) => {
          try {
            const snapshot = await storeSdk.getCountFromServer(
              storeSdk.query(
                storeSdk.collection(db, 'events'),
                storeSdk.where('type', '==', type)
              )
            );
            return [key, snapshot.data().count];
          } catch {
            return [key, null];
          }
        })
      );
      const stats = Object.fromEntries(entries);
      if (Object.values(stats).every((value) => value === null)) {
        const error = new Error('stats_unavailable');
        error.code = 'permission-denied';
        throw error;
      }
      return stats;
    },

    subscribeChatMessages(callback) {
      const q = storeSdk.query(
        storeSdk.collection(db, 'chatMessages'),
        storeSdk.orderBy('createdAt', 'asc'),
        storeSdk.limit(150),
      );
      return storeSdk.onSnapshot(
        q,
        (snapshot) => {
          const items = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data() || {};
            items.push({
              id: docSnap.id,
              text: typeof d.text === 'string' ? d.text : '',
              uid: typeof d.uid === 'string' ? d.uid : '',
              displayName: typeof d.displayName === 'string' ? d.displayName : '',
              photoURL: typeof d.photoURL === 'string' ? d.photoURL : '',
              createdAt: d.createdAt && typeof d.createdAt.toDate === 'function' ? d.createdAt.toDate() : null,
            });
          });
          callback(items, null);
        },
        (error) => callback([], error),
      );
    },

    async sendChatMessage({ text, uid, displayName, photoURL }) {
      await storeSdk.addDoc(storeSdk.collection(db, 'chatMessages'), {
        text,
        uid,
        displayName: displayName || '',
        photoURL: photoURL || '',
        createdAt: storeSdk.serverTimestamp(),
      });
    },

    subscribeChatSettings(callback) {
      const ref = storeSdk.doc(db, 'chatSettings', 'config');
      return storeSdk.onSnapshot(
        ref,
        (snap) => {
          const d = snap.exists() ? (snap.data() || {}) : {};
          callback({ mode: d.mode === 'admins' ? 'admins' : 'all' }, null);
        },
        (error) => callback({ mode: 'all' }, error),
      );
    },

    async setChatMode(mode, adminUid) {
      const ref = storeSdk.doc(db, 'chatSettings', 'config');
      await storeSdk.setDoc(ref, {
        mode: mode === 'admins' ? 'admins' : 'all',
        updatedAt: storeSdk.serverTimestamp(),
        updatedBy: adminUid,
      });
    },

    subscribeChatBan(uid, callback) {
      if (!uid) { callback(false, null); return () => {}; }
      const ref = storeSdk.doc(db, 'chatBans', uid);
      return storeSdk.onSnapshot(
        ref,
        (snap) => callback(snap.exists(), null),
        () => callback(false, null),
      );
    },

    async banUser({ uid, displayName, adminUid }) {
      const ref = storeSdk.doc(db, 'chatBans', uid);
      await storeSdk.setDoc(ref, {
        uid,
        displayName: displayName || '',
        bannedBy: adminUid,
        createdAt: storeSdk.serverTimestamp(),
      });
    },

    subscribeChatBans(callback) {
      return storeSdk.onSnapshot(
        storeSdk.collection(db, 'chatBans'),
        (snapshot) => {
          const items = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data() || {};
            items.push({
              uid: docSnap.id,
              displayName: typeof d.displayName === 'string' ? d.displayName : '',
              bannedBy: typeof d.bannedBy === 'string' ? d.bannedBy : '',
              createdAt: d.createdAt && typeof d.createdAt.toDate === 'function' ? d.createdAt.toDate() : null,
            });
          });
          callback(items, null);
        },
        (error) => callback([], error),
      );
    },

    async unbanUser(uid) {
      await storeSdk.deleteDoc(storeSdk.doc(db, 'chatBans', uid));
    },

    async deleteChatMessage(messageId) {
      await storeSdk.deleteDoc(storeSdk.doc(db, 'chatMessages', messageId));
    },
  };
}

async function createBackend() {
  // Playwright injects a fake backend through this global before page scripts
  // run; real users never set it. See tests/fake-backend.mjs.
  if (window.__YLH_TEST_BACKEND__) return window.__YLH_TEST_BACKEND__;

  const missingConfig =
    !firebaseConfig ||
    typeof firebaseConfig.projectId !== 'string' ||
    firebaseConfig.projectId.startsWith('YOUR_') ||
    typeof firebaseConfig.apiKey !== 'string' ||
    firebaseConfig.apiKey.startsWith('YOUR_');
  if (missingConfig) {
    const error = new Error('Firebase config placeholders were not replaced');
    error.code = 'app/config-missing';
    throw error;
  }
  return createFirebaseBackend();
}

// ---------------------------------------------------------------------------
// Screens and routing
// ---------------------------------------------------------------------------

function showScreen(name) {
  els.loadingScreen.hidden = name !== 'loading';
  els.authScreen.hidden = name !== 'auth';
  els.homeScreen.hidden = name !== 'home';
  els.adminScreen.hidden = name !== 'admin';
  els.tournamentScreen.hidden = name !== 'tournament';
  if (els.chatScreen) els.chatScreen.hidden = name !== 'chat';
  // Reserve space for the floating bottom nav (footer + toast offsets).
  document.body.classList.toggle('has-home-nav', name === 'home');
  if (name === 'home') setActiveBottomNav('home');
  if (name === 'chat') setActiveBottomNav('chat');

  if (currentScreen !== name) {
    currentScreen = name;
    if (name !== 'loading') {
      window.scrollTo(0, 0);
      // Move keyboard/screen-reader focus to the screen heading.
      const heading = document.querySelector(`#${name}-screen h1, #${name}-screen h2`);
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }
  }
}

function clearRouteHash() {
  if (location.hash) {
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }
}

async function route(epoch) {
  if (!state.user) {
    stopAdminSubscriptions();
    if (location.hash === '#admin') clearRouteHash();
    // The community chat is public read-only for guests (writing still needs
    // an account), so guests can open it from the landing page or #chat.
    if (location.hash === '#chat') {
      updateHomeHeader();
      showScreen('chat');
      startChatSubscriptions();
      renderChat();
      return;
    }
    stopChatSubscriptions();
    updateHomeHeader();
    showScreen('auth');
    return;
  }

  if (location.hash === '#admin') {
    // Refresh emailVerified from Firebase before allowing the admin panel.
    try {
      const fresh = await backend.reloadUser();
      if (epoch !== undefined && epoch !== authEpoch) return;
      if (fresh) state.user = { ...state.user, ...fresh };
    } catch {
      // Offline or reload failure: keep the current user snapshot.
    }

    if (!state.isAdmin) {
      showToast('مش مسموح لك بالدخول للوحة التحكم', 'error');
      clearRouteHash();
      updateHomeHeader();
      renderChannelLists();
      showScreen('home');
      return;
    }
    if (!state.user.emailVerified) {
      showToast('لازم تأكد إيميلك الأول', 'error');
      clearRouteHash();
      updateHomeHeader();
      renderChannelLists();
      showScreen('home');
      return;
    }
    stopChatSubscriptions();
    updateHomeHeader();
    showScreen('admin');
    renderAdminPanels();
    renderAdminChannels();
    resetAllAdminSupportForms();
    if (hasAdminPermission('stats')) loadAdminStats();
    if (hasAdminPermission('chatBan')) startAdminBansSubscription();
    else stopAdminBansSubscription();
    if (state.isOwner) startAdminAdminsSubscription();
    else stopAdminAdminsSubscription();
    return;
  }

  if (location.hash === '#tournament') {
    stopChatSubscriptions();
    stopAdminSubscriptions();
    updateHomeHeader();
    showScreen('tournament');
    prepareTournamentScreen();
    return;
  }

  if (location.hash === '#chat') {
    stopAdminSubscriptions();
    updateHomeHeader();
    showScreen('chat');
    startChatSubscriptions();
    renderChat();
    return;
  }

  stopChatSubscriptions();
  stopAdminSubscriptions();
  updateHomeHeader();
  renderChannelLists();
  setActiveBottomNav('home');
  showScreen('home');
}

function updateHomeHeader() {
  const user = state.user;
  els.homeUserEmail.textContent = user ? user.email || '' : '';
  if (els.homeUserAvatar) {
    fillAvatar(els.homeUserAvatar, user ? user.photoURL : '', userDisplayName(user), user ? user.uid : 'guest');
  }
  syncAliasUI();
  els.verifyNotice.hidden = !(user && !user.emailVerified);
  const isAdmin = Boolean(user && state.isAdmin);
  els.adminOpenBtn.hidden = !isAdmin;
  if (els.bottomNavStats) {
    els.bottomNavStats.hidden = !(isAdmin && hasAdminPermission('stats'));
  }
}

function setActiveBottomNav(name) {
  [els.bottomNavHome, els.bottomNavAccount, els.bottomNavStats, els.bottomNavChat].forEach((button) => {
    if (!button) return;
    const active = button.dataset.nav === name;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function prefersReducedMotion() {
  return Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
}

// ---------------------------------------------------------------------------
// Authentication flows
// ---------------------------------------------------------------------------

function openAuthForm(mode) {
  setAuthMode(mode, true);
  if (els.authCard && typeof els.authCard.scrollIntoView === 'function') {
    els.authCard.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'center',
    });
  }
}

function setAuthMode(mode, moveFocus = false) {
  state.authMode = mode;
  const isLogin = mode === 'login';
  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';

  els.tabLogin.classList.toggle('is-active', isLogin);
  els.tabLogin.setAttribute('aria-selected', String(isLogin));
  els.tabRegister.classList.toggle('is-active', isRegister);
  els.tabRegister.setAttribute('aria-selected', String(isRegister));

  els.loginForm.hidden = !isLogin;
  els.registerForm.hidden = !isRegister;
  els.forgotForm.hidden = !isForgot;

  els.authTabs.hidden = isForgot;
  els.authDivider.hidden = isForgot;
  els.googleBtn.hidden = isForgot;

  hideFormMessage(els.loginMessage);
  hideFormMessage(els.registerMessage);
  hideFormMessage(els.forgotMessage);
  hideFormMessage(els.authGlobalMessage);

  if (moveFocus) {
    if (isLogin) els.loginEmail.focus();
    else if (isRegister) els.registerEmail.focus();
    else els.forgotEmail.focus();
  }
}

async function handleLoginSubmit(event) {
  event.preventDefault();
  hideFormMessage(els.loginMessage);

  const email = els.loginEmail.value.trim();
  const password = els.loginPassword.value;
  if (!email) {
    showFormMessage(els.loginMessage, 'اكتب الإيميل');
    els.loginEmail.focus();
    return;
  }
  if (!isValidEmail(email)) {
    showFormMessage(els.loginMessage, 'اكتب إيميل صحيح');
    els.loginEmail.focus();
    return;
  }
  if (!password) {
    showFormMessage(els.loginMessage, 'اكتب الباسورد');
    els.loginPassword.focus();
    return;
  }

  setBusy(els.loginSubmit, true);
  try {
    await backend.signInWithEmail(email, password);
    els.loginForm.reset();
  } catch (error) {
    showFormMessage(els.loginMessage, authErrorMessage(error));
  } finally {
    setBusy(els.loginSubmit, false);
  }
}

async function handleRegisterSubmit(event) {
  event.preventDefault();
  hideFormMessage(els.registerMessage);

  const email = els.registerEmail.value.trim();
  const password = els.registerPassword.value;
  if (!email) {
    showFormMessage(els.registerMessage, 'اكتب الإيميل');
    els.registerEmail.focus();
    return;
  }
  if (!isValidEmail(email)) {
    showFormMessage(els.registerMessage, 'اكتب إيميل صحيح');
    els.registerEmail.focus();
    return;
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    showFormMessage(els.registerMessage, `الباسورد لازم يكون ${PASSWORD_MIN_LENGTH} حروف على الأقل`);
    els.registerPassword.focus();
    return;
  }

  setBusy(els.registerSubmit, true);
  try {
    const result = await backend.signUp(email, password);
    els.registerForm.reset();
    if (result && result.verificationSent === false) {
      showToast('الحساب اتعمل، بس إرسال إيميل التأكيد فشل. جرب تسجل خروج وتدخل تاني.', 'error');
    }
  } catch (error) {
    showFormMessage(els.registerMessage, authErrorMessage(error));
  } finally {
    setBusy(els.registerSubmit, false);
  }
}

async function handleForgotSubmit(event) {
  event.preventDefault();
  hideFormMessage(els.forgotMessage);

  const email = els.forgotEmail.value.trim();
  if (!email) {
    showFormMessage(els.forgotMessage, 'اكتب الإيميل');
    els.forgotEmail.focus();
    return;
  }
  if (!isValidEmail(email)) {
    showFormMessage(els.forgotMessage, 'اكتب إيميل صحيح');
    els.forgotEmail.focus();
    return;
  }

  // Same confirmation message whether the email exists or not (FR-AUTH-5).
  const neutralMessage = 'لو الإيميل ده مسجل عندنا، هيوصلك عليه لينك إعادة تعيين الباسورد.';
  setBusy(els.forgotSubmit, true);
  try {
    await backend.sendPasswordReset(email);
    showFormMessage(els.forgotMessage, neutralMessage, 'success');
  } catch (error) {
    const code = error && error.code;
    if (code === 'auth/user-not-found') {
      showFormMessage(els.forgotMessage, neutralMessage, 'success');
    } else {
      showFormMessage(els.forgotMessage, authErrorMessage(error));
    }
  } finally {
    setBusy(els.forgotSubmit, false);
  }
}

async function handleGoogleSignIn() {
  hideFormMessage(els.authGlobalMessage);
  setBusy(els.googleBtn, true);
  try {
    await backend.signInWithGooglePopup();
  } catch (error) {
    const code = error && error.code;
    if (GOOGLE_REDIRECT_FALLBACK_CODES.has(code)) {
      // Popup was closed or blocked: fall back to redirect (FR-AUTH-4).
      try {
        showFormMessage(els.authGlobalMessage, 'جاري التحويل لصفحة Google…', 'success');
        await backend.signInWithGoogleRedirect();
      } catch (redirectError) {
        showFormMessage(els.authGlobalMessage, authErrorMessage(redirectError));
      }
    } else {
      showFormMessage(els.authGlobalMessage, authErrorMessage(error));
    }
  } finally {
    setBusy(els.googleBtn, false);
  }
}

// ---------------------------------------------------------------------------
// Firestore channel subscription
// ---------------------------------------------------------------------------

function startChannelsSubscription() {
  if (channelsUnsub) return;
  if (state.channels.length === 0) state.channelsStatus = 'loading';
  renderChannelLists();
  renderAdminChannels();
  channelsUnsub = backend.subscribeChannels(
    (channels) => {
      state.channels = Array.isArray(channels) ? channels : [];
      state.channelsStatus = 'ready';
      renderChannelLists();
      renderAdminChannels();
    },
    () => {
      state.channelsStatus = 'error';
      renderChannelLists();
      renderAdminChannels();
    }
  );
}

function restartChannelsSubscription() {
  if (channelsUnsub) {
    try {
      channelsUnsub();
    } catch {
      // Ignore unsubscribe errors and simply resubscribe.
    }
    channelsUnsub = null;
  }
  state.channelsStatus = 'loading';
  startChannelsSubscription();
}

// ---------------------------------------------------------------------------
// live.json polling
// ---------------------------------------------------------------------------

async function loadLive() {
  if (!backend) return;
  const token = ++liveFetchToken;
  state.liveLoading = true;
  setBusy(els.refreshLiveBtn, true);

  try {
    // Query string + no-store bypass any intermediate cache; the SW ignores it.
    // Native wrappers load the page from their own bundle, so they read the
    // published live.json over HTTPS instead of the bundled copy.
    const isNative =
      typeof window.Capacitor === 'object' &&
      window.Capacitor !== null &&
      typeof window.Capacitor.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform();
    const liveUrl = isNative
      ? `https://yousefmagdy51.github.io/yousef-live-hub/live.json?t=${Date.now()}`
      : `live.json?t=${Date.now()}`;
    const response = await fetch(liveUrl, { cache: 'no-store' });
    if (!response.ok) throw new Error('live_http_error');
    const data = await response.json();
    if (token !== liveFetchToken) return;
    state.liveData = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    state.liveAvailable = true;
  } catch {
    if (token !== liveFetchToken) return;
    // FR-HOME-8: on failure show channels from the manual state only.
    state.liveData = null;
    state.liveAvailable = false;
  } finally {
    if (token === liveFetchToken) {
      state.liveLoading = false;
      setBusy(els.refreshLiveBtn, false);
      renderChannelLists();
      renderAdminChannels();
    }
  }
}

function teardownUserData() {
  stopChatSubscriptions();
  stopAdminSubscriptions();
  if (channelsUnsub) {
    try {
      channelsUnsub();
    } catch {
      // Ignore listener teardown errors.
    }
    channelsUnsub = null;
  }
  if (liveTimer !== null) {
    clearInterval(liveTimer);
    liveTimer = null;
  }
  liveFetchToken += 1;
  state.liveLoading = false;
  setBusy(els.refreshLiveBtn, false);
}

// ---------------------------------------------------------------------------
// Rendering: home
// ---------------------------------------------------------------------------

// Platform artwork for channel cards (static, trusted SVG markup only).
const PLATFORM_ICONS = Object.freeze({
  youtube:
    '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="#ffffff"/><path d="M10 9.2v5.6l5-2.8z" fill="#ff1f3d"/></svg>',
  twitch:
    '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path fill="#ffffff" d="M5 3h14v11l-3.4 3.4h-3.1L10.3 20H8v-2.6H5V3zm2 2v10.4h3V18l2.4-2.4H16l1-1V5H7zm5 2.4h1.8v5H12v-5zm4 0h1.8v5H16v-5z"/></svg>',
  kick:
    '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path fill="#06130a" d="M6 4h4.3v6.1L16.8 4H22l-7.8 7.8L22 20h-5.2l-6.5-6.4V20H6V4z"/></svg>',
  tiktok:
    '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path fill="#ffffff" d="M16.6 3c.45 2.1 1.8 3.5 3.9 3.9v3.2c-1.5.05-2.8-.4-3.9-1.25v6.1c0 3.9-2.65 6.35-6.2 6.35-3.35 0-5.8-2.2-5.8-5.3 0-3.2 2.6-5.5 6.1-5.25v3.25c-1.75-.35-3 .55-3 2.05 0 1.35 1.05 2.3 2.45 2.3 1.65 0 2.8-1.15 2.8-3.3V3h3.65z"/></svg>',
  facebook:
    '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path fill="#ffffff" d="M13.5 21v-7h2.5l.4-3h-2.9V9.1c0-.9.3-1.5 1.6-1.5H16.5V5c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.2V11H7.5v3h2.6v7h3.4z"/></svg>',
  instagram:
    '<svg viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" focusable="false" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17.2" cy="6.8" r="1" fill="#ffffff" stroke="none"/></svg>',
  discord:
    '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path fill="#ffffff" d="M19.3 5.4A16.8 16.8 0 0 0 15.1 4l-.5 1a14.4 14.4 0 0 0-5.2 0L8.9 4a16.7 16.7 0 0 0-4.2 1.4C2.9 8.8 2.3 12.2 2.6 15.5a16.4 16.4 0 0 0 5 2.5l.9-1.4c-.5-.2-1-.5-1.5-.8l.4-.3a11.7 11.7 0 0 0 9.2 0l.4.3c-.5.3-1 .6-1.5.8l.9 1.4a16.3 16.3 0 0 0 5-2.5c.4-3.8-.6-7.2-2.1-10.1ZM8.6 13.9c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.8 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>',
  whatsapp:
    '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path fill="#ffffff" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>',
  other:
    '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><circle cx="7" cy="12" r="2" fill="#ffffff"/><circle cx="12" cy="12" r="2" fill="#ffffff"/><circle cx="17" cy="12" r="2" fill="#ffffff"/></svg>',
});

function platformIconMarkup(platform) {
  return PLATFORM_ICONS[platform] || PLATFORM_ICONS.other;
}

// Presentation-only refinement: channels saved as "other" whose URL/name point
// to Discord or WhatsApp get that platform's artwork and accent color. The
// validation list and Firestore rules stay unchanged.
const EXTRA_VISUAL_LABELS = Object.freeze({ discord: 'Discord', whatsapp: 'WhatsApp' });

function visualPlatformFor(channel, platform) {
  if (platform !== 'other') return platform;
  const hint = `${channel.url || ''} ${channel.name || ''}`.toLowerCase();
  if (hint.includes('discord')) return 'discord';
  let host = '';
  try {
    host = new URL(channel.url || '').hostname.toLowerCase();
  } catch {
    host = '';
  }
  const isWhatsApp =
    /whats\s*app|واتس\s*اب|واتساب|وتساب/.test(hint) ||
    host === 'wa.me' ||
    host.endsWith('.wa.me') ||
    host === 'whatsapp.com' ||
    host.endsWith('.whatsapp.com');
  return isWhatsApp ? 'whatsapp' : platform;
}

function buildChannelCard(item) {
  const { channel, state: liveState } = item;
  const href = liveState.href;
  const platform = PLATFORMS.includes(channel.platform) ? channel.platform : 'other';
  const visualPlatform = visualPlatformFor(channel, platform);
  const platformLabel =
    EXTRA_VISUAL_LABELS[visualPlatform] || PLATFORM_LABELS[platform] || PLATFORM_LABELS.other;

  // Only https links are rendered as anchors (section 8.3).
  const card = document.createElement(href ? 'a' : 'div');
  card.className = 'channel-card';
  if (liveState.effectiveLive) card.classList.add('is-live');
  if (!href) card.classList.add('is-static');
  card.dataset.platform = visualPlatform;

  if (href) {
    card.href = href;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';
    // The accessible name comes from the visible card content (platform,
    // name, LIVE badge and call to action) so it always matches the label.
  }

  const top = document.createElement('div');
  top.className = 'card-top';

  const platformTag = document.createElement('span');
  platformTag.className = 'platform-tag';
  platformTag.textContent = platformLabel;
  top.appendChild(platformTag);

  if (liveState.effectiveLive) {
    const badge = document.createElement('span');
    badge.className = 'live-badge';
    badge.textContent = 'LIVE';
    top.appendChild(badge);
  }

  const watermark = document.createElement('span');
  watermark.className = 'card-watermark';
  watermark.setAttribute('aria-hidden', 'true');
  watermark.innerHTML = platformIconMarkup(visualPlatform);

  const icon = document.createElement('span');
  icon.className = 'platform-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = platformIconMarkup(visualPlatform);

  const body = document.createElement('span');
  body.className = 'card-body';

  const name = document.createElement('span');
  name.className = 'channel-name';
  name.textContent = channelDisplayName(channel);

  const cta = document.createElement('span');
  cta.className = 'card-cta';
  cta.textContent = liveState.effectiveLive ? 'افتح اللايف' : 'افتح القناة';
  const arrow = document.createElement('span');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '↗';
  cta.appendChild(arrow);
  body.append(name, cta);

  const chevron = document.createElement('span');
  chevron.className = 'card-chevron';
  chevron.setAttribute('aria-hidden', 'true');
  chevron.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" focusable="false" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M14.5 6.5 9 12l5.5 5.5"/></svg>';

  card.append(top, watermark, icon, body, chevron);

  // Channels with their own support link/wallets get a sibling "ادعم القناة"
  // button under the card (never nested inside the anchor).
  const channelSupport = getChannelSupportView(channel);
  if (!channelSupport.hasContent) return card;

  const wrapper = document.createElement('div');
  wrapper.className = 'channel-item';
  const supportBtn = document.createElement('button');
  supportBtn.type = 'button';
  supportBtn.className = 'channel-support-btn';
  supportBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M12 20.3 4.6 13a4.7 4.7 0 0 1 0-6.7 4.7 4.7 0 0 1 6.7 0l.7.7.7-.7a4.7 4.7 0 0 1 6.7 0 4.7 4.7 0 0 1 0 6.7L12 20.3Z"/></svg><span>ادعم القناة</span>';
  supportBtn.addEventListener('click', () => openSupportModal(channelSupport, 'channel'));
  wrapper.append(card, supportBtn);
  return wrapper;
}

// Normalize a channel URL for built-in vs Firestore de-duplication. Query
// strings, hashes, trailing slashes and letter case in the host are ignored.
function normalizeChannelUrl(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return '';
  try {
    const parsed = new URL(text);
    const path = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.hostname.toLowerCase()}${path}`.toLowerCase();
  } catch {
    return text.toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '');
  }
}

// Real channel/page names shown on channel cards and live notifications, just
// like the Facebook card already shows "Ci9.Joe". The shipped Firestore
// channels are still stored under their generic platform labels, so they are
// mapped by URL while that generic name is unchanged. Renaming a channel from
// the admin panel (any name other than the generic one) always wins.
const CANONICAL_CHANNEL_NAMES = Object.freeze({
  'www.youtube.com/@ci9.esports': { generic: 'يوتيوب', display: 'Ci9 • joe' },
  'www.tiktok.com/@ci9.joe': { generic: 'تيك توك', display: 'Ci9. joe' },
  'discord.gg/z9b7cxcec7': { generic: 'ديسكورد', display: 'MOGREM' },
});

function channelDisplayName(channel) {
  const stored = String((channel && channel.name) || '');
  const canonical = CANONICAL_CHANNEL_NAMES[normalizeChannelUrl(channel && channel.url)];
  if (canonical && stored.trim() === canonical.generic) return canonical.display;
  return stored;
}

// Built-in channels that are not overridden by a Firestore channel yet.
function getActiveDefaultChannels() {
  const stored = Array.isArray(state.channels) ? state.channels : [];
  if (!Array.isArray(DEFAULT_CHANNELS) || DEFAULT_CHANNELS.length === 0) return [];
  const storedIds = new Set(stored.map((channel) => channel && channel.id));
  const storedUrls = new Set(
    stored.map((channel) => normalizeChannelUrl(channel && channel.url)).filter(Boolean)
  );
  return DEFAULT_CHANNELS.filter((channel) => {
    if (!channel || typeof channel !== 'object') return false;
    if (storedIds.has(channel.id)) return false;
    const urlKey = normalizeChannelUrl(channel.url);
    return !urlKey || !storedUrls.has(urlKey);
  });
}

function getDisplayChannels() {
  const stored = Array.isArray(state.channels) ? state.channels : [];
  return [...stored, ...getActiveDefaultChannels()];
}

function getMergedChannels(now = Date.now()) {
  // When live.json is unavailable, only manual live state is used.
  return mergeChannels(getDisplayChannels(), state.liveAvailable ? state.liveData : null, now);
}

function renderChannelLists() {
  const now = Date.now();
  const merged = getMergedChannels(now);

  if (state.user) {
    const liveChannels = merged.filter((item) => item.state.effectiveLive);

    // Live section is visible only when at least one channel is live (FR-HOME-1).
    els.liveSection.hidden = liveChannels.length === 0;
    els.liveList.replaceChildren(...liveChannels.map(buildChannelCard));

    els.liveUnavailable.hidden = state.liveAvailable;

    const updatedMs = Date.parse(state.liveData && state.liveData.updatedAt);
    if (state.liveAvailable && Number.isFinite(updatedMs)) {
      const fresh = isLiveDataFresh(state.liveData, now);
      els.liveStatusLine.textContent = `آخر تحديث لحالة اللايف: ${formatRelativeTime(updatedMs, now)}${
        fresh ? '' : ' — البيانات قديمة، الحالة التلقائية متجاهلة'
      }`;
      els.liveStatusLine.hidden = false;
    } else {
      els.liveStatusLine.hidden = true;
      els.liveStatusLine.textContent = '';
    }

    els.channelsLoading.hidden = state.channelsStatus !== 'loading';
    els.channelsError.hidden = state.channelsStatus !== 'error';
    els.channelsEmpty.hidden = !(state.channelsStatus === 'ready' && merged.length === 0);

    if (state.channelsStatus === 'ready') {
      els.channelsList.replaceChildren(...merged.map(buildChannelCard));
      els.channelsList.hidden = merged.length === 0;
    } else {
      els.channelsList.replaceChildren();
      els.channelsList.hidden = true;
    }
  } else {
    // Guest: keep the signed-in home DOM empty until login.
    els.liveSection.hidden = true;
    els.liveList.replaceChildren();
    els.liveStatusLine.hidden = true;
    els.liveStatusLine.textContent = '';
    els.liveUnavailable.hidden = true;
    els.channelsLoading.hidden = true;
    els.channelsError.hidden = true;
    els.channelsEmpty.hidden = true;
    els.channelsList.replaceChildren();
    els.channelsList.hidden = true;
  }

  renderPublicLists(merged, now);
  if (state.user) maybeNotifyLive(merged);
}

// Public landing preview for guests (the channels collection is public read).
function renderPublicLists(merged, now) {
  const liveChannels = merged.filter((item) => item.state.effectiveLive);

  els.publicLiveSection.hidden = liveChannels.length === 0;
  els.publicLiveList.replaceChildren(...liveChannels.map(buildChannelCard));
  els.publicLiveUnavailable.hidden = state.liveAvailable;

  const updatedMs = Date.parse(state.liveData && state.liveData.updatedAt);
  if (state.liveAvailable && Number.isFinite(updatedMs)) {
    const fresh = isLiveDataFresh(state.liveData, now);
    els.publicLiveStatusLine.textContent = `آخر تحديث لحالة اللايف: ${formatRelativeTime(updatedMs, now)}${
      fresh ? '' : ' — البيانات قديمة، الحالة التلقائية متجاهلة'
    }`;
    els.publicLiveStatusLine.hidden = false;
  } else {
    els.publicLiveStatusLine.hidden = true;
    els.publicLiveStatusLine.textContent = '';
  }

  els.publicChannelsLoading.hidden = state.channelsStatus !== 'loading';
  els.publicChannelsError.hidden = state.channelsStatus !== 'error';
  els.publicChannelsEmpty.hidden = !(
    state.channelsStatus === 'ready' && merged.length === 0
  );

  if (state.channelsStatus === 'ready') {
    els.publicChannelsList.replaceChildren(...merged.map(buildChannelCard));
    els.publicChannelsList.hidden = merged.length === 0;
  } else {
    els.publicChannelsList.replaceChildren();
    els.publicChannelsList.hidden = true;
  }
}

// ---------------------------------------------------------------------------
// Tournament registration
// ---------------------------------------------------------------------------

function isTournamentOpen() {
  return Boolean(tournamentConfig && isSafeHttpsUrl(tournamentConfig.registrationEndpoint));
}

function syncTournamentLinks() {
  const invite = tournamentConfig && tournamentConfig.discordInviteUrl;
  if (!isSafeHttpsUrl(invite)) return;
  if (els.tournamentDiscordLink) els.tournamentDiscordLink.href = invite.trim();
  if (els.tournamentCardDiscordLink) els.tournamentCardDiscordLink.href = invite.trim();
}

function updateTournamentAvailability() {
  if (!els.tournamentForm) return;
  const open = isTournamentOpen();
  els.tournamentClosed.hidden = open;
  els.tournamentSubmit.disabled = !open || state.tournamentBusy;
}

function prepareTournamentScreen() {
  syncTournamentLinks();
  updateTournamentAvailability();
}

function clearTournamentFormErrors() {
  for (const errEl of els.tournamentForm.querySelectorAll('[data-error-for]')) {
    errEl.textContent = '';
    errEl.hidden = true;
  }
  for (const field of els.tournamentForm.querySelectorAll('[aria-invalid="true"]')) {
    field.removeAttribute('aria-invalid');
  }
}

function clearTournamentFieldError(fieldName) {
  const errEl = els.tournamentForm.querySelector(`[data-error-for="${CSS.escape(fieldName)}"]`);
  if (errEl) {
    errEl.textContent = '';
    errEl.hidden = true;
  }
  const field = els.tournamentForm.elements.namedItem(fieldName);
  if (field && typeof field.removeAttribute === 'function') {
    field.removeAttribute('aria-invalid');
  }
}

function showTournamentFormErrors(errors) {
  clearTournamentFormErrors();
  let firstInvalid = null;
  for (const [fieldName, message] of Object.entries(errors)) {
    const errEl = els.tournamentForm.querySelector(
      `[data-error-for="${CSS.escape(fieldName)}"]`
    );
    if (errEl) {
      errEl.textContent = message;
      errEl.hidden = false;
    }
    const field = els.tournamentForm.elements.namedItem(fieldName);
    if (field && typeof field.setAttribute === 'function') {
      field.setAttribute('aria-invalid', 'true');
      if (!firstInvalid) firstInvalid = field;
    }
  }
  if (firstInvalid) firstInvalid.focus();
}

function resetTournamentForm() {
  if (!els.tournamentForm) return;
  els.tournamentForm.reset();
  clearTournamentFormErrors();
  hideFormMessage(els.tournamentMessage);
  els.tournamentSuccess.hidden = true;
}

async function handleTournamentSubmit(event) {
  event.preventDefault();
  if (state.tournamentBusy) return;
  hideFormMessage(els.tournamentMessage);
  els.tournamentSuccess.hidden = true;
  if (!state.user) return;

  if (!isTournamentOpen()) {
    updateTournamentAvailability();
    return;
  }

  const result = validateRegistration({
    playerName: els.tournamentPlayerName.value,
    gameId: els.tournamentGameId.value,
    whatsapp: els.tournamentWhatsapp.value,
  });
  if (!result.valid) {
    showTournamentFormErrors(result.errors);
    return;
  }

  state.tournamentBusy = true;
  setBusy(els.tournamentSubmit, true);
  try {
    // Only the three form fields are sent; the account email stays private.
    // The Worker validates the Firebase ID token, rate-limits the request and
    // builds the Discord embed, so the webhook itself never reaches the browser.
    let token = '';
    try {
      token = typeof backend.getIdToken === 'function' ? await backend.getIdToken() : '';
    } catch {
      token = '';
    }
    if (!token) {
      const error = new Error('tournament_auth_required');
      error.code = 'tournament/auth-required';
      throw error;
    }
    const response = await fetch(tournamentConfig.registrationEndpoint.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(result.value),
    });
    if (!response.ok) {
      let errorCode = '';
      try {
        const data = await response.json();
        errorCode = data && typeof data.error === 'string' ? data.error : '';
      } catch {
        errorCode = '';
      }
      const error = new Error('tournament_send_failed');
      error.code =
        response.status === 429
          ? 'tournament/rate-limited'
          : response.status === 401
            ? 'tournament/auth-required'
            : response.status === 503 && errorCode === 'tournament_closed'
              ? 'tournament/closed'
              : 'tournament/send-failed';
      throw error;
    }
    els.tournamentForm.reset();
    clearTournamentFormErrors();
    els.tournamentSuccessText.textContent = `تم إرسال تسجيل "${result.value.playerName}" لإدارة البطولة في روم «بطولات» على ديسكورد.`;
    els.tournamentSuccess.hidden = false;
  } catch (error) {
    const code = error && error.code;
    const message =
      code === 'tournament/rate-limited'
        ? 'التسجيلات اتبعتت بسرعة، استنى شوية وجرب تاني.'
        : code === 'tournament/closed'
          ? 'التسجيل في البطولة مغلق حاليًا. جرّب تاني بعدين.'
          : code === 'tournament/auth-required'
            ? 'لازم تسجل الدخول تاني عشان نقدر نرسل التسجيل.'
            : 'مش قادر أبعت التسجيل لديسكورد دلوقتي. اتأكد من النت وجرب تاني.';
    showFormMessage(els.tournamentMessage, message, 'error');
  } finally {
    state.tournamentBusy = false;
    setBusy(els.tournamentSubmit, false);
    updateTournamentAvailability();
  }
}

// ---------------------------------------------------------------------------
// Rendering: admin
// ---------------------------------------------------------------------------

function buildAdminItem(item) {
  const { channel, state: liveState } = item;
  const platform = PLATFORMS.includes(channel.platform) ? channel.platform : 'other';
  const platformLabel = PLATFORM_LABELS[platform] || PLATFORM_LABELS.other;
  const name = channel.name || '';

  const li = document.createElement('li');
  li.className = 'admin-item';
  li.dataset.id = channel.id;

  const heading = document.createElement('h3');
  heading.className = 'admin-item-name';
  heading.textContent = name;

  const meta = document.createElement('p');
  meta.className = 'admin-item-meta';
  meta.textContent = `${platformLabel} • الترتيب: ${channel.order ?? '-'}`;

  const urlEl = isSafeHttpsUrl(channel.url) ? document.createElement('a') : document.createElement('span');
  urlEl.className = 'admin-item-url';
  urlEl.textContent = channel.url || '';
  if (urlEl.tagName === 'A') {
    urlEl.href = channel.url.trim();
    urlEl.target = '_blank';
    urlEl.rel = 'noopener noreferrer';
    urlEl.dir = 'ltr';
  }

  const statusRow = document.createElement('div');
  statusRow.className = 'status-row';

  const manualChip = document.createElement('span');
  manualChip.className = `status-chip ${liveState.manualLive ? 'is-on' : 'is-off'}`;
  manualChip.textContent = `يدوي: ${liveState.manualLive ? 'شغال' : 'مطفي'}`;

  const autoText = !state.liveAvailable ? 'غير متاح' : liveState.autoLive ? 'لايف' : 'أوفلاين';
  const autoChip = document.createElement('span');
  autoChip.className = `status-chip ${liveState.autoLive ? 'is-live' : 'is-off'}`;
  autoChip.textContent = `تلقائي: ${autoText}`;

  const effectiveChip = document.createElement('span');
  effectiveChip.className = `status-chip ${liveState.effectiveLive ? 'is-live' : 'is-off'}`;
  effectiveChip.textContent = `فعلي: ${liveState.effectiveLive ? 'لايف' : 'أوفلاين'}`;

  statusRow.append(manualChip, autoChip, effectiveChip);

  const actions = document.createElement('div');
  actions.className = 'admin-actions';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'btn btn-toggle';
  toggleBtn.dataset.action = 'toggle';
  toggleBtn.setAttribute('aria-pressed', String(liveState.manualLive));
  toggleBtn.setAttribute('aria-label', `${liveState.manualLive ? 'إيقاف' : 'تشغيل'} التشغيل اليدوي لقناة ${name}`);
  toggleBtn.textContent = liveState.manualLive ? 'إيقاف شغال يدوي' : 'تشغيل شغال يدوي';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn btn-secondary';
  editBtn.dataset.action = 'edit';
  editBtn.setAttribute('aria-label', `تعديل قناة ${name}`);
  editBtn.textContent = 'تعديل';

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn btn-danger';
  deleteBtn.dataset.action = 'delete';
  deleteBtn.setAttribute('aria-label', `حذف قناة ${name}`);
  deleteBtn.textContent = 'حذف';

  actions.append(toggleBtn, editBtn, deleteBtn);
  li.append(heading, meta, urlEl, statusRow, actions);
  return li;
}

function renderAdminChannels() {
  // The dashboard manages Firestore channels only; built-in channels are listed
  // in a separate read-only note (they are taken over once added here by URL).
  const merged = mergeChannels(
    state.channels,
    state.liveAvailable ? state.liveData : null,
    Date.now()
  );
  els.adminLoading.hidden = state.channelsStatus !== 'loading';
  els.adminChannelsError.hidden = state.channelsStatus !== 'error';
  els.adminEmpty.hidden = !(state.channelsStatus === 'ready' && merged.length === 0);

  if (els.adminDefaultsNote) {
    const activeDefaults = state.channelsStatus === 'ready' ? getActiveDefaultChannels() : [];
    els.adminDefaultsNote.hidden = activeDefaults.length === 0;
    if (els.adminDefaultsList) {
      els.adminDefaultsList.textContent = activeDefaults.map((channel) => channel.name).join('، ');
    }
  }

  if (state.channelsStatus === 'ready') {
    els.adminChannelsList.replaceChildren(...merged.map(buildAdminItem));
  } else {
    els.adminChannelsList.replaceChildren();
  }
}

function clearChannelFormErrors() {
  for (const errEl of els.channelForm.querySelectorAll('[data-error-for]')) {
    errEl.textContent = '';
    errEl.hidden = true;
  }
  for (const field of els.channelForm.querySelectorAll('[aria-invalid="true"]')) {
    field.removeAttribute('aria-invalid');
  }
}

function clearChannelFieldError(fieldName) {
  const errEl = els.channelForm.querySelector(`[data-error-for="${CSS.escape(fieldName)}"]`);
  if (errEl) {
    errEl.textContent = '';
    errEl.hidden = true;
  }
  const field = els.channelForm.elements.namedItem(fieldName);
  if (field && typeof field.removeAttribute === 'function') {
    field.removeAttribute('aria-invalid');
  }
  if (fieldName === 'supportWallets' && els.channelSupportWallets) {
    for (const input of els.channelSupportWallets.querySelectorAll('[aria-invalid="true"]')) {
      input.removeAttribute('aria-invalid');
    }
  }
}

function showChannelFormErrors(errors) {
  clearChannelFormErrors();
  let firstInvalid = null;
  for (const [fieldName, message] of Object.entries(errors)) {
    const errEl = els.channelForm.querySelector(
      `[data-error-for="${CSS.escape(fieldName)}"]`
    );
    if (errEl) {
      errEl.textContent = message;
      errEl.hidden = false;
    }
    if (fieldName === 'supportWallets' && els.channelSupportWallets) {
      const inputs = els.channelSupportWallets.querySelectorAll('input');
      for (const input of inputs) input.setAttribute('aria-invalid', 'true');
      if (!firstInvalid && inputs[0]) firstInvalid = inputs[0];
      continue;
    }
    const field = els.channelForm.elements.namedItem(fieldName);
    if (field && typeof field.setAttribute === 'function') {
      field.setAttribute('aria-invalid', 'true');
      if (!firstInvalid) firstInvalid = field;
    }
  }
  if (firstInvalid) firstInvalid.focus();
}

// Admin forms: optional support cash entries (dynamic rows). The channel form
// asks for the wallet name/type + number; the app support forms ask for the
// number owner's name + the cash number (the owner name is stored as `label`).
function walletElements(variant = 'channel') {
  if (variant === 'app') {
    return { container: els.appSupportWallets, addButton: els.appSupportAddWallet };
  }
  if (variant === 'app2') {
    return { container: els.appSupportWallets2, addButton: els.appSupportAddWallet2 };
  }
  return { container: els.channelSupportWallets, addButton: els.channelSupportAddWallet };
}

function updateWalletAddButton(variant = 'channel') {
  const { container, addButton } = walletElements(variant);
  if (!addButton || !container) return;
  addButton.disabled = container.children.length >= SUPPORT_LIMITS.walletsMax;
}

function createWalletRow(wallet = {}, variant = 'channel') {
  const isApp = variant === 'app' || variant === 'app2';
  const row = document.createElement('div');
  row.className = 'wallet-edit-row';

  const label = document.createElement('input');
  label.type = 'text';
  label.className = 'wallet-edit-label';
  label.maxLength = SUPPORT_LIMITS.labelMax;
  label.autocomplete = 'off';
  label.placeholder = isApp ? 'اسم صاحب الرقم' : 'اسم المحفظة (مثال: فودافون كاش)';
  label.setAttribute('aria-label', isApp ? 'اسم صاحب الرقم' : 'اسم المحفظة');
  label.value = wallet.label || '';

  const value = document.createElement('input');
  value.type = 'text';
  value.className = 'wallet-edit-value';
  value.maxLength = SUPPORT_LIMITS.valueMax;
  value.dir = 'ltr';
  value.autocomplete = 'off';
  value.placeholder = isApp ? 'رقم الكاش' : 'الرقم أو الحساب';
  value.setAttribute('aria-label', isApp ? 'رقم الكاش' : 'رقم المحفظة');
  value.value = wallet.value || '';

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn btn-ghost btn-sm wallet-edit-remove';
  remove.setAttribute('aria-label', isApp ? 'حذف الرقم' : 'حذف المحفظة');
  remove.title = isApp ? 'حذف الرقم' : 'حذف المحفظة';
  remove.textContent = '×';
  remove.addEventListener('click', () => {
    row.remove();
    updateWalletAddButton(variant);
    if (isApp) adminSupportDirty[variant === 'app2' ? 'secondary' : 'primary'] = true;
  });

  row.append(label, value, remove);
  return row;
}

function appendWalletRow(wallet = {}, variant = 'channel') {
  const { container } = walletElements(variant);
  if (!container) return null;
  if (container.children.length >= SUPPORT_LIMITS.walletsMax) return null;
  const row = createWalletRow(wallet, variant);
  container.append(row);
  updateWalletAddButton(variant);
  return row;
}

function resetWalletRows(variant = 'channel', wallets = []) {
  const { container } = walletElements(variant);
  if (!container) return;
  container.replaceChildren();
  const list = Array.isArray(wallets) ? wallets : [];
  for (const wallet of list) appendWalletRow(wallet, variant);
  if (container.children.length === 0) appendWalletRow({}, variant);
  updateWalletAddButton(variant);
}

function readWalletRows(variant = 'channel') {
  const { container } = walletElements(variant);
  if (!container) return [];
  return Array.from(container.children).map((row) => ({
    label: row.querySelector('.wallet-edit-label')?.value ?? '',
    value: row.querySelector('.wallet-edit-value')?.value ?? '',
  }));
}

function resetChannelWalletRows(wallets = []) {
  resetWalletRows('channel', wallets);
}

function readChannelWalletRows() {
  return readWalletRows('channel');
}

function normalizeAppSupportSlot(slot) {
  return slot === 'secondary' ? 'secondary' : 'primary';
}

function appSupportVariant(slot) {
  return normalizeAppSupportSlot(slot) === 'secondary' ? 'app2' : 'app';
}

function appSupportSlotUi(slot = 'primary') {
  const key = normalizeAppSupportSlot(slot);
  if (key === 'secondary') {
    return {
      slot: key,
      variant: 'app2',
      panel: els.adminSupportPanel2,
      form: els.adminSupportForm2,
      name: els.appSupportName2,
      url: els.appSupportUrl2,
      wallets: els.appSupportWallets2,
      addButton: els.appSupportAddWallet2,
      submit: els.adminSupportSubmit2,
      message: els.adminSupportMessage2,
    };
  }
  return {
    slot: key,
    variant: 'app',
    panel: els.adminSupportPanel,
    form: els.adminSupportForm,
    name: els.appSupportName,
    url: els.appSupportUrl,
    wallets: els.appSupportWallets,
    addButton: els.appSupportAddWallet,
    submit: els.adminSupportSubmit,
    message: els.adminSupportMessage,
  };
}

function resetAppSupportWalletRows(slot = 'primary', wallets = []) {
  resetWalletRows(appSupportVariant(slot), wallets);
}

function readAppSupportWalletRows(slot = 'primary') {
  return readWalletRows(appSupportVariant(slot));
}

// Admin "app support" forms (primary + secondary/extra slot): donation link +
// cash number/owner name entries.
function hideAdminSupportMessage(slot = 'primary') {
  const { message } = appSupportSlotUi(slot);
  if (message) hideFormMessage(message);
}

function clearAdminSupportErrors(slot = 'primary') {
  const { form } = appSupportSlotUi(slot);
  if (!form) return;
  for (const errEl of form.querySelectorAll('[data-error-for]')) {
    errEl.textContent = '';
    errEl.hidden = true;
  }
  for (const field of form.querySelectorAll('[aria-invalid="true"]')) {
    field.removeAttribute('aria-invalid');
  }
}

function clearAdminSupportFieldError(slot = 'primary', fieldName) {
  const { form, wallets } = appSupportSlotUi(slot);
  if (!form) return;
  const errEl = form.querySelector(`[data-error-for="${CSS.escape(fieldName)}"]`);
  if (errEl) {
    errEl.textContent = '';
    errEl.hidden = true;
  }
  if (fieldName === 'wallets') {
    if (wallets) {
      for (const input of wallets.querySelectorAll('[aria-invalid="true"]')) {
        input.removeAttribute('aria-invalid');
      }
    }
    return;
  }
  const field = form.elements.namedItem(fieldName);
  if (field && typeof field.removeAttribute === 'function') {
    field.removeAttribute('aria-invalid');
  }
}

function showAdminSupportErrors(slot = 'primary', errors = {}) {
  clearAdminSupportErrors(slot);
  const { form, wallets } = appSupportSlotUi(slot);
  if (!form) return;
  let firstInvalid = null;
  for (const [fieldName, message] of Object.entries(errors)) {
    const errEl = form.querySelector(`[data-error-for="${CSS.escape(fieldName)}"]`);
    if (errEl) {
      errEl.textContent = message;
      errEl.hidden = false;
    }
    if (fieldName === 'wallets') {
      if (wallets) {
        const inputs = wallets.querySelectorAll('input');
        for (const input of inputs) input.setAttribute('aria-invalid', 'true');
        if (!firstInvalid && inputs[0]) firstInvalid = inputs[0];
      }
      continue;
    }
    const field = form.elements.namedItem(fieldName);
    if (field && typeof field.setAttribute === 'function') {
      field.setAttribute('aria-invalid', 'true');
      if (!firstInvalid) firstInvalid = field;
    }
  }
  if (firstInvalid) firstInvalid.focus();
}

function resetAdminSupportForm(slot = 'primary') {
  const key = normalizeAppSupportSlot(slot);
  const { form, name, url } = appSupportSlotUi(key);
  if (!form) return;
  form.reset();
  clearAdminSupportErrors(key);
  hideAdminSupportMessage(key);
  const fallbackName = supportSlots[key].wallets[0] ? supportSlots[key].wallets[0].label : '';
  if (name) name.value = supportSlots[key].name || fallbackName || '';
  if (url) url.value = supportSlots[key].donationUrl || '';
  resetAppSupportWalletRows(key, supportSlots[key].wallets);
  adminSupportDirty[key] = false;
}

function resetAllAdminSupportForms() {
  for (const slot of APP_SUPPORT_SLOTS) resetAdminSupportForm(slot);
}

async function handleAdminSupportSubmit(slot, event) {
  event.preventDefault();
  const key = normalizeAppSupportSlot(slot);
  const ui = appSupportSlotUi(key);
  if (adminSupportBusy[key] || !state.user || !hasAdminPermission('channels')) return;
  const result = validateAppSupport({
    name: ui.name ? ui.name.value : '',
    donationUrl: ui.url ? ui.url.value : '',
    wallets: readAppSupportWalletRows(key),
  });
  if (!result.valid) {
    showAdminSupportErrors(key, result.errors);
    showToast('راجع الحقول المطلوبة', 'error');
    return;
  }

  adminSupportBusy[key] = true;
  setBusy(ui.submit, true);
  hideAdminSupportMessage(key);
  try {
    await backend.saveAppSupport(result.value, state.user.uid, key);
    adminSupportDirty[key] = false;
    appSupportDocs = { ...appSupportDocs, [key]: result.value };
    applyAppSupportData(appSupportDocs);
    resetAdminSupportForm(key);
    showFormMessage(ui.message, 'تم حفظ إعدادات الدعم', 'success');
    showToast('تم حفظ إعدادات الدعم', 'success');
  } catch (error) {
    showFormMessage(ui.message, firestoreErrorMessage(error), 'error');
  } finally {
    adminSupportBusy[key] = false;
    setBusy(ui.submit, false);
  }
}

function bindAdminSupportForm(slot) {
  const key = normalizeAppSupportSlot(slot);
  const ui = appSupportSlotUi(key);
  if (!ui.form) return;
  ui.form.addEventListener('submit', (event) => handleAdminSupportSubmit(key, event));
  ui.form.addEventListener('input', (event) => {
    adminSupportDirty[key] = true;
    hideAdminSupportMessage(key);
    const fieldName = event.target && event.target.name;
    if (fieldName) clearAdminSupportFieldError(key, fieldName);
    else if (event.target && ui.wallets && ui.wallets.contains(event.target)) {
      clearAdminSupportFieldError(key, 'wallets');
    }
  });
  ui.form.addEventListener('change', (event) => {
    adminSupportDirty[key] = true;
    const fieldName = event.target && event.target.name;
    if (fieldName) clearAdminSupportFieldError(key, fieldName);
  });
  if (ui.addButton) {
    ui.addButton.addEventListener('click', () => {
      adminSupportDirty[key] = true;
      const row = appendWalletRow({}, ui.variant);
      const firstInput = row && row.querySelector('.wallet-edit-label');
      if (firstInput) firstInput.focus();
    });
  }
}

function resetChannelForm() {
  state.editingId = null;
  els.channelForm.reset();
  resetChannelWalletRows();
  els.channelFormTitle.textContent = 'إضافة قناة جديدة';
  els.channelSubmit.textContent = 'إضافة القناة';
  els.channelCancelEdit.hidden = true;
  clearChannelFormErrors();
}

function startEditChannel(channel) {
  state.editingId = channel.id;
  const channelSupport = getChannelSupportView(channel);
  els.channelFormTitle.textContent = 'تعديل القناة';
  els.channelName.value = channel.name || '';
  els.channelPlatform.value = PLATFORMS.includes(channel.platform) ? channel.platform : '';
  els.channelUrl.value = channel.url || '';
  els.channelYoutubeId.value = channel.youtubeChannelId || '';
  els.channelTwitchLogin.value = channel.twitchLogin || '';
  els.channelKickSlug.value = channel.kickSlug || '';
  els.channelOrder.value = channel.order ?? '';
  if (els.channelSupportUrl) els.channelSupportUrl.value = channelSupport.donationUrl;
  resetChannelWalletRows(channelSupport.wallets);
  els.channelSubmit.textContent = 'حفظ التعديلات';
  els.channelCancelEdit.hidden = false;
  clearChannelFormErrors();

  if (typeof els.channelFormTitle.scrollIntoView === 'function') {
    els.channelFormTitle.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  els.channelName.focus({ preventScroll: true });
}

async function handleChannelSubmit(event) {
  event.preventDefault();
  if (state.formBusy) return;

  const rawOrder = els.channelOrder.value.trim();
  const raw = {
    name: els.channelName.value,
    platform: els.channelPlatform.value,
    url: els.channelUrl.value,
    youtubeChannelId: els.channelYoutubeId.value,
    twitchLogin: els.channelTwitchLogin.value,
    kickSlug: els.channelKickSlug.value,
    order: rawOrder === '' ? Number.NaN : Number(rawOrder),
  };

  const result = validateChannel(raw);
  const supportResult = validateChannelSupport({
    donationUrl: els.channelSupportUrl ? els.channelSupportUrl.value : '',
    wallets: readChannelWalletRows(),
  });
  if (!result.valid || !supportResult.valid) {
    showChannelFormErrors({ ...result.errors, ...supportResult.errors });
    showToast('راجع الحقول المطلوبة', 'error');
    return;
  }

  const fields = {
    name: result.value.name,
    platform: result.value.platform,
    url: result.value.url,
    order: result.value.order,
  };
  for (const key of OPTIONAL_CHANNEL_FIELDS) {
    if (result.value[key] !== undefined) fields[key] = result.value[key];
  }
  for (const key of ['supportDonationUrl', 'supportWallets']) {
    if (supportResult.value[key] !== undefined) fields[key] = supportResult.value[key];
  }
  const removeFields = [
    ...OPTIONAL_CHANNEL_FIELDS.filter((key) => result.value[key] === undefined),
    ...['supportDonationUrl', 'supportWallets'].filter(
      (key) => supportResult.value[key] === undefined
    ),
  ];

  const editingId = state.editingId;
  state.formBusy = true;
  setBusy(els.channelSubmit, true);
  try {
    if (editingId) {
      const exists = state.channels.some((channel) => channel.id === editingId);
      if (!exists) {
        showToast('القناة دي مش موجودة، جرب تحدّث الصفحة', 'error');
        resetChannelForm();
        return;
      }
      await backend.updateChannel(editingId, fields, removeFields);
      showToast('تم حفظ التعديلات', 'success');
    } else {
      const id = generateUuid();
      await backend.setChannel(id, fields);
      showToast('تمت إضافة القناة', 'success');
    }
    resetChannelForm();
  } catch (error) {
    showToast(firestoreErrorMessage(error), 'error');
  } finally {
    state.formBusy = false;
    setBusy(els.channelSubmit, false);
  }
}

async function handleAdminListClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const item = button.closest('li[data-id]');
  if (!item) return;

  const channel = state.channels.find((entry) => entry.id === item.dataset.id);
  if (!channel) return;
  const action = button.dataset.action;

  if (action === 'edit') {
    startEditChannel(channel);
    return;
  }

  if (action === 'toggle') {
    const nextValue = !(channel.manualLive === true);
    setBusy(button, true);
    try {
      await backend.setManualLive(channel.id, nextValue);
      showToast(nextValue ? 'تم تشغيل اللايف اليدوي' : 'تم إيقاف اللايف اليدوي', 'success');
    } catch (error) {
      showToast(firestoreErrorMessage(error), 'error');
    } finally {
      setBusy(button, false);
    }
    return;
  }

  if (action === 'delete') {
    const confirmed = window.confirm(`متأكد إنك عايز تحذف قناة "${channel.name}"؟`);
    if (!confirmed) return;
    setBusy(button, true);
    try {
      await backend.deleteChannel(channel.id);
      showToast('تم حذف القناة', 'success');
      if (state.editingId === channel.id) resetChannelForm();
    } catch (error) {
      showToast(firestoreErrorMessage(error), 'error');
      setBusy(button, false);
    }
  }
}

// ---------------------------------------------------------------------------
// Auth state lifecycle
// ---------------------------------------------------------------------------

async function onAuthUser(user) {
  const epoch = ++authEpoch;

  if (!user) {
    teardownUserData();
    currentUid = null;
    state.user = null;
    state.isAdmin = false;
    state.isOwner = false;
    state.adminPermissions = [];
    state.admins = [];
    state.adminBans = [];
    state.channels = [];
    state.channelsStatus = 'idle';
    state.liveData = null;
    state.liveAvailable = true;
    state.editingId = null;
    state.formBusy = false;
    state.tournamentBusy = false;
    setBusy(els.channelSubmit, false);

    resetChannelForm();
    resetTournamentForm();
    resetAdminGrantForm();
    resetAllAdminSupportForms();
    // Guests keep #tournament so they land on the registration page after
    // login; #admin is still stripped for signed-out visitors.
    if (location.hash === '#admin') clearRouteHash();
    els.loginForm.reset();
    els.registerForm.reset();
    els.forgotForm.reset();
    setAuthMode('login');
    updateHomeHeader();
    renderChannelLists();
    renderAdminChannels();
    // Guests can still open the public read-only chat via #chat; every other
    // hash (including #tournament) keeps showing the landing/login screen.
    await route(epoch);

    notifiedLiveIds = null;
    updateNotifyButton();

    // Guests still get the public landing preview (channels are public data).
    startChannelsSubscription();
    if (liveTimer === null) {
      loadLive();
      liveTimer = setInterval(() => {
        loadLive();
      }, LIVE_POLL_INTERVAL_MS);
    }

    if (pendingAuthError) {
      showFormMessage(els.authGlobalMessage, pendingAuthError);
      pendingAuthError = null;
    }
    return;
  }

  const isNewUser = currentUid !== user.uid;
  currentUid = user.uid;
  state.user = user;

  // Hydrate the in-app alias name before anything renders the user name:
  // Firestore (`users/{uid}`) is authoritative when reachable; the
  // per-device localStorage copy is only a fallback (e.g. before the
  // Firestore rules for `users` are published).
  if (typeof backend.getAliasName === 'function') {
    try {
      const serverAlias = normalizeAliasName(await backend.getAliasName(user.uid));
      if (epoch !== authEpoch) return;
      if (state.user && state.user.uid === user.uid) {
        state.user.aliasName = serverAlias;
        writeLocalAlias(user.uid, serverAlias);
      }
    } catch {
      if (epoch !== authEpoch) return;
      const localAlias = readLocalAlias(user.uid);
      if (localAlias && state.user && state.user.uid === user.uid) state.user.aliasName = localAlias;
    }
  } else {
    const localAlias = readLocalAlias(user.uid);
    if (localAlias) state.user.aliasName = localAlias;
  }
  if (els.aliasMessage) hideFormMessage(els.aliasMessage);

  // Hydrate the uploaded chat profile picture the same way (Firestore
  // `users/{uid}.profilePhotoURL` first, per-device localStorage fallback).
  // It only affects how this user's chat avatar renders; the Auth photoURL
  // used elsewhere is left exactly as it was.
  if (typeof backend.getProfilePhoto === 'function') {
    try {
      const serverPhoto = await backend.getProfilePhoto(user.uid);
      if (epoch !== authEpoch) return;
      if (state.user && state.user.uid === user.uid) {
        state.user.profilePhotoURL = isProfilePhotoDataUrl(serverPhoto) ? serverPhoto : '';
        writeLocalProfilePhoto(user.uid, state.user.profilePhotoURL);
      }
    } catch {
      if (epoch !== authEpoch) return;
      const localPhoto = readLocalProfilePhoto(user.uid);
      if (localPhoto && state.user && state.user.uid === user.uid) state.user.profilePhotoURL = localPhoto;
    }
  } else {
    const localPhoto = readLocalProfilePhoto(user.uid);
    if (localPhoto) state.user.profilePhotoURL = localPhoto;
  }
  if (els.chatProfileMessage) hideFormMessage(els.chatProfileMessage);

  if (isNewUser) {
    stopChatSubscriptions();
    stopAdminSubscriptions();
    if (channelsUnsub) {
      try {
        channelsUnsub();
      } catch {
        // Ignore listener teardown errors.
      }
      channelsUnsub = null;
    }
    if (liveTimer !== null) {
      clearInterval(liveTimer);
      liveTimer = null;
    }
    liveFetchToken += 1;
    state.liveLoading = false;
    state.channels = [];
    state.channelsStatus = 'loading';
    state.isAdmin = false;
    state.isOwner = false;
    state.adminPermissions = [];
    state.admins = [];
    state.adminBans = [];
    state.editingId = null;
    state.liveData = null;
    state.liveAvailable = true;
    notifiedLiveIds = null;
    state.tournamentBusy = false;
    resetChannelForm();
    resetTournamentForm();
    resetAdminGrantForm();
    resetAllAdminSupportForms();
    logEvent('login');
  }

  updateHomeHeader();
  updateNotifyButton();
  startChannelsSubscription();
  if (liveTimer === null) {
    loadLive();
    liveTimer = setInterval(() => {
      loadLive();
    }, LIVE_POLL_INTERVAL_MS);
  }

  // Admin status and granular permissions come only from the `admins`
  // collection (section 7.2). Legacy docs without `permissions` are owners.
  let adminInfo = { admin: false, owner: false, permissions: [] };
  try {
    if (typeof backend.getAdminInfo === 'function') {
      adminInfo = await backend.getAdminInfo(user.uid);
    } else {
      adminInfo = { admin: await backend.isAdmin(user.uid), owner: true, permissions: [...ADMIN_PERMISSIONS] };
    }
  } catch {
    adminInfo = { admin: false, owner: false, permissions: [] };
  }
  if (epoch !== authEpoch) return;
  state.isAdmin = Boolean(adminInfo && adminInfo.admin);
  state.isOwner = Boolean(state.isAdmin && adminInfo.owner);
  state.adminPermissions = state.isAdmin && Array.isArray(adminInfo.permissions)
    ? adminInfo.permissions.filter((p) => ADMIN_PERMISSIONS.includes(p))
    : [];
  updateHomeHeader();
  await route(epoch);
}

// ---------------------------------------------------------------------------
// Account actions, offline state and PWA
// ---------------------------------------------------------------------------

async function handleLogout() {
  if (!backend) return;
  try {
    await backend.signOut();
  } catch (error) {
    showToast(authErrorMessage(error), 'error');
  }
}

async function handleAliasSubmit(event) {
  event.preventDefault();
  if (!backend || !state.user || aliasBusy) return;

  const alias = normalizeAliasName(els.aliasNameInput ? els.aliasNameInput.value : '');
  const validationError = validateAliasName(alias);
  if (validationError) {
    if (els.aliasMessage) showFormMessage(els.aliasMessage, validationError);
    if (els.aliasNameInput) els.aliasNameInput.focus();
    return;
  }
  if (els.aliasMessage) hideFormMessage(els.aliasMessage);

  aliasBusy = true;
  setBusy(els.aliasSaveBtn, true);
  if (els.aliasClearBtn) els.aliasClearBtn.disabled = true;
  let savedOnServer = false;
  try {
    if (typeof backend.setAliasName === 'function') {
      await backend.setAliasName(state.user.uid, alias);
      savedOnServer = true;
    }
  } catch {
    // Rules not published yet / offline: keep the name on this device only
    // (localStorage fallback) and tell the user honestly instead of failing.
    savedOnServer = false;
  } finally {
    aliasBusy = false;
    setBusy(els.aliasSaveBtn, false);
    if (els.aliasClearBtn) els.aliasClearBtn.disabled = false;
  }

  if (!state.user) return;
  state.user.aliasName = alias;
  writeLocalAlias(state.user.uid, alias);
  if (els.aliasNameInput) els.aliasNameInput.value = alias;
  updateHomeHeader();

  if (savedOnServer) {
    if (els.aliasMessage) showFormMessage(els.aliasMessage, 'تم حفظ الاسم المستعار', 'success');
    showToast('تم حفظ الاسم المستعار', 'success');
  } else {
    if (els.aliasMessage) {
      showFormMessage(els.aliasMessage, 'اتحفظ الاسم على الجهاز ده بس دلوقتي، وهيتزامن مع باقي أجهزتك لما يتوصل بالحساب', 'success');
    }
    showToast('اتحفظ الاسم على الجهاز ده', 'success');
  }
}

async function handleAliasClear() {
  if (!backend || !state.user || aliasBusy) return;
  const uid = state.user.uid;

  aliasBusy = true;
  setBusy(els.aliasSaveBtn, true);
  if (els.aliasClearBtn) els.aliasClearBtn.disabled = true;
  if (els.aliasMessage) hideFormMessage(els.aliasMessage);
  try {
    if (typeof backend.setAliasName === 'function') {
      await backend.setAliasName(uid, '');
    }
  } catch {
    // Local fallback below still clears the name on this device.
  } finally {
    aliasBusy = false;
    setBusy(els.aliasSaveBtn, false);
    if (els.aliasClearBtn) els.aliasClearBtn.disabled = false;
  }

  if (!state.user || state.user.uid !== uid) return;
  state.user.aliasName = '';
  writeLocalAlias(uid, '');
  if (els.aliasNameInput) els.aliasNameInput.value = '';
  updateHomeHeader();
  if (els.aliasMessage) showFormMessage(els.aliasMessage, 'رجعنا لاسمك الأصلي', 'success');
  showToast('رجعنا لاسمك الأصلي', 'success');
  if (els.aliasNameInput) els.aliasNameInput.focus();
}

async function handleDeleteAccount() {
  if (!backend || !state.user) return;
  const confirmed = window.confirm(
    'متأكد إنك عايز تحذف حسابك نهائيًا؟ الخطوة دي مش ممكن التراجع عنها.'
  );
  if (!confirmed) return;
  setBusy(els.deleteAccountBtn, true);
  try {
    await backend.deleteAccount();
    showToast('تم حذف حسابك', 'success');
  } catch (error) {
    showToast(authErrorMessage(error), 'error');
  } finally {
    setBusy(els.deleteAccountBtn, false);
  }
}

function updateOnlineStatus() {
  els.offlineBanner.hidden = navigator.onLine !== false;
}

let swRefreshing = false;

function notifyUpdateAvailable() {
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    const n = new Notification('Yousef Live Hub', {
      body: 'في تحديث جديد للبرنامج. اضغط "تحديث الآن" لتشغيله.',
      icon: './icons/icon-192.png',
      tag: 'ylh-app-update',
      renotify: true,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Notification may fail on some mobile browsers; banner is the fallback.
  }
}

function showAppUpdateBanner(onAccept) {
  if (els.updateBannerText) {
    els.updateBannerText.textContent = 'في تحديث جديد للبرنامج جاهز.';
  }
  if (els.updateBannerLink) {
    els.updateBannerLink.textContent = 'تحديث الآن';
    els.updateBannerLink.href = '#';
    els.updateBannerLink.onclick = (e) => {
      e.preventDefault();
      onAccept();
    };
  }
  if (els.updateBanner) {
    els.updateBanner.hidden = false;
  }
  notifyUpdateAvailable();
}

function registerServiceWorker() {
  // Native Capacitor shells bundle the app locally; skip the web SW there.
  if (
    typeof window.Capacitor === 'object' &&
    window.Capacitor !== null &&
    typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform()
  ) {
    return;
  }
  if (!('serviceWorker' in navigator)) return;

  const promptUpdate = (reg) => {
    const waiting = reg && reg.waiting;
    if (!waiting) return;
    showAppUpdateBanner(() => {
      waiting.postMessage({ type: 'SKIP_WAITING' });
    });
  };

  const start = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });

      // If an update is already waiting (e.g. page reopened), prompt now.
      if (reg.waiting && navigator.serviceWorker.controller) {
        promptUpdate(reg);
      }
      // First install with no controller: activate waiting worker immediately.
      if (reg.waiting && !navigator.serviceWorker.controller) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }

      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller) {
            // New version ready; show in-app update notice instead of silently swapping.
            promptUpdate(reg);
          }
        });
      });

      // When the new SW takes control, reload once to load the fresh app shell.
      // Ignore the first-ever claim (no previous controller) to avoid a reload on first visit.
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) return;
        if (swRefreshing) return;
        swRefreshing = true;
        window.location.reload();
      });

      // Check for a new SW when the app is opened/focused (important for installed PWA).
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          reg.update().catch(() => {});
        }
      });
      window.addEventListener('focus', () => {
        reg.update().catch(() => {});
      });
      reg.update().catch(() => {});
    } catch {
      // Registration may fail on file:// or private mode; the app still works.
    }
  };

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

const APP_VERSION = '2.8.10';
const APP_RELEASE_URL = 'https://github.com/yousefmagdy51/yousef-live-hub/releases/latest';

function isNativeDesktop() {
  return typeof window.__TAURI_INTERNALS__ !== 'undefined';
}

function isNativeApp() {
  const cap = typeof window.Capacitor === 'object' && window.Capacitor !== null;
  const nativeCap = cap && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform();
  return nativeCap || isNativeDesktop();
}

function compareVersions(a, b) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

async function checkForAppUpdate() {
  try {
    const base = 'https://yousefmagdy51.github.io/yousef-live-hub/version.json';
    const res = await fetch(`${base}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const latest = typeof data.version === 'string' ? data.version.trim() : '';
    if (!latest || compareVersions(latest, APP_VERSION) <= 0) return;
    const url = typeof data.url === 'string' && data.url.startsWith('https://')
      ? data.url
      : APP_RELEASE_URL;
    if (els.updateBannerText) {
      els.updateBannerText.textContent = `في تحديث جديد (${latest}) متاح. عندك النسخة ${APP_VERSION}.`;
    }
    if (els.updateBannerLink) {
      // On web/PWA the same app updates by reloading the latest deployed version.
      // On native packaged apps, open the release page to download the update.
      if (isNativeApp()) {
        els.updateBannerLink.href = url;
        els.updateBannerLink.textContent = 'تنزيل التحديث';
        els.updateBannerLink.onclick = null;
      } else {
        els.updateBannerLink.href = '#';
        els.updateBannerLink.textContent = 'تحديث الآن';
        els.updateBannerLink.onclick = (e) => {
          e.preventDefault();
          window.location.reload();
        };
      }
    }
    if (els.updateBanner) {
      els.updateBanner.hidden = false;
    }
  } catch {
    // Update check is best-effort; the app keeps working.
  }
}

function showFatal(message) {
  els.loadingScreen.hidden = false;
  els.loadingScreen.replaceChildren();
  const text = document.createElement('p');
  text.className = 'notice notice-error';
  text.textContent = message;
  els.loadingScreen.appendChild(text);
}

// ---------------------------------------------------------------------------
// Event binding and boot
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

function stopChatSubscriptions() {
  if (typeof chatMessagesUnsub === 'function') { chatMessagesUnsub(); chatMessagesUnsub = null; }
  if (typeof chatSettingsUnsub === 'function') { chatSettingsUnsub(); chatSettingsUnsub = null; }
  if (typeof chatBanUnsub === 'function') { chatBanUnsub(); chatBanUnsub = null; }
  chatMessages = [];
  chatBanned = false;
  chatSendBusy = false;
  resetAiReview();
}

function startChatSubscriptions() {
  if (!backend) return;
  if (els.chatLoading) els.chatLoading.hidden = chatMessages.length > 0;
  if (els.chatError) { els.chatError.hidden = true; els.chatError.textContent = ''; }
  if (!chatMessagesUnsub) {
    chatMessagesUnsub = backend.subscribeChatMessages((items, error) => {
      if (error) {
        if (els.chatError) { els.chatError.hidden = false; els.chatError.textContent = 'مشكلة في تحميل الشات.'; }
        return;
      }
      if (els.chatError) { els.chatError.hidden = true; els.chatError.textContent = ''; }
      chatMessages = items;
      renderChatMessages();
    });
  }
  if (!chatSettingsUnsub) {
    chatSettingsUnsub = backend.subscribeChatSettings((settings) => {
      chatMode = settings && settings.mode === 'admins' ? 'admins' : 'all';
      renderChatState();
    });
  }
  if (state.user && !chatBanUnsub) {
    chatBanUnsub = backend.subscribeChatBan(state.user.uid, (banned) => {
      chatBanned = Boolean(banned);
      renderChatState();
    });
  }
  if (canUseAiReview() && aiHealth === 'unknown') {
    void checkAiHealth();
  }
}

function formatChatTime(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return date.toLocaleTimeString();
  }
}

function canCurrentUserWriteChat() {
  if (!state.user) return false;
  if (chatBanned) return false;
  if (state.isAdmin) return true;
  return chatMode === 'all';
}

// ---------------------------------------------------------------------------
// Chat profile picture (uploaded from the device, shown beside the name in
// chat messages instead of the initial-letter avatar)
// ---------------------------------------------------------------------------
// The picked image is validated (JPEG/PNG/WebP, max 2MB source), centre-
// cropped to a square and resized to a small JPEG data URL so it stays
// light in Firestore. It is saved on the user's own `users/{uid}` document
// (mirrored to a per-user localStorage fallback) and snapshotted into each
// new chat message's photoURL, so every member sees the same picture.
// Without an uploaded picture everything renders exactly as before: the
// account (Google) photo when present, otherwise the initial letter.

const PROFILE_PHOTO_MAX_SOURCE_BYTES = 2 * 1024 * 1024;
const PROFILE_PHOTO_MAX_DATA_LENGTH = 65536;
const PROFILE_PHOTO_TARGET_LENGTH = 32768;
const PROFILE_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PROFILE_PHOTO_STORAGE_PREFIX = 'ylh-profile-photo:';
let chatProfileBusy = false;

function isProfilePhotoDataUrl(value) {
  return (
    typeof value === 'string' &&
    value.length <= PROFILE_PHOTO_MAX_DATA_LENGTH &&
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  );
}

function readLocalProfilePhoto(uid) {
  if (!uid) return '';
  try {
    const value = window.localStorage.getItem(`${PROFILE_PHOTO_STORAGE_PREFIX}${uid}`) || '';
    return isProfilePhotoDataUrl(value) ? value : '';
  } catch {
    return '';
  }
}

function writeLocalProfilePhoto(uid, dataUrl) {
  if (!uid) return;
  try {
    if (dataUrl) window.localStorage.setItem(`${PROFILE_PHOTO_STORAGE_PREFIX}${uid}`, dataUrl);
    else window.localStorage.removeItem(`${PROFILE_PHOTO_STORAGE_PREFIX}${uid}`);
  } catch {
    // Ignore storage failures (private mode / quota).
  }
}

function syncChatProfileUI() {
  if (!els.chatProfileRow) return;
  const user = state.user;
  els.chatProfileRow.hidden = !user;
  if (!user) return;
  if (els.chatProfileAvatar) {
    fillAvatar(
      els.chatProfileAvatar,
      user.profilePhotoURL || user.photoURL || '',
      userDisplayName(user),
      user.uid,
    );
  }
  if (els.chatProfileUploadBtn && !chatProfileBusy) {
    els.chatProfileUploadBtn.textContent = user.profilePhotoURL ? 'تغيير الصورة الشخصية' : 'رفع صورة شخصية';
  }
}

function validateProfilePhotoFile(file) {
  if (!file) return 'اختر صورة الأول';
  if (!PROFILE_PHOTO_TYPES.includes(file.type)) return 'نوع الصورة مش مدعوم، اختر JPG أو PNG أو WebP';
  if (file.size > PROFILE_PHOTO_MAX_SOURCE_BYTES) return 'الصورة كبيرة أوي، الحد 2 ميجابايت';
  return '';
}

async function loadProfileImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close && bitmap.close() };
    } catch {
      try {
        const bitmap = await createImageBitmap(file);
        return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close && bitmap.close() };
      } catch {
        // Fall through to the <img> decoder below.
      }
    }
  }
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () =>
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        release: () => URL.revokeObjectURL(objectUrl),
      });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('مش قادرين نقرا الصورة دي، جرب صورة تانية'));
    };
    img.src = objectUrl;
  });
}

async function makeProfilePhotoDataUrl(file) {
  const validationError = validateProfilePhotoFile(file);
  if (validationError) throw new Error(validationError);

  const loaded = await loadProfileImageSource(file);
  try {
    const { source, width, height } = loaded;
    if (!width || !height) throw new Error('مش قادرين نقرا الصورة دي، جرب صورة تانية');

    // Centre-crop to a square, then downscale until the data URL is small
    // enough to live comfortably in Firestore message documents.
    const side = Math.min(width, height);
    const sx = Math.floor((width - side) / 2);
    const sy = Math.floor((height - side) / 2);
    const attempts = [
      [128, 0.75],
      [128, 0.6],
      [96, 0.65],
      [96, 0.5],
    ];
    let dataUrl = '';
    for (const [size, quality] of attempts) {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('مش قادرين نجهز الصورة دي، جرب تاني');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= PROFILE_PHOTO_TARGET_LENGTH) break;
    }
    if (!isProfilePhotoDataUrl(dataUrl)) {
      throw new Error('الصورة كبيرة أوي بعد التجهيز، جرب صورة تانية');
    }
    return dataUrl;
  } finally {
    loaded.release();
  }
}

async function handleChatProfileFileChange() {
  const input = els.chatProfileInput;
  const file = input && input.files && input.files.length ? input.files[0] : null;
  if (!input || !file || !state.user || chatProfileBusy) {
    if (input) input.value = '';
    return;
  }
  const uid = state.user.uid;
  if (els.chatProfileMessage) hideFormMessage(els.chatProfileMessage);

  chatProfileBusy = true;
  setBusy(els.chatProfileUploadBtn, true);
  if (els.chatProfileUploadBtn) els.chatProfileUploadBtn.textContent = 'جاري تجهيز الصورة…';
  try {
    const dataUrl = await makeProfilePhotoDataUrl(file);
    let savedOnServer = false;
    try {
      if (typeof backend.setProfilePhoto === 'function') {
        await backend.setProfilePhoto(uid, dataUrl);
        savedOnServer = true;
      }
    } catch {
      // Rules/offline: keep the picture on this device only (localStorage
      // fallback) and say so honestly instead of failing the upload.
      savedOnServer = false;
    }
    if (!state.user || state.user.uid !== uid) return;
    state.user.profilePhotoURL = dataUrl;
    writeLocalProfilePhoto(uid, dataUrl);
    syncChatProfileUI();
    renderChatMessages();
    const message = savedOnServer
      ? 'تم حفظ الصورة الشخصية'
      : 'اتحفظت الصورة على الجهاز ده بس دلوقتي، وهتتزامن مع حسابك لما يتوصل بالحساب';
    if (els.chatProfileMessage) showFormMessage(els.chatProfileMessage, message, 'success');
    showToast('تم حفظ الصورة الشخصية', 'success');
  } catch (error) {
    const message = error && error.message ? String(error.message) : 'مش قادرين نرفع الصورة دي، جرب تاني';
    if (els.chatProfileMessage) showFormMessage(els.chatProfileMessage, message);
    showToast(message, 'error');
  } finally {
    chatProfileBusy = false;
    setBusy(els.chatProfileUploadBtn, false);
    syncChatProfileUI();
    if (input) input.value = '';
  }
}

function renderChatState() {
  const signedIn = Boolean(state.user);
  const isAdmin = Boolean(state.isAdmin);
  if (els.chatModeToggle) {
    els.chatModeToggle.hidden = !hasAdminPermission('chatMode');
    els.chatModeToggle.textContent = chatMode === 'admins' ? 'وضع الشات: الأدمن فقط' : 'وضع الشات: الكل يكتب';
  }
  if (els.chatModeNote) {
    if (!signedIn) {
      els.chatModeNote.textContent = 'الشات متاح للقراءة للكل — سجّل دخول عشان تكتب.';
    } else if (chatBanned) {
      els.chatModeNote.textContent = 'أنت محظور من الشات.';
    } else if (chatMode === 'admins') {
      els.chatModeNote.textContent = isAdmin ? 'الوضع الحالي: الأدمن فقط يقدر يكتب.' : 'الوضع الحالي: الأدمن فقط يقدر يكتب (تقدر تقرأ بس).';
    } else {
      els.chatModeNote.textContent = 'أي حد مسجّل دخول يقدر يكتب.';
    }
  }
  if (els.chatGuestNotice) els.chatGuestNotice.hidden = signedIn;
  if (els.chatBannedNotice) els.chatBannedNotice.hidden = !signedIn || !chatBanned;

  const canWrite = canCurrentUserWriteChat();
  if (els.chatInput) {
    els.chatInput.disabled = !canWrite;
    els.chatInput.placeholder = !signedIn
      ? 'سجّل دخول عشان تكتب…'
      : chatBanned
        ? 'أنت محظور من الكتابة'
        : (!canWrite ? 'الكتابة مقفولة (الأدمن فقط)' : 'اكتب رسالة…');
  }
  if (els.chatSendBtn) els.chatSendBtn.disabled = !canWrite || chatSendBusy;
  if (els.chatForm) els.chatForm.classList.toggle('is-disabled', !canWrite);
  syncChatProfileUI();
  renderChatAi();
}

// ---------------------------------------------------------------------------
// Admin-only AI chat review (Cloudflare Worker + Gemini, optional)
// ---------------------------------------------------------------------------

function canUseAiReview() {
  return Boolean(
    state.user &&
    typeof AI_REVIEW_ENDPOINT === 'string' &&
    AI_REVIEW_ENDPOINT &&
    (hasAdminPermission('chatBan') || hasAdminPermission('chatDelete'))
  );
}

function resetAiReview() {
  aiHealthToken += 1;
  aiReview = null;
  aiReviewBusy = false;
  aiHealth = 'unknown';
  aiStatus = { text: '', type: '' };
  aiDoneDeleted = new Set();
  aiDoneBanned = new Set();
}

function setAiStatus(text, type = '') {
  aiStatus = { text: text || '', type };
}

function aiErrorMessage(code) {
  switch (code) {
    case 'unauthorized':
      return 'الجلسة انتهت؛ اعمل تحديث للصفحة وادخل تاني.';
    case 'forbidden':
      return 'مش مسموح لك تستخدم مراجعة الـ AI.';
    case 'rate_limited':
      return 'طلبات كتير على الـ AI؛ استنى دقيقة وجرب تاني.';
    case 'ai_not_configured':
      return 'مساعد الـ AI مش متفعّل لسه: لازم يتضاف مفتاح Gemini في إعدادات الـ Worker.';
    case 'ai_timeout':
      return 'الـ AI اتأخر في الرد؛ جرب تاني.';
    case 'ai_busy':
      return 'الـ AI مشغول دلوقتي؛ جرب تاني بعد شوية.';
    case 'ai_blocked':
    case 'ai_bad_response':
      return 'الـ AI مش قادر يراجع الرسايل دي؛ جرب بعد شوية أو راجعها يدوي.';
    case 'model_unavailable':
      return 'موديل الـ AI مش متاح؛ راجع إعداد GEMINI_MODEL في الـ Worker.';
    case 'empty_messages':
      return 'مفيش رسايل تراجعها لسه.';
    case 'too_many_messages':
    case 'messages_too_long':
    case 'too_large':
      return 'الرسايل كتير أو طويلة على الـ AI؛ جرب تاني بعد شوية.';
    default:
      return 'مساعد الـ AI مش متاح دلوقتي؛ جرب تاني بعد شوية.';
  }
}

async function checkAiHealth() {
  if (!canUseAiReview() || aiHealth === 'checking' || aiHealth === 'ready') return;
  const token = ++aiHealthToken;
  aiHealth = 'checking';
  setAiStatus('جاري التأكد من توفر مساعد الـ AI…');
  renderChatAi();
  let next = 'offline';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_HEALTH_TIMEOUT_MS);
  try {
    const response = await fetch(`${AI_REVIEW_ENDPOINT}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (response.ok) {
      const data = await response.json().catch(() => null);
      if (data && data.ok === true) {
        next = data.configured === true ? 'ready' : 'unconfigured';
      }
    }
  } catch {
    next = 'offline';
  } finally {
    clearTimeout(timer);
  }
  if (token !== aiHealthToken) return;
  aiHealth = next;
  if (next === 'unconfigured') {
    setAiStatus('مساعد الـ AI مش متفعّل لسه: لازم يتضاف مفتاح Gemini في إعدادات الـ Worker.', 'error');
  } else if (next === 'offline') {
    setAiStatus('مساعد الـ AI مش متاح دلوقتي؛ جرب تاني بعد شوية.', 'error');
  } else {
    setAiStatus('');
  }
  renderChatAi();
}

function renderChatAi() {
  const panel = els.chatAiPanel;
  if (!panel) return;
  const allowed = canUseAiReview();
  panel.hidden = !allowed;
  if (!allowed) return;

  if (els.chatAiReviewBtn) {
    els.chatAiReviewBtn.disabled = aiReviewBusy || aiHealth === 'checking';
    els.chatAiReviewBtn.textContent = aiReviewBusy ? 'جاري المراجعة…' : 'راجع الشات بالـ AI';
  }
  if (els.chatAiClearBtn) els.chatAiClearBtn.hidden = !aiReview || aiReviewBusy;
  if (els.chatAiStatus) {
    els.chatAiStatus.textContent = aiStatus.text || '';
    els.chatAiStatus.className = 'chat-ai-status' + (aiStatus.type ? ` is-${aiStatus.type}` : '');
  }

  const results = els.chatAiResults;
  if (!results) return;
  results.innerHTML = '';
  if (!aiReview) {
    results.hidden = true;
    return;
  }
  results.hidden = false;

  const summary = document.createElement('p');
  summary.className = 'chat-ai-summary';
  summary.textContent = aiReview.summary || `خلصت مراجعة آخر ${aiReview.reviewed} رسالة.`;
  results.appendChild(summary);

  if (!aiReview.flags.length) return;
  const list = document.createElement('ul');
  list.className = 'chat-ai-list';
  const sorted = aiReview.flags.slice().sort((a, b) => {
    return (AI_SEVERITY_RANK[b.severity] || 0) - (AI_SEVERITY_RANK[a.severity] || 0);
  });
  for (const flag of sorted) {
    const deleted = aiDoneDeleted.has(flag.id);
    const msg = deleted ? null : (chatMessages.find((item) => item.id === flag.id) || null);
    const banned = Boolean(msg && msg.uid && aiDoneBanned.has(msg.uid));
    const li = document.createElement('li');
    li.className = 'chat-ai-item' + (deleted || banned ? ' is-done' : '');
    li.dataset.id = flag.id;
    li.dataset.severity = flag.severity;

    const head = document.createElement('div');
    head.className = 'chat-ai-item-head';
    const name = document.createElement('span');
    name.className = 'chat-ai-author';
    name.textContent = msg
      ? (msg.displayName || 'عضو')
      : (deleted ? 'رسالة محذوفة' : 'رسالة مش موجودة');
    head.appendChild(name);

    const severity = document.createElement('span');
    severity.className = 'chat-ai-badge';
    severity.dataset.severity = flag.severity;
    severity.textContent = AI_SEVERITY_LABELS[flag.severity] || flag.severity;
    head.appendChild(severity);

    const category = document.createElement('span');
    category.className = 'chat-ai-badge';
    category.textContent = AI_CATEGORY_LABELS[flag.category] || AI_CATEGORY_LABELS.other;
    head.appendChild(category);
    li.appendChild(head);

    if (msg) {
      const text = document.createElement('p');
      text.className = 'chat-ai-text';
      const clean = String(msg.text || '');
      text.textContent = clean.length > 160 ? `${clean.slice(0, 157)}…` : clean;
      li.appendChild(text);
    }
    if (flag.reason) {
      const reason = document.createElement('p');
      reason.className = 'chat-ai-reason';
      reason.textContent = `سبب الاقتراح: ${flag.reason}`;
      li.appendChild(reason);
    }

    const actions = document.createElement('div');
    actions.className = 'chat-ai-item-actions';
    if (msg) {
      if (hasAdminPermission('chatBan') && msg.uid && msg.uid !== state.user.uid) {
        const banBtn = document.createElement('button');
        banBtn.type = 'button';
        banBtn.className = 'btn btn-danger-ghost btn-sm';
        banBtn.dataset.aiAction = 'ban';
        banBtn.dataset.id = flag.id;
        banBtn.textContent = banned ? 'تم الحظر' : 'حظر العضو';
        banBtn.disabled = banned;
        actions.appendChild(banBtn);
      }
      if (hasAdminPermission('chatDelete')) {
        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn btn-ghost btn-sm';
        deleteBtn.dataset.aiAction = 'delete';
        deleteBtn.dataset.id = flag.id;
        deleteBtn.textContent = 'حذف الرسالة';
        actions.appendChild(deleteBtn);
      }
    } else if (deleted) {
      const note = document.createElement('span');
      note.className = 'muted chat-ai-done-note';
      note.textContent = 'الرسالة دي اتحذفت.';
      actions.appendChild(note);
    }
    if (actions.childElementCount > 0) li.appendChild(actions);
    list.appendChild(li);
  }
  results.appendChild(list);
}

async function handleAiReview() {
  if (!canUseAiReview() || aiReviewBusy) return;
  if (!chatMessages.length) {
    setAiStatus('مفيش رسايل تراجعها لسه.', 'error');
    renderChatAi();
    return;
  }
  const selected = chatMessages.slice(-AI_REVIEW_MAX_MESSAGES);
  const payloadMessages = selected
    .filter((msg) => msg && msg.id && typeof msg.text === 'string' && msg.text.trim())
    .map((msg) => ({
      id: String(msg.id).slice(0, 128),
      author: String(msg.displayName || 'عضو').slice(0, 80),
      text: String(msg.text).slice(0, 500),
    }));
  if (!payloadMessages.length) {
    setAiStatus('مفيش رسايل تراجعها لسه.', 'error');
    renderChatAi();
    return;
  }

  aiReview = null;
  aiDoneDeleted = new Set();
  aiDoneBanned = new Set();
  aiReviewBusy = true;
  setAiStatus(`جاري مراجعة آخر ${payloadMessages.length} رسالة…`);
  renderChatAi();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_REVIEW_TIMEOUT_MS);
  try {
    let token = '';
    try {
      token = typeof backend.getIdToken === 'function' ? await backend.getIdToken() : '';
    } catch {
      token = '';
    }
    if (!token) {
      setAiStatus(aiErrorMessage('unauthorized'), 'error');
      return;
    }
    const response = await fetch(`${AI_REVIEW_ENDPOINT}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ messages: payloadMessages }),
      signal: controller.signal,
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) {
      const code = data && typeof data.error === 'string' ? data.error : 'ai_failed';
      setAiStatus(aiErrorMessage(code), 'error');
      return;
    }
    if (!data || data.ok !== true) {
      setAiStatus(aiErrorMessage('ai_bad_response'), 'error');
      return;
    }
    const validIds = new Set(payloadMessages.map((msg) => msg.id));
    const flags = (Array.isArray(data.flags) ? data.flags : [])
      .filter((flag) => flag && typeof flag.id === 'string' && validIds.has(flag.id))
      .map((flag) => ({
        id: flag.id,
        category: AI_CATEGORY_LABELS[flag.category] ? flag.category : 'other',
        severity: AI_SEVERITY_LABELS[flag.severity] ? flag.severity : 'medium',
        reason: typeof flag.reason === 'string' ? flag.reason.slice(0, 300) : '',
      }));
    // Drop duplicate ids that a malformed response might contain.
    const seen = new Set();
    const uniqueFlags = flags.filter((flag) => {
      if (seen.has(flag.id)) return false;
      seen.add(flag.id);
      return true;
    });
    aiReview = {
      summary: typeof data.summary === 'string' ? data.summary.slice(0, 500) : '',
      flags: uniqueFlags,
      reviewed: payloadMessages.length,
    };
    aiDoneDeleted = new Set();
    aiDoneBanned = new Set();
    aiHealth = 'ready';
    if (aiReview.flags.length) {
      setAiStatus(`المراجعة خلصت: ${aiReview.flags.length} رسالة محتاجة انتباه.`);
    } else {
      setAiStatus(`المراجعة خلصت: مفيش حاجة مشبوهة في آخر ${payloadMessages.length} رسالة.`, 'success');
    }
  } catch (error) {
    const isAbort = error && (error.name === 'AbortError' || error.name === 'TimeoutError');
    setAiStatus(aiErrorMessage(isAbort ? 'ai_timeout' : 'ai_failed'), 'error');
  } finally {
    clearTimeout(timer);
    aiReviewBusy = false;
    renderChatAi();
  }
}

function handleAiClear() {
  aiReview = null;
  aiDoneDeleted = new Set();
  aiDoneBanned = new Set();
  if (aiHealth === 'unconfigured') {
    setAiStatus('مساعد الـ AI مش متفعّل لسه: لازم يتضاف مفتاح Gemini في إعدادات الـ Worker.', 'error');
  } else if (aiHealth === 'offline') {
    setAiStatus('مساعد الـ AI مش متاح دلوقتي؛ جرب تاني بعد شوية.', 'error');
  } else if (aiHealth === 'checking') {
    setAiStatus('جاري التأكد من توفر مساعد الـ AI…');
  } else {
    setAiStatus('');
  }
  renderChatAi();
}

async function handleChatAiResultsClick(event) {
  const btn = event.target.closest('button[data-ai-action]');
  if (!btn || !canUseAiReview() || !state.user || !aiReview) return;
  const messageId = btn.getAttribute('data-id');
  const msg = chatMessages.find((item) => item.id === messageId);
  if (!msg) {
    renderChatAi();
    return;
  }
  const action = btn.getAttribute('data-ai-action');
  if (action === 'delete') {
    if (!hasAdminPermission('chatDelete')) return;
    const ok = window.confirm('متأكد إنك عايز تحذف الرسالة دي؟ مش هترجع تاني.');
    if (!ok) return;
    btn.disabled = true;
    try {
      await backend.deleteChatMessage(messageId);
      aiDoneDeleted.add(messageId);
      showToast('تم حذف الرسالة', 'success');
    } catch (error) {
      showToast(firestoreErrorMessage(error), 'error');
    }
    renderChatAi();
    return;
  }
  if (action === 'ban') {
    if (!hasAdminPermission('chatBan')) return;
    const uid = msg.uid;
    if (!uid || uid === state.user.uid) return;
    const name = msg.displayName || 'العضو ده';
    const ok = window.confirm(`متأكد إنك عايز تحظر "${name}" من الشات؟ مش هيقدر يكتب تاني.`);
    if (!ok) return;
    btn.disabled = true;
    try {
      await backend.banUser({ uid, displayName: name, adminUid: state.user.uid });
      aiDoneBanned.add(uid);
      showToast('تم حظر العضو من الشات', 'success');
    } catch (error) {
      showToast(firestoreErrorMessage(error), 'error');
    }
    renderChatAi();
  }
}

function renderChatMessages() {
  const list = els.chatMessages;
  if (!list) return;
  const wasNearBottom = (list.scrollHeight - list.scrollTop - list.clientHeight) < 80;
  list.innerHTML = '';
  if (!chatMessages.length) {
    if (els.chatEmpty) els.chatEmpty.hidden = false;
    if (els.chatLoading) els.chatLoading.hidden = true;
    renderChatState();
    return;
  }
  if (els.chatEmpty) els.chatEmpty.hidden = true;
  if (els.chatLoading) els.chatLoading.hidden = true;

  const frag = document.createDocumentFragment();
  const canBan = hasAdminPermission('chatBan');
  const canDelete = hasAdminPermission('chatDelete');
  chatMessages.forEach((msg) => {
    const mine = Boolean(state.user && msg.uid === state.user.uid);
    const wrap = document.createElement('div');
    wrap.className = 'chat-msg' + (mine ? ' is-me' : '');
    if (msg.id) wrap.dataset.id = msg.id;

    const displayName = msg.displayName || 'عضو';
    // An uploaded profile picture wins for the sender's own messages (so all
    // of them switch together); otherwise the message's stored photoURL is
    // used exactly as before, with the initial-letter fallback in fillAvatar.
    const ownPhoto = mine && state.user ? state.user.profilePhotoURL || state.user.photoURL || '' : '';
    const avatar = createUserAvatar(
      mine ? ownPhoto || msg.photoURL || '' : msg.photoURL || '',
      displayName,
      msg.uid || displayName,
      'chat-avatar',
    );
    wrap.appendChild(avatar);

    const content = document.createElement('div');
    content.className = 'chat-msg-body';

    const head = document.createElement('div');
    head.className = 'chat-msg-head';

    const name = document.createElement('span');
    name.className = 'chat-msg-name';
    name.textContent = displayName;
    head.appendChild(name);

    const time = document.createElement('span');
    time.className = 'chat-msg-time';
    time.textContent = formatChatTime(msg.createdAt);
    head.appendChild(time);

    const actions = document.createElement('div');
    actions.className = 'chat-msg-actions';
    if (canBan && !mine && msg.uid) {
      const banBtn = document.createElement('button');
      banBtn.type = 'button';
      banBtn.className = 'chat-ban-btn';
      banBtn.dataset.action = 'ban-user';
      banBtn.dataset.uid = msg.uid;
      banBtn.dataset.name = displayName;
      banBtn.textContent = 'حظر';
      actions.appendChild(banBtn);
    }
    if (canDelete && msg.id) {
      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'chat-delete-btn';
      deleteBtn.dataset.action = 'delete-message';
      deleteBtn.dataset.id = msg.id;
      deleteBtn.textContent = 'حذف';
      actions.appendChild(deleteBtn);
    }
    if (actions.childElementCount > 0) head.appendChild(actions);

    const body = document.createElement('p');
    body.className = 'chat-msg-text';
    body.textContent = msg.text || '';

    content.appendChild(head);
    content.appendChild(body);
    wrap.appendChild(content);
    frag.appendChild(wrap);
  });
  list.appendChild(frag);
  if (wasNearBottom) {
    list.scrollTop = list.scrollHeight;
  }
  renderChatState();
}

function renderChat() {
  if (els.chatLoading) { els.chatLoading.hidden = chatMessages.length > 0; }
  renderChatMessages();
  renderChatState();
}

async function handleChatSubmit(event) {
  event.preventDefault();
  if (!state.user) {
    showToast('سجّل دخول الأول', 'error');
    return;
  }
  if (chatBanned) {
    showToast('أنت محظور من الشات', 'error');
    return;
  }
  if (!canCurrentUserWriteChat()) {
    showToast('الكتابة مقفولة دلوقتي (الأدمن فقط)', 'error');
    return;
  }
  const text = (els.chatInput ? els.chatInput.value : '').trim();
  if (!text) return;
  if (text.length > 500) {
    showToast('الرسالة طويلة (الحد 500 حرف)', 'error');
    return;
  }
  chatSendBusy = true;
  renderChatState();
  if (els.chatFormMessage) { els.chatFormMessage.textContent = ''; els.chatFormMessage.className = 'form-message'; }
  try {
    await backend.sendChatMessage({
      text,
      uid: state.user.uid,
      // Keep values within the Firestore rules limits (80 chars for the name;
      // the resized profile-photo data URL fits the raised photoURL limit,
      // account photos stay within the old 500-char slice).
      displayName: String(userDisplayName(state.user)).slice(0, 80),
      photoURL: state.user.profilePhotoURL
        ? String(state.user.profilePhotoURL).slice(0, PROFILE_PHOTO_MAX_DATA_LENGTH)
        : String(state.user.photoURL || '').slice(0, 500),
    });
    if (els.chatInput) {
      els.chatInput.value = '';
      els.chatInput.focus();
    }
  } catch (error) {
    const msg = firestoreErrorMessage(error);
    if (els.chatFormMessage) {
      els.chatFormMessage.textContent = msg;
      els.chatFormMessage.className = 'form-message error';
    } else {
      showToast(msg, 'error');
    }
  } finally {
    chatSendBusy = false;
    renderChatState();
  }
}

async function handleChatModeToggle() {
  if (!hasAdminPermission('chatMode') || !state.user) return;
  const next = chatMode === 'admins' ? 'all' : 'admins';
  if (els.chatModeToggle) els.chatModeToggle.disabled = true;
  try {
    await backend.setChatMode(next, state.user.uid);
    showToast(next === 'admins' ? 'تم: الأدمن فقط يكتب' : 'تم: الكل يقدر يكتب', 'success');
  } catch (error) {
    showToast(firestoreErrorMessage(error), 'error');
  } finally {
    if (els.chatModeToggle) els.chatModeToggle.disabled = false;
  }
}

async function handleChatMessagesClick(event) {
  const banBtn = event.target.closest('[data-action="ban-user"]');
  if (banBtn) {
    if (!hasAdminPermission('chatBan') || !state.user) return;
    const uid = banBtn.getAttribute('data-uid');
    const name = banBtn.getAttribute('data-name') || 'العضو ده';
    if (!uid || uid === state.user.uid) return;
    const ok = window.confirm(`متأكد إنك عايز تحظر "${name}" من الشات؟ مش هيقدر يكتب تاني.`);
    if (!ok) return;
    banBtn.disabled = true;
    try {
      await backend.banUser({ uid, displayName: name, adminUid: state.user.uid });
      showToast('تم حظر العضو من الشات', 'success');
    } catch (error) {
      showToast(firestoreErrorMessage(error), 'error');
      banBtn.disabled = false;
    }
    return;
  }

  const deleteBtn = event.target.closest('[data-action="delete-message"]');
  if (deleteBtn) {
    if (!hasAdminPermission('chatDelete') || !state.user) return;
    const messageId = deleteBtn.getAttribute('data-id');
    if (!messageId) return;
    const ok = window.confirm('متأكد إنك عايز تحذف الرسالة دي؟ مش هترجع تاني.');
    if (!ok) return;
    deleteBtn.disabled = true;
    try {
      await backend.deleteChatMessage(messageId);
      showToast('تم حذف الرسالة', 'success');
    } catch (error) {
      showToast(firestoreErrorMessage(error), 'error');
      deleteBtn.disabled = false;
    }
  }
}

// ---------------------------------------------------------------------------
// Admin panel: permission-aware panels, banned list and admin grants
// ---------------------------------------------------------------------------

function stopAdminBansSubscription() {
  if (typeof adminBansUnsub === 'function') {
    adminBansUnsub();
    adminBansUnsub = null;
  }
  state.adminBans = [];
}

function stopAdminAdminsSubscription() {
  if (typeof adminAdminsUnsub === 'function') {
    adminAdminsUnsub();
    adminAdminsUnsub = null;
  }
  state.admins = [];
  if (state.editingAdminUid) resetAdminGrantForm();
}

function stopAdminSubscriptions() {
  stopAdminBansSubscription();
  stopAdminAdminsSubscription();
}

function renderAdminPanels() {
  const canStats = hasAdminPermission('stats');
  const canChannels = hasAdminPermission('channels');
  const canBans = hasAdminPermission('chatBan');
  const owner = Boolean(state.isOwner);
  if (els.adminStatsPanel) els.adminStatsPanel.hidden = !canStats;
  if (els.adminChannelFormPanel) els.adminChannelFormPanel.hidden = !canChannels;
  if (els.adminChannelsPanel) els.adminChannelsPanel.hidden = !canChannels;
  if (els.adminSupportPanel) els.adminSupportPanel.hidden = !canChannels;
  if (els.adminSupportPanel2) els.adminSupportPanel2.hidden = !canChannels;
  if (els.adminBansPanel) els.adminBansPanel.hidden = !canBans;
  if (els.adminAdminsPanel) els.adminAdminsPanel.hidden = !owner;
  if (els.adminNoneNotice) els.adminNoneNotice.hidden = canStats || canChannels || canBans || owner;
}

function renderAdminBans(error) {
  if (!els.adminBansList) return;
  if (els.adminBansError) els.adminBansError.hidden = !error;
  els.adminBansList.innerHTML = '';
  if (error) {
    if (els.adminBansEmpty) els.adminBansEmpty.hidden = true;
    return;
  }
  const bans = state.adminBans.slice().sort((a, b) => {
    const aTime = a.createdAt instanceof Date ? a.createdAt.getTime() : 0;
    const bTime = b.createdAt instanceof Date ? b.createdAt.getTime() : 0;
    return bTime - aTime;
  });
  if (els.adminBansEmpty) els.adminBansEmpty.hidden = bans.length > 0;
  for (const ban of bans) {
    const name = ban.displayName || 'عضو';
    const li = document.createElement('li');
    li.className = 'admin-item admin-ban-item';
    li.dataset.uid = ban.uid;

    const head = document.createElement('div');
    head.className = 'admin-item-head';
    head.appendChild(createUserAvatar('', name, ban.uid, 'user-avatar-sm'));
    const title = document.createElement('span');
    title.className = 'admin-item-name';
    title.textContent = name;
    head.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'admin-item-meta admin-uid';
    meta.dir = 'ltr';
    meta.textContent = ban.uid;
    if (ban.createdAt instanceof Date && !Number.isNaN(ban.createdAt.getTime())) {
      const when = document.createElement('span');
      when.dir = 'rtl';
      when.textContent = ` — اتحظر من ${formatRelativeTime(ban.createdAt.getTime(), Date.now())}`;
      meta.appendChild(when);
    }

    const actions = document.createElement('div');
    actions.className = 'admin-actions';
    const unbanBtn = document.createElement('button');
    unbanBtn.type = 'button';
    unbanBtn.className = 'btn btn-ghost btn-sm';
    unbanBtn.dataset.action = 'unban';
    unbanBtn.dataset.uid = ban.uid;
    unbanBtn.dataset.name = name;
    unbanBtn.textContent = 'فك الحظر';
    actions.appendChild(unbanBtn);

    li.append(head, meta, actions);
    els.adminBansList.appendChild(li);
  }
}

function startAdminBansSubscription() {
  if (!hasAdminPermission('chatBan') || !state.user) return;
  if (adminBansUnsub) return;
  if (!backend || typeof backend.subscribeChatBans !== 'function') return;
  if (els.adminBansError) els.adminBansError.hidden = true;
  adminBansUnsub = backend.subscribeChatBans((items, error) => {
    if (error) {
      state.adminBans = [];
      renderAdminBans(error);
      return;
    }
    state.adminBans = Array.isArray(items) ? items : [];
    renderAdminBans(null);
  });
}

async function handleAdminBansClick(event) {
  const btn = event.target.closest('button[data-action="unban"]');
  if (!btn || !hasAdminPermission('chatBan') || !state.user) return;
  const uid = btn.getAttribute('data-uid');
  const name = btn.getAttribute('data-name') || 'العضو ده';
  if (!uid) return;
  const ok = window.confirm(`متأكد إنك عايز تفك الحظر عن "${name}"؟`);
  if (!ok) return;
  setBusy(btn, true);
  try {
    await backend.unbanUser(uid);
    showToast('تم فك الحظر', 'success');
  } catch (error) {
    showToast(firestoreErrorMessage(error), 'error');
    setBusy(btn, false);
  }
}

function renderAdminList(error) {
  if (!els.adminList) return;
  if (els.adminListError) els.adminListError.hidden = !error;
  els.adminList.innerHTML = '';
  if (error) {
    if (els.adminListEmpty) els.adminListEmpty.hidden = true;
    return;
  }
  const selfUid = state.user ? state.user.uid : '';
  const adminLabel = (admin) => admin.displayName || admin.email || admin.id;
  const admins = state.admins.slice().sort((a, b) => {
    if (a.id === selfUid) return -1;
    if (b.id === selfUid) return 1;
    const aFull = a.permissions === null ? 0 : 1;
    const bFull = b.permissions === null ? 0 : 1;
    if (aFull !== bFull) return aFull - bFull;
    return adminLabel(a).localeCompare(adminLabel(b), 'ar');
  });
  const hasOthers = admins.some((admin) => admin.id !== selfUid);
  if (els.adminListEmpty) els.adminListEmpty.hidden = hasOthers;

  for (const admin of admins) {
    const isSelf = admin.id === selfUid;
    const isFull = admin.permissions === null;
    const li = document.createElement('li');
    li.className = 'admin-item admin-grant-item';
    li.dataset.uid = admin.id;

    const head = document.createElement('div');
    head.className = 'admin-item-head';
    head.appendChild(createUserAvatar('', adminLabel(admin), admin.id, 'user-avatar-sm'));
    const name = document.createElement('span');
    name.className = 'admin-item-name';
    name.textContent = adminLabel(admin);
    name.dir = 'auto';
    head.appendChild(name);
    if (isSelf) {
      const selfBadge = document.createElement('span');
      selfBadge.className = 'admin-badge is-self';
      selfBadge.textContent = 'أنت';
      head.appendChild(selfBadge);
    }
    if (!ADMIN_UID_PATTERN.test(admin.id)) {
      const warnBadge = document.createElement('span');
      warnBadge.className = 'admin-badge is-warn';
      warnBadge.textContent = 'UID شكله غلط';
      warnBadge.title = 'الـ UID ده فيه رموز مش متوقعة (زي @ أو نقطة). غالبًا اتكتب إيميل بدل الـ User UID.';
      head.appendChild(warnBadge);
    }
    if (isFull) {
      const ownerBadge = document.createElement('span');
      ownerBadge.className = 'admin-badge is-owner';
      ownerBadge.textContent = 'صلاحيات كاملة';
      head.appendChild(ownerBadge);
    }

    const meta = document.createElement('div');
    meta.className = 'admin-item-meta';
    const uidText = document.createElement('span');
    uidText.className = 'admin-uid';
    uidText.dir = 'ltr';
    uidText.textContent = admin.id;
    meta.appendChild(uidText);
    if (admin.email) {
      const emailText = document.createElement('span');
      emailText.className = 'admin-email';
      emailText.dir = 'ltr';
      emailText.textContent = ` — ${admin.email}`;
      meta.appendChild(emailText);
    }

    const perms = document.createElement('div');
    perms.className = 'admin-perm-list';
    if (isFull) {
      const fullNote = document.createElement('span');
      fullNote.className = 'admin-item-meta';
      fullNote.textContent = 'أدمن رئيسي: بيتحكم في كل حاجة وكمان إدارة الأدمنز.';
      perms.appendChild(fullNote);
    } else if (!admin.permissions.length) {
      const none = document.createElement('span');
      none.className = 'admin-item-meta';
      none.textContent = 'بدون صلاحيات';
      perms.appendChild(none);
    } else {
      for (const perm of admin.permissions) {
        const badge = document.createElement('span');
        badge.className = 'admin-badge is-perm';
        badge.dataset.perm = perm;
        badge.textContent = ADMIN_PERMISSION_LABELS[perm] || perm;
        perms.appendChild(badge);
      }
    }

    const actions = document.createElement('div');
    actions.className = 'admin-actions';
    if (!isSelf) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost btn-sm';
      editBtn.dataset.action = 'edit-admin';
      editBtn.textContent = 'تعديل الصلاحيات';
      actions.appendChild(editBtn);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn btn-danger-ghost btn-sm';
      removeBtn.dataset.action = 'remove-admin';
      removeBtn.textContent = 'إزالة الأدمن';
      actions.appendChild(removeBtn);
    }

    li.append(head, meta, perms);
    if (actions.childElementCount > 0) li.appendChild(actions);
    els.adminList.appendChild(li);
  }
}

function startAdminAdminsSubscription() {
  if (!state.isOwner || !state.user) return;
  if (adminAdminsUnsub) return;
  if (!backend || typeof backend.subscribeAdmins !== 'function') return;
  if (els.adminListError) els.adminListError.hidden = true;
  adminAdminsUnsub = backend.subscribeAdmins((items, error) => {
    if (error) {
      state.admins = [];
      renderAdminList(error);
      return;
    }
    state.admins = Array.isArray(items) ? items : [];
    renderAdminList(null);
  });
}

function hideAdminGrantMessage() {
  if (!els.adminGrantMessage) return;
  els.adminGrantMessage.hidden = true;
  els.adminGrantMessage.textContent = '';
  els.adminGrantMessage.classList.remove('is-success');
}

function resetAdminGrantForm() {
  state.editingAdminUid = null;
  if (els.adminGrantForm) els.adminGrantForm.reset();
  if (els.adminGrantUid) els.adminGrantUid.disabled = false;
  if (els.adminGrantTitle) els.adminGrantTitle.textContent = 'إضافة أدمن جديد';
  if (els.adminGrantSubmit) {
    els.adminGrantSubmit.textContent = 'إضافة أدمن';
    setBusy(els.adminGrantSubmit, false);
  }
  if (els.adminGrantCancel) els.adminGrantCancel.hidden = true;
  hideAdminGrantMessage();
}

function populateGrantForm(admin) {
  state.editingAdminUid = admin.id;
  if (els.adminGrantUid) {
    els.adminGrantUid.value = admin.id;
    els.adminGrantUid.disabled = true;
  }
  if (els.adminGrantEmail) els.adminGrantEmail.value = admin.email || '';
  if (els.adminGrantName) els.adminGrantName.value = admin.displayName || '';
  const selected = admin.permissions === null ? [...ADMIN_PERMISSIONS] : admin.permissions;
  for (const checkbox of document.querySelectorAll('input[name="admin-perm"]')) {
    checkbox.checked = selected.includes(checkbox.value);
  }
  if (els.adminGrantTitle) els.adminGrantTitle.textContent = 'تعديل صلاحيات الأدمن';
  if (els.adminGrantSubmit) els.adminGrantSubmit.textContent = 'حفظ الصلاحيات';
  if (els.adminGrantCancel) els.adminGrantCancel.hidden = false;
  hideAdminGrantMessage();
  if (els.adminGrantForm && typeof els.adminGrantForm.scrollIntoView === 'function') {
    els.adminGrantForm.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }
}

async function handleAdminGrantSubmit(event) {
  event.preventDefault();
  if (!state.isOwner || !state.user) return;
  hideAdminGrantMessage();
  const uid = (els.adminGrantUid ? els.adminGrantUid.value : '').trim();
  const email = (els.adminGrantEmail ? els.adminGrantEmail.value : '').trim().toLowerCase();
  const displayName = (els.adminGrantName ? els.adminGrantName.value : '').trim().slice(0, 80);
  const permissions = ADMIN_PERMISSIONS.filter((perm) => {
    const box = document.querySelector(`input[name="admin-perm"][value="${perm}"]`);
    return Boolean(box && box.checked);
  });
  const isEdit = Boolean(state.editingAdminUid);
  const showGrantError = (message) => showFormMessage(els.adminGrantMessage, message, 'error');

  if (!uid) return showGrantError('اكتب UID المستخدم');
  if (!ADMIN_UID_PATTERN.test(uid)) {
    return showGrantError('UID مش صحيح؛ لازم يكون حروف وأرقام بس من غير @ أو نقط أو مسافات — انسخ الـ User UID من Firebase Console (Authentication ← Users) مش الإيميل.');
  }
  if (uid === state.user.uid) return showGrantError('ده حسابك؛ صلاحياتك كأدمن رئيسي ثابتة.');
  if (email && !isValidEmail(email)) return showGrantError('الإيميل مش مكتوب صح');
  if (!permissions.length) return showGrantError('اختار صلاحية واحدة على الأقل');
  if (!isEdit && state.admins.some((admin) => admin.id === uid)) {
    return showGrantError('الأدمن ده مضاف بالفعل؛ عدّل صلاحياته من القائمة.');
  }

  setBusy(els.adminGrantSubmit, true);
  try {
    await backend.saveAdmin(uid, {
      email,
      displayName,
      permissions,
      addedBy: state.user.uid,
      isEdit,
    });
    showToast(isEdit ? 'تم حفظ صلاحيات الأدمن' : 'تمت إضافة الأدمن', 'success');
    resetAdminGrantForm();
  } catch (error) {
    showFormMessage(els.adminGrantMessage, firestoreErrorMessage(error), 'error');
    setBusy(els.adminGrantSubmit, false);
  }
}

async function handleAdminGrantsListClick(event) {
  const btn = event.target.closest('button[data-action]');
  if (!btn || !state.isOwner || !state.user) return;
  const item = btn.closest('li[data-uid]');
  if (!item) return;
  const admin = state.admins.find((entry) => entry.id === item.dataset.uid);
  if (!admin) return;
  const action = btn.dataset.action;

  if (action === 'edit-admin') {
    populateGrantForm(admin);
    return;
  }

  if (action === 'remove-admin') {
    if (admin.id === state.user.uid) return;
    const label = admin.displayName || admin.email || admin.id;
    const ok = window.confirm(`متأكد إنك عايز تشيل صلاحيات الأدمن عن "${label}"؟`);
    if (!ok) return;
    setBusy(btn, true);
    try {
      await backend.deleteAdmin(admin.id);
      showToast('تمت إزالة الأدمن', 'success');
      if (state.editingAdminUid === admin.id) resetAdminGrantForm();
    } catch (error) {
      showToast(firestoreErrorMessage(error), 'error');
      setBusy(btn, false);
    }
  }
}

// ---------------------------------------------------------------------------
// Share sheet: send the app link on any platform
// ---------------------------------------------------------------------------

function initShareLinks() {
  const url = APP_SHARE_URL;
  const text = APP_SHARE_TEXT;
  if (els.shareLinkText) els.shareLinkText.textContent = url;
  if (els.shareWhatsapp) {
    els.shareWhatsapp.href = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
  }
  if (els.shareTelegram) {
    els.shareTelegram.href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  }
  if (els.shareFacebook) {
    els.shareFacebook.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  }
  if (els.shareX) {
    els.shareX.href = `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  }
}

function openShareModal() {
  if (!els.shareModal) return;
  initShareLinks();
  if (els.shareNativeBtn) els.shareNativeBtn.hidden = typeof navigator.share !== 'function';
  if (els.shareMessage) {
    els.shareMessage.hidden = true;
    els.shareMessage.textContent = '';
    els.shareMessage.classList.remove('is-success');
  }
  shareLastFocus = document.activeElement;
  els.shareModal.hidden = false;
  document.body.classList.add('has-share-modal');
  if (els.shareCloseBtn) els.shareCloseBtn.focus({ preventScroll: true });
}

function closeShareModal() {
  if (!els.shareModal || els.shareModal.hidden) return;
  els.shareModal.hidden = true;
  document.body.classList.remove('has-share-modal');
  if (shareLastFocus && typeof shareLastFocus.focus === 'function') {
    shareLastFocus.focus({ preventScroll: true });
  }
  shareLastFocus = null;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const copied = document.execCommand('copy');
  area.remove();
  if (!copied) throw new Error('copy_failed');
}

async function copyAppLink() {
  const url = APP_SHARE_URL;
  try {
    await copyTextToClipboard(url);
    if (els.shareMessage) showFormMessage(els.shareMessage, 'تم نسخ اللينك', 'success');
    showToast('تم نسخ اللينك', 'success');
  } catch {
    if (els.shareMessage) showFormMessage(els.shareMessage, 'مش قادر أنسخ اللينك، انسخه يدويًا', 'error');
  }
}

// ---------------------------------------------------------------------------
// PWA install helper: Chrome/Edge native prompt + iPhone Safari & in-app tips
// ---------------------------------------------------------------------------

const IN_APP_BROWSER_PATTERN = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Telegram|WhatsApp|musical_ly|BytedanceWebview|TikTok|Snapchat|Line\/|Viber|MicroMessenger|GSA\/|Twitter|; wv\)/i;
const IOS_OTHER_BROWSER_PATTERN = /CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser|DuckDuckGo|GSA\//i;
const INSTALL_DESCRIPTIONS = Object.freeze({
  prompt: 'اضغط الزر تحت وهيفتح لك التثبيت على طول.',
  menu: 'التثبيت بيتم من قائمة المتصفح في خطوتين:',
  ios: 'على الآيفون التثبيت بيتم من Safari بالخطوات دي:',
  'ios-browser': 'على الآيفون التثبيت بيتم من Safari بس، اتبع الخطوات:',
  inapp: 'افتح اللينك في Safari أو Chrome الأول عشان تقدر تثبّت التطبيق:',
});

function detectInstallPlatform() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const platform = (typeof navigator !== 'undefined' && navigator.platform) || '';
  const touchPoints = (typeof navigator !== 'undefined' && navigator.maxTouchPoints) || 0;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && touchPoints > 1);
  return {
    isIOS,
    isInApp: IN_APP_BROWSER_PATTERN.test(ua),
    isIOSOtherBrowser: isIOS && IOS_OTHER_BROWSER_PATTERN.test(ua),
  };
}

function currentInstallCase() {
  if (deferredInstallPrompt) return 'prompt';
  const platform = detectInstallPlatform();
  if (platform.isInApp) return 'inapp';
  if (platform.isIOS) return platform.isIOSOtherBrowser ? 'ios-browser' : 'ios';
  return 'menu';
}

function setInstallCase(caseName) {
  if (!els.installModal) return;
  for (const node of els.installModal.querySelectorAll('[data-install-case]')) {
    node.hidden = node.dataset.installCase !== caseName;
  }
  if (els.installPromptBtn) els.installPromptBtn.hidden = caseName !== 'prompt';
  if (els.installDesc) {
    els.installDesc.textContent = INSTALL_DESCRIPTIONS[caseName] || INSTALL_DESCRIPTIONS.menu;
  }
}

function isInstallAvailable() {
  return !installCompleted && !isStandaloneDisplay() && !isNativeApp();
}

function updateInstallUi() {
  const available = isInstallAvailable();
  if (els.landingInstallBtn) els.landingInstallBtn.hidden = !available;
  if (els.installOpenBtn) els.installOpenBtn.hidden = !available;
  if (!available && els.installModal && !els.installModal.hidden) closeInstallModal();
}

function openInstallModal() {
  if (!els.installModal || !isInstallAvailable()) return;
  const alreadyOpen = !els.installModal.hidden;
  if (!alreadyOpen) {
    if (els.installMessage) hideFormMessage(els.installMessage);
    installLastFocus = document.activeElement;
    els.installModal.hidden = false;
    document.body.classList.add('has-install-modal');
  }
  const caseName = currentInstallCase();
  setInstallCase(caseName);
  const focusTarget =
    caseName === 'prompt' && els.installPromptBtn
      ? els.installPromptBtn
      : els.installCloseBtn || els.installModal;
  if (focusTarget && typeof focusTarget.focus === 'function') {
    focusTarget.focus({ preventScroll: true });
  }
}

function closeInstallModal() {
  if (!els.installModal || els.installModal.hidden) return;
  els.installModal.hidden = true;
  document.body.classList.remove('has-install-modal');
  if (
    installLastFocus &&
    document.contains(installLastFocus) &&
    !installLastFocus.hidden &&
    typeof installLastFocus.focus === 'function'
  ) {
    installLastFocus.focus({ preventScroll: true });
  }
  installLastFocus = null;
}

async function triggerInstallPrompt() {
  const promptEvent = deferredInstallPrompt;
  if (!promptEvent) return false;
  deferredInstallPrompt = null;
  let accepted = false;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    accepted = Boolean(choice && choice.outcome === 'accepted');
  } catch {
    accepted = false;
  }
  if (!accepted && isInstallAvailable()) {
    // The native dialog was dismissed or failed: show the manual steps instead.
    openInstallModal();
  }
  return accepted;
}

function handleInstallAction() {
  if (!isInstallAvailable()) return;
  if (deferredInstallPrompt) {
    void triggerInstallPrompt();
    return;
  }
  openInstallModal();
}

async function copyInstallLink() {
  try {
    await copyTextToClipboard(APP_SHARE_URL);
    if (els.installMessage) showFormMessage(els.installMessage, 'تم نسخ اللينك', 'success');
    showToast('تم نسخ اللينك', 'success');
  } catch {
    if (els.installMessage) showFormMessage(els.installMessage, 'مش قادر أنسخ اللينك، انسخه يدويًا', 'error');
  }
}

// ---------------------------------------------------------------------------
// Support / donation sheet: two app-wide slots, primary stored in Firestore
// `appSettings/support` (falls back to support-config.js) and optional extra
// slot stored in `appSettings/support-2` (starts empty and hidden), plus
// per-channel support. All of them open the same shared sheet.
// ---------------------------------------------------------------------------

function computeAppSupportSlot(slot, docData) {
  const key = normalizeAppSupportSlot(slot);
  if (docData && typeof docData === 'object') {
    const base =
      key === 'secondary'
        ? {
            ...supportConfig,
            name: '',
            title: 'ادعم التطبيق',
            donationUrl: '',
            wallets: [],
          }
        : { ...supportConfig };
    const data = normalizeSupportConfig({
      ...base,
      name: typeof docData.name === 'string' ? docData.name : '',
      donationUrl: docData.donationUrl,
      wallets: docData.wallets,
    });
    // Each card is named after the owner set in settings. When the admin
    // leaves the slot name empty, the first cash owner's name is used so the
    // cards don't share the same title (e.g. "ادعم محمد علي" vs "ادعم يوسف مجدي").
    if (!data.name && data.wallets.length > 0) {
      return { ...data, title: `ادعم ${data.wallets[0].label}` };
    }
    return data;
  }
  return key === 'secondary' ? staticSecondarySupportData : staticSupportData;
}

// Combined data for the landing/footer support sheet (all configured slots).
function appSupportOverview() {
  return buildAppSupportOverview(supportSlots.primary, supportSlots.secondary, supportConfig);
}

function applyAppSupportData(docMap) {
  const source = docMap && typeof docMap === 'object' ? docMap : {};
  appSupportDocs = {
    primary: source.primary && typeof source.primary === 'object' ? source.primary : null,
    secondary: source.secondary && typeof source.secondary === 'object' ? source.secondary : null,
  };
  for (const slot of APP_SUPPORT_SLOTS) {
    supportSlots[slot] = computeAppSupportSlot(slot, appSupportDocs[slot]);
  }
  initSupportUi();

  // Refresh an open app-wide sheet without overwriting a per-channel sheet.
  if (activeSupportSource === 'app' && els.supportModal && !els.supportModal.hidden) {
    const slotData =
      activeSupportSlot === 'combined'
        ? appSupportOverview()
        : supportSlots[normalizeAppSupportSlot(activeSupportSlot)];
    if (slotData && slotData.hasContent) {
      activeSupportData = slotData;
      renderSupportModal(slotData);
    } else {
      closeSupportModal();
    }
  }

  if (currentScreen === 'admin' && hasAdminPermission('channels')) {
    for (const slot of APP_SUPPORT_SLOTS) {
      if (adminSupportDirty[slot]) continue;
      const ui = appSupportSlotUi(slot);
      const keepSuccess =
        ui.message &&
        !ui.message.hidden &&
        ui.message.classList.contains('is-success')
          ? ui.message.textContent
          : '';
      resetAdminSupportForm(slot);
      if (keepSuccess) showFormMessage(ui.message, keepSuccess, 'success');
    }
  }
}

function startAppSupportSubscription() {
  if (!backend || appSupportUnsub || typeof backend.subscribeAppSupport !== 'function') return;
  appSupportUnsub = backend.subscribeAppSupport((docMap, error) => {
    // Keep the static support-config.js fallback if Firestore is unavailable.
    if (error) return;
    applyAppSupportData(docMap);
  });
}

function renderSupportModal(data) {
  if (els.supportTitle) els.supportTitle.textContent = data.title;
  if (els.supportDesc) els.supportDesc.textContent = data.message;
  if (els.supportNote) {
    els.supportNote.textContent = data.note;
    els.supportNote.hidden = !data.note;
  }
  if (els.supportDonateLinks) {
    const links = (
      Array.isArray(data.donateLinks)
        ? data.donateLinks
        : data.donationUrl
          ? [{ label: data.donationLabel, url: data.donationUrl }]
          : []
    ).filter((link) => link && link.url);
    els.supportDonateLinks.replaceChildren(
      ...links.map((link, index) => {
        const item = document.createElement('div');
        item.className = 'support-donate-item';
        const anchor = document.createElement('a');
        anchor.className = 'btn btn-primary btn-block support-donate-btn';
        if (index === 0) anchor.id = 'support-donate-link';
        anchor.href = link.url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.textContent = link.label;
        // Also show the donation link itself (clickable + copyable) so it is
        // visible in the sheet and not only behind the donate button.
        const urlRow = document.createElement('div');
        urlRow.className = 'support-donate-url-row';
        const urlLink = document.createElement('a');
        urlLink.className = 'support-donate-url';
        if (index === 0) urlLink.id = 'support-donate-url';
        urlLink.href = link.url;
        urlLink.target = '_blank';
        urlLink.rel = 'noopener noreferrer';
        urlLink.dir = 'ltr';
        urlLink.title = link.url;
        urlLink.textContent = link.url;
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-secondary btn-sm support-donate-copy';
        copyBtn.dataset.donateUrl = link.url;
        copyBtn.setAttribute('aria-label', 'نسخ رابط الدعم');
        copyBtn.textContent = 'نسخ الرابط';
        urlRow.append(urlLink, copyBtn);
        item.append(anchor, urlRow);
        return item;
      }),
    );
    els.supportDonateLinks.hidden = els.supportDonateLinks.childElementCount === 0;
  }
  if (els.supportWalletsWrap) els.supportWalletsWrap.hidden = data.wallets.length === 0;
  if (els.supportWallets) {
    els.supportWallets.textContent = '';
    for (const wallet of data.wallets) {
      const item = document.createElement('li');
      item.className = 'support-wallet';
      const info = document.createElement('div');
      info.className = 'support-wallet-info';
      const label = document.createElement('span');
      label.className = 'support-wallet-label';
      label.textContent = wallet.label;
      const value = document.createElement('span');
      value.className = 'support-wallet-value';
      value.dir = 'ltr';
      value.textContent = wallet.value;
      info.append(label, value);
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-secondary btn-sm support-wallet-copy';
      copyBtn.dataset.walletId = wallet.id;
      copyBtn.setAttribute('aria-label', `نسخ رقم ${wallet.label}`);
      copyBtn.textContent = 'نسخ';
      item.append(info, copyBtn);
      els.supportWallets.append(item);
    }
  }
}

function renderSupportCard(slot, card, titleEl, textEl, buttonEl) {
  const data = supportSlots[normalizeAppSupportSlot(slot)];
  if (card) card.hidden = !data.hasContent;
  if (buttonEl) buttonEl.hidden = !data.hasContent;
  if (!data.hasContent) return;
  if (titleEl) titleEl.textContent = data.title;
  if (textEl) textEl.textContent = data.message;
}

function initSupportUi() {
  renderSupportCard(
    'primary',
    els.supportCard,
    els.supportCardTitle,
    els.supportCardText,
    els.supportOpenBtn
  );
  renderSupportCard(
    'secondary',
    els.supportCard2,
    els.supportCardTitle2,
    els.supportCardText2,
    els.supportOpenBtn2
  );

  const overview = appSupportOverview();
  const hasAnyAppSupport = Boolean(overview && overview.hasContent);
  if (els.landingSupportBtn) els.landingSupportBtn.hidden = !hasAnyAppSupport;
  if (els.footerSupportLink) els.footerSupportLink.hidden = !hasAnyAppSupport;

  // Keep the hidden sheet pre-filled with the app-wide overview (all slots).
  // When the sheet is open, applyAppSupportData handles refreshing it without
  // overwriting an open per-channel sheet.
  if (!els.supportModal || els.supportModal.hidden) {
    if (hasAnyAppSupport) renderSupportModal(overview);
  }
}

function openSupportModal(data = null, source = 'app', slot = null) {
  let modalData = data;
  let modalSlot = slot || 'combined';
  if (!modalData) {
    modalData = slot ? supportSlots[normalizeAppSupportSlot(slot)] : appSupportOverview();
  }
  if (!els.supportModal || !modalData || !modalData.hasContent) return;
  activeSupportData = modalData;
  activeSupportSource = source;
  if (source === 'app') activeSupportSlot = modalSlot;
  renderSupportModal(modalData);
  if (els.supportMessage) hideFormMessage(els.supportMessage);
  supportLastFocus = document.activeElement;
  els.supportModal.hidden = false;
  document.body.classList.add('has-support-modal');
  if (els.supportCloseBtn) els.supportCloseBtn.focus({ preventScroll: true });
}

function closeSupportModal() {
  if (!els.supportModal || els.supportModal.hidden) return;
  els.supportModal.hidden = true;
  document.body.classList.remove('has-support-modal');
  if (
    supportLastFocus &&
    document.contains(supportLastFocus) &&
    !supportLastFocus.hidden &&
    typeof supportLastFocus.focus === 'function'
  ) {
    supportLastFocus.focus({ preventScroll: true });
  }
  supportLastFocus = null;
}

async function copySupportWallet(wallet) {
  try {
    await copyTextToClipboard(wallet.value);
    if (els.supportMessage) {
      showFormMessage(els.supportMessage, `تم نسخ رقم ${wallet.label}`, 'success');
    }
    showToast('تم نسخ الرقم', 'success');
  } catch {
    if (els.supportMessage) {
      showFormMessage(els.supportMessage, 'مش قادر أنسخ الرقم، انسخه يدويًا', 'error');
    }
  }
}

function handleSupportWalletsClick(event) {
  const button = event.target.closest('button[data-wallet-id]');
  if (!button) return;
  const wallet = activeSupportData.wallets.find((item) => item.id === button.dataset.walletId);
  if (wallet) void copySupportWallet(wallet);
}

async function copySupportDonateUrl(url) {
  try {
    await copyTextToClipboard(url);
    if (els.supportMessage) {
      showFormMessage(els.supportMessage, 'تم نسخ رابط الدعم', 'success');
    }
    showToast('تم نسخ الرابط', 'success');
  } catch {
    if (els.supportMessage) {
      showFormMessage(els.supportMessage, 'مش قادر أنسخ الرابط، انسخه يدويًا', 'error');
    }
  }
}

function handleSupportDonateLinksClick(event) {
  const button = event.target.closest('button[data-donate-url]');
  if (!button) return;
  void copySupportDonateUrl(button.dataset.donateUrl);
}

async function handleShareNative() {
  if (typeof navigator.share !== 'function') return;
  try {
    await navigator.share({ title: 'Yousef Live Hub', text: APP_SHARE_TEXT, url: APP_SHARE_URL });
    closeShareModal();
  } catch (error) {
    if (error && error.name === 'AbortError') return;
    showToast('مش قادر أفتح المشاركة، جرب منصة تانية', 'error');
  }
}

function bindEvents() {
  if (els.updateBannerDismiss) {
    els.updateBannerDismiss.addEventListener('click', () => {
      if (els.updateBanner) els.updateBanner.hidden = true;
    });
  }
  // Landing + auth screen
  els.landingLoginBtn.addEventListener('click', () => openAuthForm('login'));
  els.landingRegisterBtn.addEventListener('click', () => openAuthForm('register'));
  els.publicRetryChannelsBtn.addEventListener('click', restartChannelsSubscription);
  els.tabLogin.addEventListener('click', () => setAuthMode('login', true));
  els.tabRegister.addEventListener('click', () => setAuthMode('register', true));
  els.forgotLink.addEventListener('click', () => setAuthMode('forgot', true));
  els.forgotBack.addEventListener('click', () => setAuthMode('login', true));
  els.loginForm.addEventListener('submit', handleLoginSubmit);
  els.registerForm.addEventListener('submit', handleRegisterSubmit);
  els.forgotForm.addEventListener('submit', handleForgotSubmit);
  els.googleBtn.addEventListener('click', handleGoogleSignIn);

  // Home screen
  els.refreshLiveBtn.addEventListener('click', () => loadLive());
  els.adminOpenBtn.addEventListener('click', () => {
    location.hash = '#admin';
  });
  if (els.shareOpenBtn) els.shareOpenBtn.addEventListener('click', openShareModal);
  if (els.shareCloseBtn) els.shareCloseBtn.addEventListener('click', closeShareModal);
  if (els.shareModal) {
    els.shareModal.addEventListener('click', (event) => {
      if (event.target.closest('[data-share-close]')) {
        closeShareModal();
        return;
      }
      if (event.target.closest('a.share-option')) closeShareModal();
    });
  }
  if (els.shareCopyBtn) els.shareCopyBtn.addEventListener('click', copyAppLink);
  if (els.shareNativeBtn) els.shareNativeBtn.addEventListener('click', handleShareNative);

  // Install app sheet (landing CTA + home header icon)
  if (els.landingInstallBtn) els.landingInstallBtn.addEventListener('click', handleInstallAction);
  if (els.installOpenBtn) els.installOpenBtn.addEventListener('click', handleInstallAction);
  if (els.installPromptBtn) {
    els.installPromptBtn.addEventListener('click', () => {
      void triggerInstallPrompt();
    });
  }
  if (els.installCloseBtn) els.installCloseBtn.addEventListener('click', closeInstallModal);
  if (els.installCopyBtn) els.installCopyBtn.addEventListener('click', copyInstallLink);
  if (els.installModal) {
    els.installModal.addEventListener('click', (event) => {
      if (event.target.closest('[data-install-close]')) closeInstallModal();
    });
  }
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (els.installModal && !els.installModal.hidden) setInstallCase(currentInstallCase());
  });

  // Support / donation sheet (landing CTA, home cards and footer link)
  if (els.landingSupportBtn) els.landingSupportBtn.addEventListener('click', () => openSupportModal());
  if (els.supportOpenBtn) {
    els.supportOpenBtn.addEventListener('click', () =>
      openSupportModal(supportSlots.primary, 'app', 'primary')
    );
  }
  if (els.supportOpenBtn2) {
    els.supportOpenBtn2.addEventListener('click', () =>
      openSupportModal(supportSlots.secondary, 'app', 'secondary')
    );
  }
  if (els.footerSupportLink) els.footerSupportLink.addEventListener('click', () => openSupportModal());

  if (els.supportCloseBtn) els.supportCloseBtn.addEventListener('click', closeSupportModal);
  if (els.supportWallets) els.supportWallets.addEventListener('click', handleSupportWalletsClick);
  if (els.supportDonateLinks) {
    els.supportDonateLinks.addEventListener('click', handleSupportDonateLinksClick);
  }
  if (els.supportModal) {
    els.supportModal.addEventListener('click', (event) => {
      if (event.target.closest('[data-support-close]')) closeSupportModal();
    });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (els.shareModal && !els.shareModal.hidden) closeShareModal();
    if (els.installModal && !els.installModal.hidden) closeInstallModal();
    if (els.supportModal && !els.supportModal.hidden) closeSupportModal();
  });
  els.logoutBtn.addEventListener('click', handleLogout);
  els.retryChannelsBtn.addEventListener('click', restartChannelsSubscription);
  els.deleteAccountBtn.addEventListener('click', handleDeleteAccount);
  if (els.aliasForm) els.aliasForm.addEventListener('submit', handleAliasSubmit);
  if (els.aliasClearBtn) els.aliasClearBtn.addEventListener('click', handleAliasClear);
  if (els.aliasNameInput) {
    els.aliasNameInput.addEventListener('input', () => {
      if (els.aliasMessage) hideFormMessage(els.aliasMessage);
    });
  }

  // Tournament registration
  els.tournamentOpenBtn.addEventListener('click', () => {
    location.hash = '#tournament';
  });
  els.tournamentBackBtn.addEventListener('click', () => {
    clearRouteHash();
    route();
  });
  els.tournamentForm.addEventListener('submit', handleTournamentSubmit);
  els.tournamentForm.addEventListener('input', (event) => {
    const fieldName = event.target && event.target.name;
    if (fieldName) clearTournamentFieldError(fieldName);
    hideFormMessage(els.tournamentMessage);
  });

  // Floating bottom navigation
  if (els.bottomNavHome) {
    els.bottomNavHome.addEventListener('click', () => {
      setActiveBottomNav('home');
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  }
  if (els.bottomNavAccount) {
    els.bottomNavAccount.addEventListener('click', () => {
      setActiveBottomNav('account');
      if (els.accountZone && typeof els.accountZone.scrollIntoView === 'function') {
        els.accountZone.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'center',
        });
      }
    });
  }
  if (els.bottomNavStats) {
    els.bottomNavStats.addEventListener('click', () => {
      location.hash = '#admin';
    });
  }
  if (els.bottomNavChat) {
    els.bottomNavChat.addEventListener('click', () => {
      location.hash = '#chat';
    });
  }
  if (els.chatBackBtn) {
    els.chatBackBtn.addEventListener('click', () => {
      clearRouteHash();
      route();
    });
  }
  if (els.chatGuestLoginBtn) {
    els.chatGuestLoginBtn.addEventListener('click', () => {
      clearRouteHash();
      void route();
      openAuthForm('login');
    });
  }
  if (els.chatForm) {
    els.chatForm.addEventListener('submit', handleChatSubmit);
  }
  if (els.chatProfileUploadBtn) {
    els.chatProfileUploadBtn.addEventListener('click', () => {
      if (els.chatProfileInput && !chatProfileBusy) els.chatProfileInput.click();
    });
  }
  if (els.chatProfileInput) {
    els.chatProfileInput.addEventListener('change', () => {
      void handleChatProfileFileChange();
    });
  }
  if (els.chatModeToggle) {
    els.chatModeToggle.addEventListener('click', handleChatModeToggle);
  }
  if (els.chatMessages) {
    els.chatMessages.addEventListener('click', handleChatMessagesClick);
  }
  if (els.chatAiReviewBtn) els.chatAiReviewBtn.addEventListener('click', handleAiReview);
  if (els.chatAiClearBtn) els.chatAiClearBtn.addEventListener('click', handleAiClear);
  if (els.chatAiResults) els.chatAiResults.addEventListener('click', handleChatAiResultsClick);

  // Admin screen
  els.adminBackBtn.addEventListener('click', () => {
    clearRouteHash();
    route();
  });
  els.adminLogoutBtn.addEventListener('click', handleLogout);
  els.channelForm.addEventListener('submit', handleChannelSubmit);
  els.channelCancelEdit.addEventListener('click', resetChannelForm);
  els.channelForm.addEventListener('input', (event) => {
    const fieldName = event.target && event.target.name;
    if (fieldName) clearChannelFieldError(fieldName);
  });
  els.channelForm.addEventListener('change', (event) => {
    const fieldName = event.target && event.target.name;
    if (fieldName) clearChannelFieldError(fieldName);
  });
  if (els.channelSupportAddWallet) {
    els.channelSupportAddWallet.addEventListener('click', () => {
      const row = appendWalletRow();
      const firstInput = row && row.querySelector('.wallet-edit-label');
      if (firstInput) firstInput.focus();
    });
  }
  if (els.channelSupportWallets) {
    els.channelSupportWallets.addEventListener('input', () => {
      clearChannelFieldError('supportWallets');
    });
  }
  els.adminChannelsList.addEventListener('click', handleAdminListClick);
  els.adminRetryChannelsBtn.addEventListener('click', restartChannelsSubscription);
  if (els.adminBansList) els.adminBansList.addEventListener('click', handleAdminBansClick);
  if (els.adminGrantForm) {
    els.adminGrantForm.addEventListener('submit', handleAdminGrantSubmit);
    els.adminGrantForm.addEventListener('input', hideAdminGrantMessage);
  }
  if (els.adminGrantCancel) els.adminGrantCancel.addEventListener('click', resetAdminGrantForm);
  if (els.adminList) els.adminList.addEventListener('click', handleAdminGrantsListClick);
  for (const slot of APP_SUPPORT_SLOTS) bindAdminSupportForm(slot);

  // Routing
  window.addEventListener('hashchange', () => {
    route();
  });

  // Offline detection
  window.addEventListener('offline', () => {
    updateOnlineStatus();
    if (state.user) loadLive();
  });
  window.addEventListener('online', () => {
    updateOnlineStatus();
    if (state.user) loadLive();
  });
}

async function init() {
  initTheme();
  initAnimatedBackground();
  initNotifyPreference();
  bindEvents();
  syncTournamentLinks();
  updateTournamentAvailability();
  updateOnlineStatus();
  registerServiceWorker();
  updateInstallUi();
  initSupportUi();

  try {
    backend = await createBackend();
  } catch (error) {
    if (error && error.code === 'app/config-missing') {
      showFatal('إعدادات Firebase لسه مش مضبوطة. عدّل ملف config.js بإعدادات المشروع الأول.');
    } else {
      showFatal('حصل خطأ في تحميل التطبيق، جرب تحديث الصفحة.');
    }
    return;
  }

  // Native desktop shell only: notify when a newer release is published.
  if (isNativeDesktop()) {
    void checkForAppUpdate();
  }

  startAppSupportSubscription();

  // Anonymous usage counters (no personal data) and install tracking.
  trackVisitOnce();
  trackInstallIfNeeded();
  window.addEventListener('appinstalled', () => {
    installCompleted = true;
    deferredInstallPrompt = null;
    writeStorage(INSTALL_KEY, '1');
    logEvent('install');
    updateInstallUi();
    showToast('تم تثبيت التطبيق على جهازك', 'success');
  });

  try {
    await backend.getRedirectResult();
  } catch (error) {
    pendingAuthError = authErrorMessage(error);
  }

  backend.onAuthChange((user) => {
    onAuthUser(user).catch(() => {
      showToast('حصل خطأ، جرب تحديث الصفحة', 'error');
    });
  });
}

init();
