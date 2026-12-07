import { deleteCookie, getCookie, getRequestHeader, getRequestIP, setCookie } from '@tanstack/react-start/server';
import { zite } from 'zitejs/db';
import { ZiteError } from 'zitejs/start';

const COOKIE = 'bvl_session';
const SESSION_HOURS = 12;
// Cloudflare Workers caps PBKDF2 at 100,000 iterations.
const ITERATIONS = 100_000;
const MAX_FAILURES = 5;
const MAX_IP_FAILURES = 25;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;

// The editor carries this header on preview requests. Its cross-site frame
// needs a partitioned cookie; published pages keep the regular Lax cookie.
function sessionCookieOptions() {
  const inPreview = Boolean(getRequestHeader('x-zite-preview'));
  return {
    httpOnly: true,
    secure: true,
    sameSite: inPreview ? ('none' as const) : ('lax' as const),
    partitioned: inPreview,
    path: '/',
  };
}

function requestSessionToken() {
  return getRequestHeader('x-bvl-session') || getCookie(COOKIE);
}

export type SessionUser = {
  accountId: string;
  username: string;
  displayName: string;
  role: 'Admin' | 'Client';
  businessId: string | null;
  businessName: string | null;
};

export const first = (v: string | string[] | null | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v ?? undefined;

const enc = new TextEncoder();

function toB64(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s);
}
function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256),
  );
}

function safeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2_sha256$${ITERATIONS}$${toB64(salt)}$${toB64(hash)}`;
}

export async function verifyPassword(password: string, stored: string | undefined) {
  const parts = (stored ?? '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    // Burn equivalent time so unknown usernames are not distinguishable by timing.
    await derive(password, new Uint8Array(16), ITERATIONS);
    return false;
  }
  const hash = await derive(password, fromB64(parts[2]), Number(parts[1]));
  return safeEqual(hash, fromB64(parts[3]));
}

export async function sha256(value: string) {
  return toB64(await crypto.subtle.digest('SHA-256', enc.encode(value)));
}

export async function secretsEqual(a: string, b: string) {
  return safeEqual(fromB64(await sha256(a)), fromB64(await sha256(b)));
}

export function normalizeUsername(u: string) {
  return u.trim().toLowerCase();
}
export const USERNAME_RE = /^[a-z0-9._-]{3,40}$/;

export function assertPasswordPolicy(pw: string) {
  if (pw.length < 10 || pw.length > 128) {
    throw new ZiteError('BAD_REQUEST', 'Passwords must be 10–128 characters long.');
  }
}

export async function readSession(): Promise<SessionUser | null> {
  const token = requestSessionToken();
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const session = await zite.sessions.findOne({ filters: { tokenHash: await sha256(token) } });
  if (!session) return null;
  const end = async () => {
    await zite.sessions.delete({ id: session.id }).catch(() => {});
    return null;
  };
  if (!session.expiresAt || new Date(session.expiresAt).getTime() < Date.now()) return end();
  const account = await zite.accounts.findOne({ id: first(session.account) });
  if (!account || !account.active || (account.sessionVersion ?? 0) !== (session.sessionVersion ?? 0)) return end();
  const role = account.role === 'Admin' ? 'Admin' : 'Client';
  let businessId: string | null = null;
  let businessName: string | null = null;
  if (role === 'Client') {
    const business = await zite.businesses.findOne({ id: first(account.business) });
    if (!business || business.status === 'Archived') return end();
    businessId = business.id;
    businessName = business.name ?? '';
  }
  return {
    accountId: account.id,
    username: account.username ?? '',
    displayName: account.displayName || account.username || '',
    role,
    businessId,
    businessName,
  };
}

export async function requireUser() {
  const user = await readSession();
  if (!user) throw new ZiteError('UNAUTHORIZED', 'Please sign in again.');
  return user;
}
export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== 'Admin') throw new ZiteError('FORBIDDEN', 'Not allowed.');
  return user;
}
export async function requireClient() {
  const user = await requireUser();
  if (user.role !== 'Client' || !user.businessId) throw new ZiteError('FORBIDDEN', 'Not allowed.');
  return user as SessionUser & { businessId: string; businessName: string };
}

export async function createSession(accountId: string, sessionVersion: number) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const token = toB64(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await zite.sessions.create({
    record: {
      tokenHash: await sha256(token),
      account: accountId,
      sessionVersion,
      expiresAt: new Date(Date.now() + SESSION_HOURS * 3600 * 1000).toISOString(),
    },
  });
  setCookie(COOKIE, token, {
    ...sessionCookieOptions(),
    maxAge: SESSION_HOURS * 3600,
  });
  return token;
}

export async function destroySession() {
  const token = requestSessionToken();
  if (token) {
    const session = await zite.sessions.findOne({ filters: { tokenHash: await sha256(token) } });
    if (session) await zite.sessions.delete({ id: session.id }).catch(() => {});
  }
  deleteCookie(COOKIE, sessionCookieOptions());
}

function clientIp() {
  try {
    return getRequestIP({ xForwardedFor: true }) ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

async function throttleRow(key: string) {
  return zite.loginThrottle.findOne({ filters: { key } });
}

/** Throws when the username or the caller's network is temporarily locked. */
export async function assertNotThrottled(username: string) {
  const keys = [`u:${username}`, `ip:${clientIp()}`];
  for (const key of keys) {
    const row = await throttleRow(key);
    if (row?.lockedUntil && new Date(row.lockedUntil).getTime() > Date.now()) {
      throw new ZiteError('RATE_LIMITED', 'Too many failed sign-in attempts. Please wait 15 minutes and try again.');
    }
  }
}

export async function recordFailure(username: string) {
  const entries: Array<[string, number]> = [
    [`u:${username}`, MAX_FAILURES],
    [`ip:${clientIp()}`, MAX_IP_FAILURES],
  ];
  for (const [key, max] of entries) {
    const row = await throttleRow(key);
    const now = Date.now();
    const fresh = !row?.windowStart || now - new Date(row.windowStart).getTime() > WINDOW_MS;
    const failures = fresh ? 1 : (row?.failures ?? 0) + 1;
    const record = {
      key,
      failures,
      windowStart: fresh ? new Date(now).toISOString() : row!.windowStart!,
      lockedUntil: failures >= max ? new Date(now + LOCK_MS).toISOString() : null,
    };
    await zite.loginThrottle.bulkCreate({ records: [record], matchOn: ['key'] });
  }
}

export async function clearFailures(username: string) {
  const row = await throttleRow(`u:${username}`);
  if (row) await zite.loginThrottle.delete({ id: row.id });
}

export async function logChange(
  admin: SessionUser | string,
  entry: { summary: string; action: string; entity: string; records?: string[]; businessName?: string; revision?: number },
) {
  await zite.changeHistory.create({
    record: {
      summary: entry.summary.slice(0, 250),
      admin: typeof admin === 'string' ? admin : admin.username,
      action: entry.action,
      entity: entry.entity,
      affectedRecords: (entry.records ?? []).join(', '),
      businessName: entry.businessName ?? null,
      revision: entry.revision ?? null,
    },
  });
}
