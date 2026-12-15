import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MATCH } from '../shared/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function int(name, fallback, min = -Infinity, max = Infinity) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function bool(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
}

export const CFG = Object.freeze({
  root: path.resolve(__dirname, '..'),
  port: int('PORT', 3000, 1, 65535),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  // Folder for the SQLite database file. On Render attach a persistent disk and point this at it.
  dataDir: process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(__dirname, '..', 'data'),
  // Optional. Only needed when the client is hosted on a different origin than the server.
  clientOrigin: process.env.CLIENT_ORIGIN || '',
  // Matchmaking
  targetPlayers: int('MATCH_TARGET_PLAYERS', MATCH.TARGET_PLAYERS, 2, 100),
  minRealPlayers: int('MIN_REAL_PLAYERS', MATCH.MIN_REAL_PLAYERS, 1, 100),
  maxWaitSec: int('MATCH_MAX_WAIT_SEC', MATCH.MAX_WAIT_SEC, 3, 600),
  botsEnabled: bool('BOTS_ENABLED', MATCH.BOTS_ENABLED),
  // Sessions
  sessionDaysRemember: int('SESSION_DAYS_REMEMBER', 30, 1, 365),
  sessionHoursShort: int('SESSION_HOURS_SHORT', 12, 1, 168),
});
