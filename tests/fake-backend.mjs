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
      chatBans: {},
      chatSeq: 0,
    };
    for (const user of seed.users || []) {
      fresh.users.push({
        uid: user.uid,
        email: String(user.email || '').trim().toLowerCase(),
        password: user.password === undefined ? 'password123' : user.password,
        emailVerified: user.emailVerified !== false,
        displayName: user.displayName || '',
      });
      if (user.admin) fresh.admins.push(user.uid);
    }
    for (const adminUid of seed.admins || []) {
      if (!fresh.admins.includes(adminUid)) fresh.admins.push(adminUid);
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

  function requireAdmin() {
    const user = currentUserRecord();
    if (!user || !db.admins.includes(user.uid)) {
      throw fail('permission-denied');
    }
    return user;
  }

  function requireSignedIn() {
    const user = currentUserRecord();
    if (!user) throw fail('permission-denied');
    return user;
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
        listener(Boolean(db.chatBans[listener.uid]), null);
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

    async reloadUser() {
      return publicUser(currentUserRecord());
    },

    async deleteAccount() {
      const user = currentUserRecord();
      if (!user) throw fail('auth/no-current-user');
      db.users = db.users.filter((entry) => entry.uid !== user.uid);
      db.admins = db.admins.filter((uid) => uid !== user.uid);
      db.sessionUid = null;
      persist();
      emitAuth();
    },

    // --- Firestore ---
    async isAdmin(uid) {
      return db.admins.includes(uid);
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
      requireAdmin();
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
      requireAdmin();
      const channel = getChannelOrThrow(id);
      Object.assign(channel, clone(fields));
      for (const key of removeFields || []) delete channel[key];
      channel.updatedAt = new Date().toISOString();
      persist();
      emitChannels();
    },

    async deleteChannel(id) {
      requireAdmin();
      if (db.channels[id]) {
        delete db.channels[id];
        persist();
        emitChannels();
      }
    },

    async setManualLive(id, value) {
      requireAdmin();
      const channel = getChannelOrThrow(id);
      channel.manualLive = value === true;
      channel.updatedAt = new Date().toISOString();
      persist();
      emitChannels();
    },

    // --- Anonymous usage events ---
    async logEvent(type) {
      if (!['visit', 'install', 'login'].includes(type)) return;
      db.events.push({ type, createdAt: new Date().toISOString() });
      persist();
    },

    async getStats() {
      requireAdmin();
      if (db.failStats) throw fail('permission-denied');
      const count = (type) => db.events.filter((event) => event.type === type).length;
      return {
        visits: count('visit'),
        installs: count('install'),
        logins: count('login'),
      };
    },

    // --- Chat ---
    subscribeChatMessages(callback) {
      chatMessageListeners.add(callback);
      Promise.resolve().then(() => {
        if (!chatMessageListeners.has(callback)) return;
        if (!currentUserRecord()) {
          callback([], fail('permission-denied'));
          return;
        }
        callback(chatMessagesArray(), null);
      });
      return () => chatMessageListeners.delete(callback);
    },

    async sendChatMessage({ text, uid, displayName, photoURL }) {
      const user = requireSignedIn();
      if (uid !== user.uid) throw fail('permission-denied');
      if (db.chatBans[uid]) throw fail('permission-denied');
      const isAdmin = db.admins.includes(user.uid);
      if (db.chatMode === 'admins' && !isAdmin) throw fail('permission-denied');
      const clean = String(text || '');
      if (clean.length < 1 || clean.length > 500) throw fail('invalid-argument');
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
      const admin = requireAdmin();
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
      const admin = requireAdmin();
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

    async unbanUser(uid) {
      requireAdmin();
      delete db.chatBans[uid];
      persist();
      emitChatBans();
    },

    async deleteChatMessage(messageId) {
      requireAdmin();
      db.chatMessages = db.chatMessages.filter((message) => message.id !== messageId);
      persist();
      emitChatMessages();
    },
  };

  window.__YLH_TEST_BACKEND__ = api;
}
