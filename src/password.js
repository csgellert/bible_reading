// Werkzeug-kompatibilis jelszó hash: scrypt:N:r:p$salt$hex
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const derive = (password, salt, N, r, p) =>
  scryptSync(password, salt, 64, { N, r, p, maxmem: 132 * N * r * p });

export function checkPassword(hash, password) {
  const [method, salt, hex] = hash.split('$');
  const [name, N, r, p] = method.split(':');
  if (name !== 'scrypt' || !hex) return false;
  const expected = Buffer.from(hex, 'hex');
  const actual = derive(password, salt, +N, +r, +p);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function hashPassword(password) {
  const salt = randomBytes(8).toString('hex');
  return `scrypt:32768:8:1$${salt}$${derive(password, salt, 32768, 8, 1).toString('hex')}`;
}
