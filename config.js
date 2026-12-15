
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);

function int(name, fallback, min = -Infinity, max = Infinity) {
  const raw = process.env[name];

  if (raw === undefined || raw === '') {
    return fallback;
  }

  const value = Number.parseInt(raw, 10);

  return Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function bool(name, fallback) {
  const raw = process.env[name];

  if (raw === undefined || raw === '') {
    return fallback;
  }

  return ['1', 'true', 'yes', 'on'].includes(
    raw.toLowerCase()
  );
}

export const CFG = Object.freeze({
  root: ROOT,

  port: int('PORT', 3000, 1, 65535),

  nodeEnv: process.env.NODE_ENV || 'development',

  isProd: process.env.NODE_ENV === 'production',

  dataDir: process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(ROOT, 'data'),

  clientOrigin: process.env.CLIENT_ORIGIN || '',

  targetPlayers: int(
    'MATCH_TARGET_PLAYERS',
    50,
    2,
    100
  ),

  minRealPlayers: int(
    'MIN_REAL_PLAYERS',
    1,
    1,
    100
  ),

  maxWaitSec: int(
    'MATCH_MAX_WAIT_SEC',
    25,
    3,
    600
  ),

  botsEnabled: bool(
    'BOTS_ENABLED',
    true
  ),

  sessionDaysRemember: int(
    'SESSION_DAYS_REMEMBER',
    30,
    1,
    365
  ),

  sessionHoursShort: int(
    'SESSION_HOURS_SHORT',
    12,
    1,
    168
  )
});
