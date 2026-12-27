// Aláírt session süti a Flask (itsdangerous) formátumában, így a korábbi szerver által
// kiadott sütik ugyanazzal a SECRET_KEY-jel és domainnel érvényesek maradnak.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { inflateSync } from 'node:zlib';

const COOKIE = 'session';
const MAX_AGE = 31 * 24 * 60 * 60;

const b64 = (data) => Buffer.from(data).toString('base64url');
const hmac = (key, data) => createHmac('sha1', key).update(data).digest();
const sign = (secret, value) => hmac(hmac(secret, 'cookie-session'), value);

// A Flask a tuple-öket {" t": [...]} alakban tárolja (a flash üzenetek ilyenek).
const untag = (item) => (item && !Array.isArray(item) && item[' t'] ? item[' t'] : item);

export function decodeSession(token, secret, now = Date.now() / 1000) {
  try {
    const sigAt = token.lastIndexOf('.');
    const value = token.slice(0, sigAt);
    const given = Buffer.from(token.slice(sigAt + 1), 'base64url');
    const expected = sign(secret, value);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return {};

    const tsAt = value.lastIndexOf('.');
    const issued = Buffer.from(value.slice(tsAt + 1), 'base64url').readUIntBE(0, 4);
    if (now - issued > MAX_AGE) return {};

    const payload = value.slice(0, tsAt);
    const json = payload.startsWith('.')
      ? inflateSync(Buffer.from(payload.slice(1), 'base64url'))
      : Buffer.from(payload, 'base64url');
    const data = JSON.parse(json.toString('utf8'));
    if (data._flashes) data._flashes = data._flashes.map(untag);
    return data;
  } catch {
    return {};
  }
}

export function encodeSession(data, secret, now = Date.now() / 1000) {
  const out = { ...data };
  if (out._flashes) out._flashes = out._flashes.map((f) => ({ ' t': f }));
  const ts = Buffer.alloc(4);
  ts.writeUInt32BE(Math.floor(now));
  const value = `${b64(JSON.stringify(out))}.${b64(ts)}`;
  return `${value}.${b64(sign(secret, value))}`;
}

export function readCookie(header) {
  return header?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
}

/** Hono middleware: c.get('session') egy módosítható objektum, a válasznál mentjük. */
export async function sessionMiddleware(c, next) {
  const secret = c.env.SECRET_KEY;
  if (!secret) return c.text('Hiányzó beállítás: SECRET_KEY', 500);

  const token = readCookie(c.req.header('cookie'));
  const session = token ? decodeSession(token, secret) : {};
  const before = JSON.stringify(session);
  c.set('session', session);
  await next();

  const secure = new URL(c.req.url).protocol === 'https:' ? '; Secure' : '';
  const attrs = `; HttpOnly; Path=/; SameSite=Lax${secure}`;
  const empty = Object.keys(session).length === 0;
  c.res.headers.append('Vary', 'Cookie');
  if (empty) {
    if (token) c.res.headers.append('Set-Cookie', `${COOKIE}=; Max-Age=0${attrs}`);
  } else if (session._permanent || JSON.stringify(session) !== before) {
    const life = session._permanent ? `; Max-Age=${MAX_AGE}` : '';
    c.res.headers.append('Set-Cookie', `${COOKIE}=${encodeSession(session, secret)}${life}${attrs}`);
  }
}

export function flash(c, message, category) {
  (c.get('session')._flashes ??= []).push([category, message]);
}

export function takeFlashes(c) {
  const session = c.get('session');
  const flashes = session._flashes ?? [];
  delete session._flashes;
  return flashes;
}
