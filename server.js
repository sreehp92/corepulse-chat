/* =====================================================================
 * FILE: server.js | EDIT VERSION: v3 (Full v2 Parity + ICE/TURN + Cache Fix)
 * ===================================================================== */

/* ---------------- [PART 1 | v3 - START]: SERVER & STORE SETUP ---------------- */
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  maxHttpBufferSize: 50e6,
  pingInterval: 25000,
  pingTimeout: 20000
});

const PORT = process.env.PORT || 8080;
const DATA_DIR = path.join(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'corepulse_store.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function createDefaultStore() {
  return {
    users: {},        // username -> { username, displayName, avatarUrl, showOnline, state }
    offlineQueue: {}, // username -> [ { kind, payload }, ... ]
    sessions: {}      // sessionToken -> { username, displayName, createdAt }
  };
}

function loadStoreFromDisk() {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
      if (raw && typeof raw === 'object') {
        return {
          users: raw.users && typeof raw.users === 'object' ? raw.users : {},
          offlineQueue: raw.offlineQueue && typeof raw.offlineQueue === 'object' ? raw.offlineQueue : {},
          sessions: raw.sessions && typeof raw.sessions === 'object' ? raw.sessions : {}
        };
      }
    }
  } catch (_) {}
  return createDefaultStore();
}

let store = loadStoreFromDisk();
let saveTimer = null;

function schedulePersistStore() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const tmpFile = STORE_FILE + '.tmp';
      fs.writeFileSync(tmpFile, JSON.stringify(store), 'utf8');
      fs.renameSync(tmpFile, STORE_FILE);
    } catch (_) {}
  }, 150);
}

function normUser(u) {
  return String(u || '').trim().toLowerCase().replace(/^@+/, '');
}
/* ---------------- [PART 1 | v3 - END]: SERVER & STORE SETUP ---------------- */

/* ---------------- [PART 2 | v3 - START]: COOKIES, SESSION & ICE ROUTES ---------------- */
function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k) out[k] = decodeURIComponent(v);
    }
  });
  return out;
}

function setSessionCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `cp_sid=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'cp_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

app.use(express.json({ limit: '50mb' }));

app.get('/api/ice-servers', (req, res) => {
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.services.mozilla.com:3478' }
  ];

  const turnUrlsRaw = process.env.TURN_URLS || process.env.TURN_URL || '';
  const turnUsername = process.env.TURN_USERNAME || '';
  const turnCredential = process.env.TURN_CREDENTIAL || '';

  if (turnUrlsRaw) {
    const urls = turnUrlsRaw
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);

    if (urls.length > 0) {
      const turnEntry = { urls };
      if (turnUsername) turnEntry.username = turnUsername;
      if (turnCredential) turnEntry.credential = turnCredential;
      iceServers.push(turnEntry);
    }
  }

  return res.json({ iceServers });
});

app.get('/api/session', (req, res) => {
  const cookies = parseCookies(req);
  const sid = cookies.cp_sid;
  if (!sid || !store.sessions || !store.sessions[sid]) {
    return res.json({ authenticated: false });
  }
  const sess = store.sessions[sid];
  const cleanUser = normUser(sess.username);
  const userRec = store.users[cleanUser];
  if (!userRec) {
    return res.json({ authenticated: false });
  }
  return res.json({
    authenticated: true,
    sessionId: sid,
    username: cleanUser,
    displayName: userRec.displayName || sess.displayName || cleanUser,
    avatarUrl: userRec.avatarUrl || '',
    state: userRec.state || null
  });
});

app.post('/api/session', (req, res) => {
  const cleanUser = normUser(req.body && req.body.username);
  const displayName = String((req.body && req.body.displayName) || cleanUser).trim() || cleanUser;
  if (!cleanUser) {
    return res.status(400).json({ ok: false });
  }

  const token = crypto.randomBytes(24).toString('hex');
  if (!store.sessions || typeof store.sessions !== 'object') {
    store.sessions = {};
  }
  store.sessions[token] = {
    username: cleanUser,
    displayName,
    createdAt: Date.now()
  };

  if (!store.users[cleanUser]) {
    store.users[cleanUser] = {
      username: cleanUser,
      displayName,
      avatarUrl: '',
      showOnline: true,
      state: null
    };
  } else {
    store.users[cleanUser].displayName = displayName;
  }

  schedulePersistStore();
  setSessionCookie(res, token);
  return res.json({
    ok: true,
    sessionId: token,
    username: cleanUser,
    displayName,
    state: store.users[cleanUser].state || null
  });
});

app.post('/api/session/logout', (req, res) => {
  const cookies = parseCookies(req);
  const sid = cookies.cp_sid;
  if (sid && store.sessions && store.sessions[sid]) {
    delete store.sessions[sid];
    schedulePersistStore();
  }
  clearSessionCookie(res);
  return res.json({ ok: true });
});
/* ---------------- [PART 2 | v3 - END]: COOKIES, SESSION & ICE ROUTES ---------------- */

/* ---------------- [PART 3 | v3 - START]: STATIC, PWA & HEALTH ---------------- */
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: 0,
  etag: true,
  setHeaders(res, filePath) {
    if (/\.(html|js|css)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
  }
}));

app.get('/manifest.json', (req, res) => {
  res.type('application/manifest+json');
  res.json({
    name: 'CorePulse Chat',
    short_name: 'CorePulse',
    start_url: '/',
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#000000',
    icons: []
  });
});

app.get('/sw.js', (req, res) => {
  res.type('application/javascript');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.send(`
self.addEventListener('install', (event) => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
`);
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', app: 'corepulse-chat' });
});
/* ---------------- [PART 3 | v3 - END]: STATIC, PWA & HEALTH ---------------- */

/* ---------------- [PART 4 | v3 - START]: PRESENCE & SERVER STATE HELPERS ---------------- */
const onlineUsers = new Map();
const lastSeenMap = new Map();

function ensureUserStateObj(cleanUsername) {
  const clean = normUser(cleanUsername);
  if (!store.users[clean]) {
    store.users[clean] = {
      username: clean,
      displayName: clean,
      avatarUrl: '',
      showOnline: true,
      state: null
    };
  }
  if (!store.users[clean].state || typeof store.users[clean].state !== 'object') {
    store.users[clean].state = {
      users: [],
      requests: [],
      messagesByPeer: {},
      calls: []
    };
  }
  const st = store.users[clean].state;
  if (!Array.isArray(st.users)) st.users = [];
  if (!Array.isArray(st.requests)) st.requests = [];
  if (!st.messagesByPeer || typeof st.messagesByPeer !== 'object') st.messagesByPeer = {};
  if (!Array.isArray(st.calls)) st.calls = [];
  return st;
}

function appendMessageToUserState(ownerUser, peerKey, msgObj) {
  const owner = normUser(ownerUser);
  const peer = normUser(peerKey);
  if (!owner || !peer || !msgObj || !msgObj.id) return;
  const st = ensureUserStateObj(owner);
  if (!Array.isArray(st.messagesByPeer[peer])) {
    st.messagesByPeer[peer] = [];
  }
  const list = st.messagesByPeer[peer];
  const idx = list.findIndex((m) => m.id === msgObj.id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...msgObj, uploading: false };
  } else {
    list.push({ ...msgObj, uploading: false });
  }
}

function mergeIncomingUserState(cleanUsername, incomingState) {
  const st = ensureUserStateObj(cleanUsername);
  if (!incomingState || typeof incomingState !== 'object') return st;

  const mergedPeerMessages = { ...st.messagesByPeer };
  if (incomingState.messagesByPeer && typeof incomingState.messagesByPeer === 'object') {
    Object.keys(incomingState.messagesByPeer).forEach((peerKey) => {
      const cleanPeer = normUser(peerKey);
      const incList = Array.isArray(incomingState.messagesByPeer[peerKey])
        ? incomingState.messagesByPeer[peerKey]
        : [];
      const prevList = Array.isArray(mergedPeerMessages[cleanPeer])
        ? mergedPeerMessages[cleanPeer]
        : [];
      const mapById = new Map();
      prevList.forEach((m) => {
        if (m && m.id) mapById.set(m.id, m);
      });
      incList.forEach((m) => {
        if (m && m.id) {
          const old = mapById.get(m.id);
          mapById.set(m.id, old ? { ...old, ...m } : m);
        }
      });
      mergedPeerMessages[cleanPeer] = Array.from(mapById.values()).sort(
        (a, b) => (a.sentAt || 0) - (b.sentAt || 0)
      );
    });
  }

  return {
    ...st,
    ...incomingState,
    messagesByPeer: mergedPeerMessages
  };
}

function getAllKnownUsers() {
  const map = new Map();
  Object.keys(store.users).forEach((uname) => {
    const u = store.users[uname];
    map.set(uname, {
      username: uname,
      displayName: u.displayName || uname,
      avatarUrl: u.avatarUrl || '',
      online: onlineUsers.has(uname) && onlineUsers.get(uname).size > 0,
      showOnline: u.showOnline !== false
    });
  });
  onlineUsers.forEach((socketsSet, uname) => {
    if (!map.has(uname)) {
      map.set(uname, {
        username: uname,
        displayName: uname,
        avatarUrl: '',
        online: socketsSet.size > 0,
        showOnline: true
      });
    }
  });
  return Array.from(map.values());
}

function broadcastPresence(username, online, lastSeen = null) {
  const clean = normUser(username);
  if (!clean) return;
  const prof = store.users[clean] || {};
  io.emit('presence-update', {
    username: clean,
    online: Boolean(online),
    lastSeen: online ? null : (lastSeen || Date.now()),
    showOnline: prof.showOnline !== false
  });
}

function addUserSocket(username, socketId, profileData = {}) {
  const clean = normUser(username);
  if (!clean) return null;

  const existing = store.users[clean] || {
    username: clean,
    displayName: clean,
    avatarUrl: '',
    showOnline: true,
    state: null
  };

  store.users[clean] = {
    ...existing,
    username: clean,
    displayName: (profileData.displayName || existing.displayName || clean).trim(),
    avatarUrl: profileData.avatarUrl !== undefined ? profileData.avatarUrl : existing.avatarUrl,
    showOnline: profileData.showOnline !== undefined ? Boolean(profileData.showOnline) : existing.showOnline
  };

  if (!onlineUsers.has(clean)) {
    onlineUsers.set(clean, new Set());
  }
  onlineUsers.get(clean).add(socketId);
  lastSeenMap.delete(clean);
  schedulePersistStore();
  broadcastPresence(clean, true, null);
  return clean;
}

function removeUserSocket(username, socketId) {
  const clean = normUser(username);
  if (!clean) return;
  const set = onlineUsers.get(clean);
  if (set) {
    set.delete(socketId);
    if (set.size === 0) {
      onlineUsers.delete(clean);
      const ts = Date.now();
      lastSeenMap.set(clean, ts);
      broadcastPresence(clean, false, ts);
    }
  }
}

function emitToUser(username, eventName, payload) {
  const clean = normUser(username);
  const set = onlineUsers.get(clean);
  if (!set || set.size === 0) return false;
  for (const sid of set) {
    io.to(sid).emit(eventName, payload);
  }
  return true;
}

function flushOfflineQueueToUser(cleanUsername) {
  const queued = store.offlineQueue[cleanUsername];
  if (!Array.isArray(queued) || queued.length === 0) return;

  const remaining = [...queued];
  store.offlineQueue[cleanUsername] = [];
  schedulePersistStore();

  for (const item of remaining) {
    if (item.kind === 'message' && item.payload) {
      const delivered = emitToUser(cleanUsername, 'send-message', item.payload);
      if (!delivered) {
        store.offlineQueue[cleanUsername].push(item);
      } else if (item.payload.id && item.payload.sender) {
        emitToUser(item.payload.sender, 'message-delivered', {
          msgId: item.payload.id,
          from: cleanUsername,
          receivedAt: Date.now()
        });
      }
    } else if (item.kind === 'request' && item.payload) {
      const delivered = emitToUser(cleanUsername, 'chat-request', item.payload);
      if (!delivered) {
        store.offlineQueue[cleanUsername].push(item);
      }
    }
  }
  schedulePersistStore();
}
/* ---------------- [PART 4 | v3 - END]: PRESENCE & SERVER STATE HELPERS ---------------- */

/* ---------------- [PART 5 | v3 - START]: SOCKET.IO EVENTS & LISTEN ---------------- */
io.on('connection', (socket) => {
  socket.on('register-user', (data = {}, ack) => {
    const clean = addUserSocket(data.username, socket.id, data);
    if (clean) {
      socket.data.username = clean;
      socket.data.displayName = data.displayName || clean;

      const userRecord = store.users[clean];
      if (typeof ack === 'function') {
        ack({
          username: clean,
          displayName: userRecord.displayName,
          avatarUrl: userRecord.avatarUrl || '',
          state: userRecord.state || null
        });
      }

      if (userRecord) {
        socket.broadcast.emit('profile-updated', {
          username: clean,
          displayName: userRecord.displayName,
          avatarUrl: userRecord.avatarUrl || '',
          showOnline: userRecord.showOnline !== false
        });
      }

      flushOfflineQueueToUser(clean);
    }
  });

  socket.on('sync-user-state', (data = {}) => {
    const clean = normUser(data.username || socket.data.username);
    if (!clean || !data.state || typeof data.state !== 'object') return;
    const existing = store.users[clean] || {
      username: clean,
      displayName: data.displayName || clean,
      avatarUrl: '',
      showOnline: true,
      state: null
    };
    store.users[clean] = {
      ...existing,
      displayName: (data.displayName || existing.displayName || clean).trim(),
      state: mergeIncomingUserState(clean, data.state)
    };
    schedulePersistStore();
  });

  socket.on('search-registered-user', ({ query } = {}, ack) => {
    const q = normUser(query);
    const all = getAllKnownUsers();
    const matches = q
      ? all.filter(
          (u) =>
            normUser(u.username).includes(q) ||
            String(u.displayName || '').toLowerCase().includes(q)
        )
      : all;
    if (typeof ack === 'function') {
      ack({ matches });
    }
  });

  socket.on('update-profile-sync', (data = {}) => {
    const clean = normUser(data.username || socket.data.username);
    if (!clean) return;

    const existing = store.users[clean] || {
      username: clean,
      displayName: clean,
      avatarUrl: '',
      showOnline: true,
      state: null
    };

    const updated = {
      ...existing,
      username: clean,
      displayName: (data.displayName || existing.displayName || clean).trim(),
      avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : existing.avatarUrl,
      showOnline: data.showOnline !== undefined ? Boolean(data.showOnline) : existing.showOnline
    };

    store.users[clean] = updated;
    schedulePersistStore();
    socket.broadcast.emit('profile-updated', {
      username: clean,
      displayName: updated.displayName,
      avatarUrl: updated.avatarUrl,
      showOnline: updated.showOnline
    });
  });

  socket.on('get-presence', ({ target } = {}, ack) => {
    const clean = normUser(target);
    const prof = store.users[clean] || {};
    const isOnline = onlineUsers.has(clean) && onlineUsers.get(clean).size > 0;
    const payload = {
      username: clean,
      online: isOnline,
      lastSeen: isOnline ? null : (lastSeenMap.get(clean) || null),
      showOnline: prof.showOnline !== false
    };
    if (typeof ack === 'function') ack(payload);
    socket.emit('presence-update', payload);
    if (prof.avatarUrl || prof.displayName) {
      socket.emit('profile-updated', {
        username: clean,
        displayName: prof.displayName || clean,
        avatarUrl: prof.avatarUrl || '',
        showOnline: prof.showOnline !== false
      });
    }
  });

  socket.on('chat-request', (reqPayload = {}) => {
    const target = normUser(reqPayload.to);
    const sender = normUser(reqPayload.from || socket.data.username);
    if (!target) return;
    if (sender) ensureUserStateObj(sender).requests.push(reqPayload);
    ensureUserStateObj(target).requests.push(reqPayload);
    schedulePersistStore();

    const delivered = emitToUser(target, 'chat-request', reqPayload);
    if (!delivered) {
      if (!Array.isArray(store.offlineQueue[target])) store.offlineQueue[target] = [];
      store.offlineQueue[target].push({ kind: 'request', payload: reqPayload });
      schedulePersistStore();
    }
  });

  socket.on('accept-request', (acceptPayload = {}) => {
    if (acceptPayload.from) emitToUser(acceptPayload.from, 'accept-request', acceptPayload);
    if (acceptPayload.to) emitToUser(acceptPayload.to, 'accept-request', acceptPayload);
    schedulePersistStore();
  });

  socket.on('send-message', (msgPayload = {}) => {
    const target = normUser(msgPayload.to);
    const sender = normUser(msgPayload.sender || msgPayload.from || socket.data.username);
    if (!target) return;

    if (sender) appendMessageToUserState(sender, target, msgPayload);
    appendMessageToUserState(target, sender || target, msgPayload);
    schedulePersistStore();

    const deliveredToOnlineSocket = emitToUser(target, 'send-message', msgPayload);
    if (deliveredToOnlineSocket) {
      if (msgPayload.id && msgPayload.sender) {
        const recvAt = Date.now();
        if (sender) appendMessageToUserState(sender, target, { id: msgPayload.id, receivedAt: recvAt, uploading: false });
        emitToUser(msgPayload.sender, 'message-delivered', {
          msgId: msgPayload.id,
          from: target,
          receivedAt: recvAt
        });
      }
    } else {
      if (!Array.isArray(store.offlineQueue[target])) store.offlineQueue[target] = [];
      store.offlineQueue[target].push({ kind: 'message', payload: msgPayload });
      schedulePersistStore();
    }
  });

  socket.on('edit-message-sync', (editPayload = {}) => {
    if (!editPayload.to || !editPayload.msgId) return;
    emitToUser(editPayload.to, 'edit-message-sync', editPayload);
  });

  socket.on('message-reaction', (reactPayload = {}) => {
    if (!reactPayload.to || !reactPayload.msgId || !reactPayload.emoji) return;
    emitToUser(reactPayload.to, 'message-reaction', reactPayload);
  });

  socket.on('message-delivered', (delPayload = {}) => {
    if (!delPayload.from) return;
    emitToUser(delPayload.from, 'message-delivered', delPayload);
  });

  socket.on('message-read', (readPayload = {}) => {
    if (!readPayload.peer) return;
    emitToUser(readPayload.peer, 'message-read', readPayload);
  });

  socket.on('live-location-update', (locPayload = {}) => {
    if (!locPayload.to) return;
    emitToUser(locPayload.to, 'live-location-update', locPayload);
  });

  socket.on('call-offer', (payload = {}) => {
    if (!payload.to) return;
    emitToUser(payload.to, 'call-offer', payload);
  });

  socket.on('call-answer', (payload = {}) => {
    if (!payload.to) return;
    emitToUser(payload.to, 'call-answer', payload);
  });

  socket.on('call-ice-candidate', (payload = {}) => {
    if (!payload.to) return;
    emitToUser(payload.to, 'call-ice-candidate', payload);
  });

  socket.on('call-reject', (payload = {}) => {
    if (!payload.to) return;
    emitToUser(payload.to, 'call-reject', payload);
  });

  socket.on('call-end', (payload = {}) => {
    if (!payload.to) return;
    emitToUser(payload.to, 'call-end', payload);
  });

  socket.on('call-no-answer', (payload = {}) => {
    if (!payload.to) return;
    emitToUser(payload.to, 'call-no-answer', payload);
  });

  socket.on('disconnect', () => {
    removeUserSocket(socket.data.username, socket.id);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`CorePulse Chat server running on port ${PORT}`);
});
/* ---------------- [PART 5 | v3 - END]: SOCKET.IO EVENTS & LISTEN ---------------- */

/* =====================================================================
 * END OF FILE: server.js | EDIT VERSION: v3
 * ===================================================================== */
