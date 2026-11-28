'use strict';

const crypto = require('node:crypto');

const CIPHER = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const ENC_PREFIX = 'enc:v1:';
const WRAP_PREFIX = 'wrap:v1:';
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 };
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function isEncryptedString(val) {
  return typeof val === 'string' && val.startsWith(ENC_PREFIX);
}

function generateSaltBase64() {
  return crypto.randomBytes(SALT_BYTES).toString('base64');
}

function generateDek() {
  return crypto.randomBytes(KEY_BYTES);
}

function generateRecoveryKey() {
  const bytes = crypto.randomBytes(24);
  let chars = '';
  for (let i = 0; i < 24; i++) {
    chars += RECOVERY_ALPHABET[bytes[i] & 31];
  }
  const groups = [];
  for (let i = 0; i < 24; i += 4) {
    groups.push(chars.slice(i, i + 4));
  }
  return `SLAB-${groups.join('-')}`;
}

function normalizeRecoveryKey(input) {
  const cleaned = String(input ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const body = cleaned.startsWith('SLAB') && cleaned.length === 28 ? cleaned.slice(4) : cleaned;
  if (body.length !== 24) {
    throw new Error('Recovery Key must contain 24 characters.');
  }
  for (const ch of body) {
    if (!RECOVERY_ALPHABET.includes(ch)) {
      throw new Error('Recovery Key contains invalid characters.');
    }
  }
  return `SLAB-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}-${body.slice(12, 16)}-${body.slice(16, 20)}-${body.slice(20, 24)}`;
}

function deriveKey(secret, saltBase64) {
  const secretBuf = Buffer.from(String(secret), 'utf8');
  const saltBuf = Buffer.from(String(saltBase64), 'base64');
  return crypto.scryptSync(secretBuf, saltBuf, KEY_BYTES, SCRYPT_OPTS);
}

function encryptBytesWithKey(plainBuffer, keyBuffer, prefix) {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(CIPHER, keyBuffer, iv, { authTagLength: TAG_BYTES });
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${prefix}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptBytesWithKey(storedValue, keyBuffer, prefix) {
  if (typeof storedValue !== 'string' || !storedValue.startsWith(prefix)) {
    throw new Error('Invalid encrypted payload format.');
  }
  const payload = storedValue.slice(prefix.length);
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload.');
  }
  const [ivB64, tagB64, ctB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(ctB64, 'base64');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error('Invalid encrypted payload metadata.');
  }
  const decipher = crypto.createDecipheriv(CIPHER, keyBuffer, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function wrapDek(dekBuffer, kekBuffer) {
  return encryptBytesWithKey(dekBuffer, kekBuffer, WRAP_PREFIX);
}

function unwrapDek(wrappedStr, kekBuffer) {
  try {
    const dek = decryptBytesWithKey(wrappedStr, kekBuffer, WRAP_PREFIX);
    if (dek.length !== KEY_BYTES) {
      throw new Error('Invalid DEK length.');
    }
    return dek;
  } catch {
    throw new Error('Invalid credentials.');
  }
}

function encryptText(plainText, dekBuffer) {
  const buf = Buffer.from(String(plainText ?? ''), 'utf8');
  return encryptBytesWithKey(buf, dekBuffer, ENC_PREFIX);
}

function decryptText(storedValue, dekBuffer) {
  if (storedValue == null) return '';
  if (!isEncryptedString(storedValue)) {
    return String(storedValue);
  }
  return decryptBytesWithKey(storedValue, dekBuffer, ENC_PREFIX).toString('utf8');
}

module.exports = {
  isEncryptedString,
  generateSaltBase64,
  generateDek,
  generateRecoveryKey,
  normalizeRecoveryKey,
  deriveKey,
  wrapDek,
  unwrapDek,
  encryptText,
  decryptText,
};
