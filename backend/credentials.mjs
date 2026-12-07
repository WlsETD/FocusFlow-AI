import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const dummyHash = '00'.repeat(16) + ':' + '00'.repeat(64);

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, 64, options);
  return salt.toString('hex') + ':' + key.toString('hex');
}

export async function verifyPassword(password, stored = dummyHash) {
  const [salt, key] = stored.split(':').map(part => Buffer.from(part, 'hex'));
  const derived = await derive(password, salt, 64, options);
  return timingSafeEqual(derived, key);
}

export function sessionToken() {
  return randomBytes(32).toString('hex');
}

export function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}
