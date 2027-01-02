// In-browser fake of the Firebase backend, used ONLY by the Playwright tests.
// It is injected with page.addInitScript(), so this function must stay fully
// self-contained (no imports and no references to outer variables).
// State is persisted in localStorage so page reloads keep the session.

export function installFakeBackend(seed = {}) {
  const DB_KEY = '__ylh_fake_backend_v1';

  // addInitScript may run on about:blank where localStorage is unavailable.
  let storageAvailable = true;
  try {
    window.localStorage.getItem(DB_KEY);
  } catch {
    storageAvailable = false;
  }
  if (!storageAvailable) return;

  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const fail = (code) => {
    const error = new Error(code);
    error.code = code;
    return error;
  };

  function buildInitialDb() {
    const fresh = {
      users: [],
      channels: {},
      admins: [],
      adminGrants: {},
      sessionUid: null,
      googleUser: seed.googleUser || {
        uid: 'google-user-1',
        email: 'google.user@example.com',
        emailVerified: true,
        displayName: 'Google User',
      },
      googlePopup: seed.googlePopup || 'success',
      googleRedirectUsed: 0,
      resetRequests: 0,
      resetEmails: [],
      verificationEmails: 0,
      failChannels: seed.failChannels === true,
      failStats: seed.failStats === true,
      events: [],
      chatMessages: [],
      chatMode: seed.chatMode === 'admins' ? 'admins' : 'all',
      chatBans: seed.chatBans ? clone(seed.chatBans) : {},
      chatSeq: 0,
      appSupport: seed.appSupport ? clone(seed.appSupport) : null,
      appSupport2: seed.appSupport2 ? clone(seed.appSupport2) : null,
    };
    const seededAt = '2026-12-01T00:00:00.000Z';
    for (const user of seed.users || []) {
      fresh.users.push({
        uid: user.uid,
        email: String(user.email || '').trim().toLowerCase(),
        password: user.password === undefined ? 'password123' : user.password,
        emailVerified: user.emailVerified !== false,
        displayName: user.displayName || '',
        aliasName: user.aliasName || '',
        profilePhotoURL: user.profilePhotoURL || '',
        photoURL: user.photoURL || '',
      });
      if (user.admin) {
        if (Array.isArray(user.adminPermissions)) {
          fresh.adminGrants[user.uid] = {
            email: String(user.email || '').trim().toLowerCase(),
            displayName: user.displayName || '',
            permissions: user.adminPermissions.slice(),
            addedBy: 'seed',
            createdAt: seededAt,
            updatedAt: seededAt,
          };
        } else {
          fresh.admins.push(user.uid);
        }
      }
    }
    for (const adminUid of seed.admins || []) {
      if (!fresh.admins.includes(adminUid)) fresh.admins.push(adminUid);
    }
    for (const message of seed.chatMessages || []) {
      fresh.chatSeq += 1;
      fresh.chatMessages.push({
        id: message.id || `msg-${fresh.chatSeq}`,
        text: String(message.text || ''),
        uid: message.uid || '',
        displayName: message.displayName || '',
        photoURL: message.photoURL || '',
        createdAt: message.createdAt || seededAt,
      });
    }
    for (const channel of seed.channels || []) {
      const { id, ...rest } = channel;
      fresh.channels[id] = {
        manualLive: false,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        ...clone(rest),
      };
    }
    if (seed.sessionUid) fresh.sessionUid = seed.sessionUid;
    return fresh;
  }

  function loadDb() {
    try {
      const raw = window.localStorage.getItem(DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Fall through to a fresh seed.
    }
    const fresh = buildInitialDb();
    try {
      window.localStorage.setItem(DB_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore storage write errors in the fake.
    }
    return fresh;
  }

  let db = loadDb();

  function persist() {
    try {
      window.localStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch {
      // Ignore storage write errors in the fake.
    }
  }

  const authListeners = new Set();
  const channelListeners = new Set();
  const chatMessageListeners = new Set();
  const chatSettingsListeners = new Set();
  const chatBanListeners = new Set();
  const chatBanListListeners = new Set();
  const adminListeners = new Set();
  const appSupportListeners = new Set();
  const ADMIN_PERMISSIONS = ['channels', 'stats', 'chatBan', 'chatDelete', 'chatMode'];

  function currentUserRecord() {
    if (!db.sessionUid) return null;
    return db.users.find((user) => user.uid === db.sessionUid) || null;
  }

  function publicUser(user) {
    if (!user) return null;
    return {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified === true,
      displayName: user.displayName || '',
      aliasName: user.aliasName || '',
      profilePhotoURL: user.profilePhotoURL || '',
      photoURL: user.photoURL || '',
    };
  }

  function emitAuth() {
    const snapshot = publicUser(currentUserRecord());
    for (const callback of [...authListeners]) {
      try {
        callback(clone(snapshot));
      } catch {
        // Listener errors must not break the fake backend.
      }
    }
  }

  function channelsArray() {
    return Object.entries(db.channels).map(([id, channel]) => ({ id, ...clone(channel) }));
  }

  function emitChannels() {
    for (const listener of [...channelListeners]) {
      try {
        listener.onData(channelsArray());
      } catch {
        // Ignore listener errors.
      }
    }
  }

  function requireSignedIn() {
    const user = currentUserRecord();
    if (!user) throw fail('permission-denied');
    return user;
  }

  // Mirrors firestore.rules: legacy admins (in db.admins) are owners with full
  // access; entries in db.adminGrants have only their granted permissions.
  function adminInfo(uid) {
    if (!uid) return { admin: false, owner: false, permissions: [] };
    if (db.admins.includes(uid)) {
      return { admin: true, owner: true, permissions: ADMIN_PERMISSIONS.slice() };
    }
    const grant = db.adminGrants && db.adminGrants[uid];
    if (grant) {
      const permissions = Array.isArray(grant.permissions)
        ? grant.permissions.filter((p) => ADMIN_PERMISSIONS.includes(p))
        : [];
      return { admin: true, owner: false, permissions };
    }
    return { admin: false, owner: false, permissions: [] };
  }

  function isAdminUid(uid) {
    return adminInfo(uid).admin;
  }

  function hasPermissionFor(uid, perm) {
    const info = adminInfo(uid);
    return info.admin && (info.owner || info.permissions.includes(perm));
  }

  function requireOwner() {
    const user = requireSignedIn();
    if (!adminInfo(user.uid).owner) throw fail('permission-denied');
    return user;
  }

  function requirePermission(perm) {
    const user = requireSignedIn();
    if (!hasPermissionFor(user.uid, perm)) throw fail('permission-denied');
    return user;
  }

  function adminsArray() {
    const items = [];
    for (const uid of db.admins) {
      items.push({ id: uid, email: '', displayName: '', permissions: null });
    }
    for (const [uid, grant] of Object.entries(db.adminGrants || {})) {
      if (db.admins.includes(uid)) continue;
      items.push({
        id: uid,
        email: grant.email || '',
        displayName: grant.displayName || '',
        permissions: Array.isArray(grant.permissions)
          ? grant.permissions.filter((p) => ADMIN_PERMISSIONS.includes(p))
          : [],
      });
    }
    return items;
  }

  function appSupportSnapshot() {
    return {
      primary: db.appSupport ? clone(db.appSupport) : null,
      secondary: db.appSupport2 ? clone(db.appSupport2) : null,
    };
  }

  function emitAppSupport() {
    for (const callback of [...appSupportListeners]) {
      try {
        callback(appSupportSnapshot(), null);
      } catch {
        // Ignore listener errors.
      }
    }
  }

  function emitAdmins() {
    const items = adminsArray();
    for (const callback of [...adminListeners]) {
      try {
        callback(clone(items), null);
      } catch {
        // Ignore listener errors.
      }
    }
  }

  function chatBansArray() {
    return Object.entries(db.chatBans || {}).map(([uid, ban]) => ({
      uid,
      displayName: (ban && ban.displayName) || '',
      bannedBy: (ban && ban.bannedBy) || '',
      createdAt: ban && ban.createdAt ? new Date(ban.createdAt) : null,
    }));
  }

  function chatMessagesArray() {
    return db.chatMessages.map((message) => ({
      ...clone({ ...message, createdAt: undefined }),
      createdAt: new Date(message.createdAt),
    }));
  }

  function emitChatMessages() {
    for (const listener of [...chatMessageListeners]) {
      try {
        listener(chatMessagesArray(), null);
      } catch {
        // Ignore listener errors.
      }
    }
  }

  function emitChatSettings() {
    for (const listener of [...chatSettingsListeners]) {
      try {
        listener({ mode: db.chatMode }, null);
      } catch {
        // Ignore listener errors.
      }
    }
  }

  function emitChatBans() {
    for (const listener of [...chatBanListeners]) {
      try {
        listener.callback(Boolean(db.chatBans[listener.uid]), null);
      } catch {
        // Ignore listener errors.
      }
    }
    const bans = chatBansArray();
    for (const callback of [...chatBanListListeners]) {
      try {
        callback(clone(bans), null);
      } catch {
        // Ignore listener errors.
      }
    }
  }

  function getChannelOrThrow(id) {
    const channel = db.channels[id];
    if (!channel) throw fail('not-found');
    return channel;
  }

  function loginGoogle() {
    const googleUser = db.googleUser;
    let user = db.users.find((entry) => entry.uid === googleUser.uid);
    if (!user) {
      user = {
        uid: googleUser.uid,
        email: String(googleUser.email || '').trim().toLowerCase(),
        password: null,
        emailVerified: true,
        displayName: googleUser.displayName || '',
        aliasName: googleUser.aliasName || '',
        profilePhotoURL: googleUser.profilePhotoURL || '',
        photoURL: googleUser.photoURL || '',
      };
      db.users.push(user);
    }
    db.sessionUid = user.uid;
    persist();
    emitAuth();
    return publicUser(user);
  }

  const api = {
    // --- Auth ---
    onAuthChange(callback) {
      authListeners.add(callback);
      Promise.resolve().then(() => {
        if (authListeners.has(callback)) callback(publicUser(currentUserRecord()));
      });
      return () => authListeners.delete(callback);
    },

    async getRedirectResult() {
      return null;
    },

    async signUp(email, password) {
      const normalized = String(email || '').trim().toLowerCase();
      if (db.users.some((user) => user.email === normalized)) {
        throw fail('auth/email-already-in-use');
      }
      if (String(password || '').length < 6) {
        throw fail('auth/weak-password');
      }
      const user = {
        uid: `u-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        email: normalized,
        password: String(password),
        emailVerified: false,
        displayName: '',
        aliasName: '',
        profilePhotoURL: '',
        photoURL: '',
      };
      db.users.push(user);
      db.verificationEmails += 1;
      db.sessionUid = user.uid;
      persist();
      emitAuth();
      return { user: publicUser(user), verificationSent: true };
    },

    async signInWithEmail(email, password) {
      const normalized = String(email || '').trim().toLowerCase();
      const user = db.users.find(
        (entry) => entry.email === normalized && entry.password !== null && entry.password === password
      );
      if (!user) throw fail('auth/invalid-credential');
      db.sessionUid = user.uid;
      persist();
      emitAuth();
      return publicUser(user);
    },

    async signInWithGooglePopup() {
      if (db.googlePopup === 'closed') throw fail('auth/popup-closed-by-user');
      if (db.googlePopup === 'error') throw fail('auth/internal-error');
      return loginGoogle();
    },

    async signInWithGoogleRedirect() {
      db.googleRedirectUsed += 1;
      loginGoogle();
    },

    async sendPasswordReset(email) {
      db.resetRequests += 1;
      db.resetEmails.push(String(email || '').trim().toLowerCase());
      persist();
    },

    async signOut() {
      db.sessionUid = null;
      persist();
      emitAuth();
    },

    async getIdToken() {
      const user = currentUserRecord();
      if (!user) throw fail('auth/no-current-user');
      return `fake-id-token-${user.uid}`;
    },

    async reloadUser() {
      return publicUser(currentUserRecord());
    },

    // In-app alias name (`users/{uid}.aliasName` in production). Only the
    // signed-in owner can read or change their own alias; the Auth profile
    // displayName is left untouched so clearing restores the provider name.
    async getAliasName(uid) {
      const user = requireSignedIn();
      if (uid !== user.uid) throw fail('permission-denied');
      return user.aliasName || '';
    },

    async setAliasName(uid, aliasName) {
      const user = requireSignedIn();
      if (uid !== user.uid) throw fail('permission-denied');
      const clean = String(aliasName || '')
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (clean) {
        const chars = Array.from(clean).length;
        if (chars < 2 || chars > 30 || /[<>]/.test(clean)) throw fail('invalid-argument');
      }
      user.aliasName = clean;
      persist();
      return clean;
    },

    // Uploaded chat profile picture (`users/{uid}.profilePhotoURL` in
    // production): owner-only, small resized data URL. The account photoURL
    // is left untouched, mirroring the real backend.
    async getProfilePhoto(uid) {
      const user = requireSignedIn();
      if (uid !== user.uid) throw fail('permission-denied');
      return user.profilePhotoURL || '';
    },

    async setProfilePhoto(uid, profilePhotoURL) {
      const user = requireSignedIn();
      if (uid !== user.uid) throw fail('permission-denied');
      const clean = String(profilePhotoURL || '');
      if (
        clean &&
        (clean.length > 65536 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(clean))
      ) {
        throw fail('invalid-argument');
      }
      user.profilePhotoURL = clean;
      persist();
      return clean;
    },

    async deleteAccount() {
      const user = currentUserRecord();
      if (!user) throw fail('auth/no-current-user');
      db.users = db.users.filter((entry) => entry.uid !== user.uid);
      db.admins = db.admins.filter((uid) => uid !== user.uid);
      if (db.adminGrants) delete db.adminGrants[user.uid];
      db.sessionUid = null;
      persist();
      emitAuth();
    },

    // --- Firestore ---
    async isAdmin(uid) {
      return isAdminUid(uid);
    },

    async getAdminInfo(uid) {
      return clone(adminInfo(uid));
    },

    subscribeAdmins(callback) {
      const user = currentUserRecord();
      if (!user || !adminInfo(user.uid).owner) {
        Promise.resolve().then(() => callback([], fail('permission-denied')));
        return () => {};
      }
      adminListeners.add(callback);
      Promise.resolve().then(() => {
        if (adminListeners.has(callback)) callback(clone(adminsArray()), null);
      });
      return () => adminListeners.delete(callback);
    },

    async saveAdmin(uid, { email, displayName, permissions, isEdit } = {}) {
      const owner = requireOwner();
      if (typeof uid !== 'string' || !uid || uid.length > 128 || /[\/\s]/.test(uid)) {
        throw fail('invalid-argument');
      }
      const cleanPermissions = (Array.isArray(permissions) ? permissions : [])
        .filter((p) => ADMIN_PERMISSIONS.includes(p));
      if (cleanPermissions.length < 1) throw fail('invalid-argument');
      if (uid === owner.uid) throw fail('permission-denied');
      const now = new Date().toISOString();
      const cleanEmail = String(email || '');
      const cleanName = String(displayName || '').slice(0, 80);
      if (isEdit) {
        const known = db.admins.includes(uid) || Boolean(db.adminGrants && db.adminGrants[uid]);
        if (!known) throw fail('not-found');
        db.admins = db.admins.filter((id) => id !== uid);
        db.adminGrants[uid] = {
          email: cleanEmail,
          displayName: cleanName,
          permissions: cleanPermissions,
          addedBy: owner.uid,
          createdAt: (db.adminGrants[uid] && db.adminGrants[uid].createdAt) || now,
          updatedAt: now,
        };
      } else {
        if (db.admins.includes(uid) || (db.adminGrants && db.adminGrants[uid])) {
          throw fail('already-exists');
        }
        db.adminGrants[uid] = {
          email: cleanEmail,
          displayName: cleanName,
          permissions: cleanPermissions,
          addedBy: owner.uid,
          createdAt: now,
          updatedAt: now,
        };
      }
      persist();
      emitAdmins();
    },

    async deleteAdmin(uid) {
      const owner = requireOwner();
      if (uid === owner.uid) throw fail('permission-denied');
      db.admins = db.admins.filter((id) => id !== uid);
      if (db.adminGrants) delete db.adminGrants[uid];
      persist();
      emitAdmins();
    },

    subscribeChannels(onData, onError) {
      if (db.failChannels) {
        Promise.resolve().then(() => {
          if (onError) onError(fail('unavailable'));
        });
        return () => {};
      }
      const listener = { onData, onError };
      channelListeners.add(listener);
      Promise.resolve().then(() => {
        if (channelListeners.has(listener)) onData(channelsArray());
      });
      return () => channelListeners.delete(listener);
    },

    async setChannel(id, fields) {
      requirePermission('channels');
      if (db.channels[id]) throw fail('already-exists');
      const now = new Date().toISOString();
      db.channels[id] = {
        ...clone(fields),
        manualLive: false,
        createdAt: now,
        updatedAt: now,
      };
      persist();
      emitChannels();
    },

    async updateChannel(id, fields, removeFields = []) {
      requirePermission('channels');
      const channel = getChannelOrThrow(id);
      Object.assign(channel, clone(fields));
      for (const key of removeFields || []) delete channel[key];
      channel.updatedAt = new Date().toISOString();
      persist();
      emitChannels();
    },

    async deleteChannel(id) {
      requirePermission('channels');
      if (db.channels[id]) {
        delete db.channels[id];
        persist();
        emitChannels();
      }
    },

    async setManualLive(id, value) {
      requirePermission('channels');
      const channel = getChannelOrThrow(id);
      channel.manualLive = value === true;
      channel.updatedAt = new Date().toISOString();
      persist();
      emitChannels();
    },

    // --- App-wide support settings (two slots: donation link + cash entries) ---
    // Reading is public (guests included); writing needs the channels permission.
    subscribeAppSupport(callback) {
      appSupportListeners.add(callback);
      Promise.resolve().then(() => {
        if (!appSupportListeners.has(callback)) return;
        callback(appSupportSnapshot(), null);
      });
      return () => appSupportListeners.delete(callback);
    },

    async saveAppSupport({ name = '', donationUrl, wallets } = {}, adminUid, slot = 'primary') {
      const admin = requirePermission('channels');
      if (adminUid !== admin.uid) throw fail('permission-denied');
      const docKey = slot === 'secondary' ? 'appSupport2' : 'appSupport';
      const cleanName = String(name || '').trim();
      if (cleanName.length > 60) throw fail('invalid-argument');
      const cleanUrl = String(donationUrl || '').trim();
      if (cleanUrl && !/^https:\/\/\S+$/i.test(cleanUrl)) throw fail('invalid-argument');
      if (cleanUrl.length > 500) throw fail('invalid-argument');
      const cleanWallets = (Array.isArray(wallets) ? wallets : []).map((wallet) => ({
        label: String((wallet && wallet.label) || '').trim(),
        value: String((wallet && wallet.value) || '').trim(),
      }));
      if (cleanWallets.length > 12) throw fail('invalid-argument');
      if (cleanWallets.some((wallet) => !wallet.label || !wallet.value)) {
        throw fail('invalid-argument');
      }
      db[docKey] = {
        name: cleanName,
        donationUrl: cleanUrl,
        wallets: cleanWallets,
        updatedAt: new Date().toISOString(),
        updatedBy: admin.uid,
      };
      persist();
      emitAppSupport();
    },

    // --- Anonymous usage events ---
    async logEvent(type) {
      if (!['visit', 'install', 'login'].includes(type)) return;
      db.events.push({ type, createdAt: new Date().toISOString() });
      persist();
    },

    async getStats() {
      requirePermission('stats');
      if (db.failStats) throw fail('permission-denied');
      const count = (type) => db.events.filter((event) => event.type === type).length;
      return {
        visits: count('visit'),
        installs: count('install'),
        logins: count('login'),
      };
    },

    // --- Chat ---
    // Reading the community chat is public (guests included); writing still
    // requires a signed-in, non-banned member (see sendChatMessage below).
    subscribeChatMessages(callback) {
      chatMessageListeners.add(callback);
      Promise.resolve().then(() => {
        if (!chatMessageListeners.has(callback)) return;
        callback(chatMessagesArray(), null);
      });
      return () => chatMessageListeners.delete(callback);
    },

    async sendChatMessage({ text, uid, displayName, photoURL }) {
      const user = requireSignedIn();
      if (uid !== user.uid) throw fail('permission-denied');
      if (db.chatBans[uid]) throw fail('permission-denied');
      const isAdmin = isAdminUid(user.uid);
      if (db.chatMode === 'admins' && !isAdmin) throw fail('permission-denied');
      const clean = String(text || '');
      if (clean.length < 1 || clean.length > 500) throw fail('invalid-argument');
      const cleanPhoto = String(photoURL || '');
      if (cleanPhoto.length > 65536) throw fail('invalid-argument');
      db.chatSeq += 1;
      db.chatMessages.push({
        id: `msg-${db.chatSeq}`,
        text: clean,
        uid,
        displayName: String(displayName || ''),
        photoURL: String(photoURL || ''),
        createdAt: new Date().toISOString(),
      });
      persist();
      emitChatMessages();
    },

    subscribeChatSettings(callback) {
      chatSettingsListeners.add(callback);
      Promise.resolve().then(() => {
        if (chatSettingsListeners.has(callback)) callback({ mode: db.chatMode }, null);
      });
      return () => chatSettingsListeners.delete(callback);
    },

    async setChatMode(mode, adminUid) {
      const admin = requirePermission('chatMode');
      if (adminUid !== admin.uid) throw fail('permission-denied');
      db.chatMode = mode === 'admins' ? 'admins' : 'all';
      persist();
      emitChatSettings();
    },

    subscribeChatBan(uid, callback) {
      const listener = { uid, callback };
      chatBanListeners.add(listener);
      Promise.resolve().then(() => {
        if (chatBanListeners.has(listener)) callback(Boolean(db.chatBans[uid]), null);
      });
      return () => chatBanListeners.delete(listener);
    },

    async banUser({ uid, displayName, adminUid }) {
      const admin = requirePermission('chatBan');
      if (adminUid !== admin.uid) throw fail('permission-denied');
      db.chatBans[uid] = {
        uid,
        displayName: String(displayName || ''),
        bannedBy: admin.uid,
        createdAt: new Date().toISOString(),
      };
      persist();
      emitChatBans();
    },

    subscribeChatBans(callback) {
      const user = currentUserRecord();
      if (!user || !hasPermissionFor(user.uid, 'chatBan')) {
        Promise.resolve().then(() => callback([], fail('permission-denied')));
        return () => {};
      }
      chatBanListListeners.add(callback);
      Promise.resolve().then(() => {
        if (chatBanListListeners.has(callback)) callback(clone(chatBansArray()), null);
      });
      return () => chatBanListListeners.delete(callback);
    },

    async unbanUser(uid) {
      requirePermission('chatBan');
      delete db.chatBans[uid];
      persist();
      emitChatBans();
    },

    async deleteChatMessage(messageId) {
      requirePermission('chatDelete');
      db.chatMessages = db.chatMessages.filter((message) => message.id !== messageId);
      persist();
      emitChatMessages();
    },
  };

  window.__YLH_TEST_BACKEND__ = api;
}
