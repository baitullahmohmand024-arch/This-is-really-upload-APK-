import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

const SESSION_COOKIE_NAME = 'bm_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const ADMIN_CONFIG_PATH = path.resolve(DATA_DIR, 'admin.json');

// Session signing key: read from env or generate ephemeral in-memory secret per boot.
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface LocalAdminConfig {
  passwordHash: string;
  salt: string;
  claimedAt: string;
}

interface RateEntry {
  count: number;
  resetAt: number;
}

const loginAttempts = new Map<string, RateEntry>();

export function isEnvPasswordConfigured(): boolean {
  return typeof process.env.ADMIN_PASSWORD === 'string' && process.env.ADMIN_PASSWORD.trim().length > 0;
}

function isBlobMode(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN && process.env.BLOB_READ_WRITE_TOKEN.trim());
}

function readLocalAdminConfig(): LocalAdminConfig | null {
  if (isBlobMode()) return null;
  try {
    if (!fs.existsSync(ADMIN_CONFIG_PATH)) return null;
    const raw = fs.readFileSync(ADMIN_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalAdminConfig>;
    if (typeof parsed.passwordHash === 'string' && typeof parsed.salt === 'string') {
      return {
        passwordHash: parsed.passwordHash,
        salt: parsed.salt,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function isAdminSetupRequired(): boolean {
  if (isEnvPasswordConfigured()) return false;
  if (isBlobMode()) {
    // On Vercel Blob deployments, ADMIN_PASSWORD must be set in Vercel environment variables.
    return false;
  }
  return readLocalAdminConfig() === null;
}

function scryptHash(password: string, saltHex: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, saltHex, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey.toString('hex'));
    });
  });
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, 'hex');
  const b = Buffer.from(bHex, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

export async function claimInitialAdminPassword(password: string): Promise<{ ok: boolean; error?: string }> {
  if (isEnvPasswordConfigured()) {
    return { ok: false, error: 'Admin password is already managed by the ADMIN_PASSWORD environment variable.' };
  }
  if (isBlobMode()) {
    return { ok: false, error: 'Please set ADMIN_PASSWORD in your Vercel Environment Variables.' };
  }
  if (readLocalAdminConfig() !== null) {
    return { ok: false, error: 'Admin account is already initialized. Please sign in.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { ok: false, error: 'Password must be between 8 and 128 characters.' };
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = await scryptHash(password, salt);
  const config: LocalAdminConfig = {
    passwordHash,
    salt,
    claimedAt: new Date().toISOString(),
  };

  try {
    // Exclusive create flag prevents concurrent double-claim races.
    fs.writeFileSync(ADMIN_CONFIG_PATH, JSON.stringify(config, null, 2), { encoding: 'utf8', flag: 'wx' });
  } catch {
    return { ok: false, error: 'Admin account was already initialized.' };
  }
  return { ok: true };
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  if (!password || typeof password !== 'string') return false;

  if (isEnvPasswordConfigured()) {
    return timingSafeTextEqual(password, process.env.ADMIN_PASSWORD!.trim());
  }

  const localConfig = readLocalAdminConfig();
  if (!localConfig) return false;

  const candidateHash = await scryptHash(password, localConfig.salt);
  return timingSafeHexEqual(candidateHash, localConfig.passwordHash);
}

function signSessionToken(): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
      jti: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');

  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function parseCookies(headerValue: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!headerValue) return map;
  const parts = headerValue.split(';');
  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    try {
      map[key] = decodeURIComponent(val);
    } catch {
      map[key] = val;
    }
  }
  return map;
}

export function isRequestAuthenticated(req: Request): boolean {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    if (decoded.role !== 'admin') return false;
    if (typeof decoded.exp !== 'number' || decoded.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export function issueSessionCookie(res: Response): void {
  const token = signSessionToken();
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${SESSION_TTL_SECONDS}`
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0`
  );
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function checkLoginRateLimit(req: Request): { allowed: boolean; retryAfterSec?: number } {
  const ip = getClientIp(req);
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    return { allowed: true };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true };
}

export function recordLoginFailure(req: Request): void {
  const ip = getClientIp(req);
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(req: Request): void {
  loginAttempts.delete(getClientIp(req));
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  const customHeader = req.headers['x-requested-with'];
  if (typeof customHeader === 'string' && customHeader === 'BM-Apps') {
    return true;
  }
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || !origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!isRequestAuthenticated(req)) {
    res.status(401).json({ error: 'Administrator sign-in is required.' });
    return;
  }
  const mutating = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE';
  if (mutating && !isSameOriginOrCustomHeader(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  next();
}
