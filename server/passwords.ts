import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const cost = 131_072;
const blockSize = 8;
const parallelism = 1;

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, {
      N: cost,
      r: blockSize,
      p: parallelism,
      maxmem: 256 * 1024 * 1024,
    }, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
  });

}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return ['scrypt', cost, blockSize, parallelism, salt.toString('hex'), key.toString('hex')].join('$');
}

export async function verifyPassword(password: string, encoded?: string) {
  const match = encoded?.match(/^scrypt\$131072\$8\$1\$([0-9a-f]{32})\$([0-9a-f]{128})$/);
  const salt = match ? Buffer.from(match[1], 'hex') : Buffer.alloc(16);
  const key = await deriveKey(password, salt);
  return Boolean(match && timingSafeEqual(key, Buffer.from(match[2], 'hex')));
}
