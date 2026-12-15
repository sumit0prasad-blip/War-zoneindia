
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { Server as SocketServer } from 'socket.io';

import { CFG } from './config.js';
import { Database } from './database.js';
import { createAuthRouter, authenticateToken } from './authentication.js';
import { PlayerManager } from './playerManager.js';
import { FriendsService } from './friends.js';
import { PartyManager } from './party.js';
import { Matchmaker } from './matchmaking.js';
import { registerHandlers } from './handlers.js';

const GAME = {
  NAME: 'WARZONE INDIA',
  VERSION: '0.1.2'
};

const db = new Database(CFG.dataDir);

db.purgeExpiredSessions();

setInterval(() => {
  db.purgeExpiredSessions();
}, 3600000).unref();

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

const server = http.createServer(app);

const io = new SocketServer(server, {
  transports: ['websocket', 'polling'],
  pingInterval: 10000,
  pingTimeout: 15000,
  maxHttpBufferSize: 64 * 1024,
  cors: CFG.clientOrigin
    ? { origin: CFG.clientOrigin, credentials: false }
    : undefined
});

const players = new PlayerManager(io, db);

let matchmaker;
let parties;

const statusOf = (userId) => {
  if (!players.isOnline(userId)) return 'offline';
  if (matchmaker?.isQueued(userId)) return 'queue';
  if (parties?.get(userId)) return 'party';
  return 'online';
};

const friends = new FriendsService(db, players, statusOf);

parties = new PartyManager(players, {
  isQueued: (uid) => matchmaker.isQueued(uid),
  onLeaveQueue: (uid) => matchmaker.leave(uid, 'party-changed'),
  onChange: (uids) => {
    uids.forEach((uid) => friends.notifyFriendsOf(uid));
  }
});

matchmaker = new Matchmaker({
  players,
  parties,
  cfg: CFG,

  onMatchReady: (match) => {
    console.log(
      `[match] ${match.id} ${match.mode}/${match.env}: ` +
      `${match.players.length} real + ${match.botCount} bots`
    );

    match.players.forEach((player) => {
      friends.notifyFriendsOf(player.userId);
    });
  }
});

matchmaker.start();

// HTTP middleware

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.get('/healthz', (req, res) => {
  res.json({
    ok: true,
    game: GAME.NAME,
    version: GAME.VERSION,
    online: players.onlineCount,
    queued: matchmaker.queuedPlayers
  });
});

app.use('/api/auth', createAuthRouter(express, db));

app.use('/api', (req, res) => {
  res.status(404).json({
    ok: false,
    error: 'Not found'
  });
});

// Frontend files are currently in repository root.

const clientDir = CFG.root;
const sharedDir = path.join(CFG.root, 'shared');
const threeDir = path.join(CFG.root, 'node_modules', 'three');

if (!fs.existsSync(path.join(threeDir, 'build', 'three.module.js'))) {
  console.warn('[warn] Three.js module not found.');
}

const staticOpts = {
  maxAge: CFG.isProd ? '1h' : 0,
  etag: true
};

// Do not expose backend files through static hosting.
const privateFiles = new Set([
  'server.js',
  'config.js',
  'database.js',
  'authentication.js',
  'playerManager.js',
  'friends.js',
  'party.js',
  'matchmaking.js',
  'handlers.js',
  'package.json',
  'package-lock.json',
  'render.yaml'
]);

app.use((req, res, next) => {
  const filename = path.basename(decodeURIComponent(req.path));

  if (privateFiles.has(filename)) {
    return res.sendStatus(404);
  }

  next();
});

if (fs.existsSync(sharedDir)) {
  app.use('/shared', express.static(sharedDir, staticOpts));
}

app.use(
  '/vendor/three',
  express.static(threeDir, {
    maxAge: CFG.isProd ? '7d' : 0
  })
);

app.use(express.static(clientDir, {
  ...staticOpts,
  index: 'index.html'
}));

app.get('*', (req, res) => {
  res.sendFile(path.join(clientDir, 'index.html'));
});

// Socket authentication

io.use((socket, next) => {
  const user = authenticateToken(
    db,
    socket.handshake.auth?.token
  );

  if (!user) {
    return next(new Error('AUTH_REQUIRED'));
  }

  socket.data.userId = user.id;
  next();
});

// Rate limiting

io.use((socket, next) => {
  let tokens = 40;
  let last = Date.now();

  socket.use((packet, callback) => {
    const now = Date.now();

    tokens = Math.min(
      40,
      tokens + ((now - last) / 1000) * 15
    );

    last = now;

    if (tokens < 1) {
      return callback(new Error('RATE_LIMITED'));
    }

    tokens -= 1;
    callback();
  });

  next();
});

// Multiplayer connections

io.on('connection', (socket) => {
  const userId = socket.data.userId;
  const row = db.getUserById(userId);

  if (!row) {
    socket.disconnect(true);
    return;
  }

  players.attach(socket, row);

  registerHandlers(io, socket, {
    db,
    players,
    parties,
    friends,
    matchmaker
  });

  friends.notifyFriendsOf(userId);

  socket.on('disconnect', () => {
    const wasActive = players.detach(socket);

    if (!wasActive) return;

    matchmaker.leave(userId, 'disconnected');
    parties.onDisconnect(userId);
    friends.notifyFriendsOf(userId);
  });
});

// Start server

server.listen(CFG.port, '0.0.0.0', () => {
  console.log(
    `${GAME.NAME} v${GAME.VERSION} listening on :${CFG.port}`
  );

  console.log(
    `[config] data=${CFG.dataDir} ` +
    `target=${CFG.targetPlayers} ` +
    `minReal=${CFG.minRealPlayers} ` +
    `wait=${CFG.maxWaitSec}s ` +
    `bots=${CFG.botsEnabled}`
  );
});

// Graceful shutdown

function shutdown(signal) {
  console.log(`[server] ${signal} received`);

  matchmaker.stop();

  io.close(() => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });

  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (error) => {
  console.error('[unhandledRejection]', error);
});
