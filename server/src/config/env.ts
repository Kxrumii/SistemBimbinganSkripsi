import { isIP } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export type NodeEnv = 'development' | 'test' | 'production';

/**
 * Nilai `trust proxy` Express: jumlah hop proxy tepercaya, atau daftar
 * preset/IP/CIDR proxy tepercaya. Nilai `true` (percaya semua) sengaja tidak didukung.
 */
export type TrustProxySetting = number | string[];

export interface AppEnv {
  nodeEnv: NodeEnv;
  apiHost: string;
  apiPort: number;
  clientOrigin: string;
  databaseUrl: string;
  uploadDir: string;
  jwtSecret: string;
  sessionTtlMs: number;
  trustProxy: TrustProxySetting;
}

const VALID_NODE_ENVS = new Set<NodeEnv>(['development', 'test', 'production']);

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(currentDir, '../../../.env');

dotenv.config({ path: rootEnvPath });

function parseNodeEnv(rawValue: string | undefined): NodeEnv {
  const value = (rawValue ?? 'development').trim();
  if (!VALID_NODE_ENVS.has(value as NodeEnv)) {
    throw new Error('NODE_ENV must be one of development, test, or production');
  }
  return value as NodeEnv;
}

function parseApiHost(rawValue: string | undefined): string {
  const value = (rawValue ?? '127.0.0.1').trim();
  if (!value || value === '*' || value.includes('://') || !/^[a-zA-Z0-9.:-]+$/.test(value)) {
    throw new Error('API_HOST must be a valid bind IP or hostname without scheme or whitespace');
  }
  return value;
}

function parsePort(rawValue: string | undefined): number {
  const value = (rawValue ?? '3000').trim();
  if (!/^\d+$/.test(value)) {
    throw new Error('API_PORT must be an integer between 1 and 65535');
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be an integer between 1 and 65535');
  }
  return port;
}

function parseClientOrigin(rawValue: string | undefined): string {
  const value = (rawValue ?? 'http://127.0.0.1:5173').trim();
  if (!value || value === '*' || value.includes('*')) {
    throw new Error('CLIENT_ORIGIN must be an explicit http(s) origin without wildcards');
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('CLIENT_ORIGIN must be a valid http(s) URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('CLIENT_ORIGIN must use http or https protocol');
  }
  return parsed.origin;
}

function parseDatabaseUrl(rawValue: string | undefined): string {
  const value = rawValue?.trim() ?? '';
  if (!value) {
    throw new Error('DATABASE_URL is required');
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use postgres:// or postgresql:// scheme');
  }
  return value;
}

function parseUploadDir(rawValue: string | undefined): string {
  const value = rawValue?.trim() ?? '';
  if (!value) {
    throw new Error('UPLOAD_DIR is required');
  }
  return value;
}

function parseJwtSecret(rawValue: string | undefined): string {
  const value = rawValue?.trim() ?? '';
  if (value.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }
  return value;
}

function parseSessionTtlMs(rawValue: string | undefined): number {
  const value = (rawValue ?? '28800000').trim();
  if (!/^\d+$/.test(value) || Number(value) < 60_000) {
    throw new Error('SESSION_TTL_MS must be an integer of at least 60000');
  }
  return Number(value);
}

const TRUST_PROXY_PRESETS = new Set(['loopback', 'linklocal', 'uniquelocal']);
const MAX_TRUST_PROXY_HOPS = 10;
const TRUST_PROXY_ERROR =
  'TRUST_PROXY must be a hop count (0-10) or a comma-separated list of loopback, linklocal, uniquelocal, IP, or CIDR';

function isTrustProxyEntry(entry: string): boolean {
  if (TRUST_PROXY_PRESETS.has(entry)) {
    return true;
  }
  const [address, prefix, ...rest] = entry.split('/');
  const family = isIP(address ?? '');
  if (rest.length > 0 || family === 0) {
    return false;
  }
  if (prefix === undefined) {
    return true;
  }
  return /^\d+$/.test(prefix) && Number(prefix) <= (family === 4 ? 32 : 128);
}

/**
 * Hop count cocok bila rantai proxy tetap; daftar subnet (mis. `loopback,uniquelocal`)
 * tetap benar walau jumlah hop berubah, karena alamat publik pertama dari kanan
 * dianggap sebagai klien.
 */
function parseTrustProxy(rawValue: string | undefined): TrustProxySetting {
  const value = (rawValue ?? '1').trim();
  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    if (hops > MAX_TRUST_PROXY_HOPS) {
      throw new Error(TRUST_PROXY_ERROR);
    }
    return hops;
  }
  const entries = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0 || !entries.every(isTrustProxyEntry)) {
    throw new Error(TRUST_PROXY_ERROR);
  }
  return entries;
}

/**
 * Validates required startup environment variables without exposing secret values.
 */
export function loadEnv(envSource: NodeJS.ProcessEnv = process.env): AppEnv {
  const errors: string[] = [];

  const capture = <T>(fn: () => T): T | undefined => {
    try {
      return fn();
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'Invalid environment configuration');
      return undefined;
    }
  };

  const nodeEnv = capture(() => parseNodeEnv(envSource.NODE_ENV));
  const apiHost = capture(() => parseApiHost(envSource.API_HOST));
  const apiPort = capture(() => parsePort(envSource.API_PORT));
  const clientOrigin = capture(() => parseClientOrigin(envSource.CLIENT_ORIGIN));
  const databaseUrl = capture(() => parseDatabaseUrl(envSource.DATABASE_URL));
  const uploadDir = capture(() => parseUploadDir(envSource.UPLOAD_DIR));
  const jwtSecret = capture(() => parseJwtSecret(envSource.JWT_SECRET));
  const sessionTtlMs = capture(() => parseSessionTtlMs(envSource.SESSION_TTL_MS));
  const trustProxy = capture(() => parseTrustProxy(envSource.TRUST_PROXY));

  if (
    errors.length > 0 ||
    !nodeEnv ||
    !apiHost ||
    !apiPort ||
    !clientOrigin ||
    !databaseUrl ||
    !uploadDir ||
    !jwtSecret ||
    !sessionTtlMs ||
    trustProxy === undefined
  ) {
    throw new Error(`Invalid startup environment configuration: ${errors.join('; ')}`);
  }

  return {
    nodeEnv,
    apiHost,
    apiPort,
    clientOrigin,
    databaseUrl,
    uploadDir,
    jwtSecret,
    sessionTtlMs,
    trustProxy,
  };
}
