import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import type { EnvLookup } from '../../database';

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const KEY_ID_LENGTH = 8;
const FORMAT_VERSION = 'v1';
const KEY_PATTERN = /^[0-9a-f]{64}$/i;

// For Postgres, whose substring() returns the group.
export const STORED_KEY_ID_PATTERN = `^${FORMAT_VERSION}:([0-9a-f]{${KEY_ID_LENGTH}}):`;
export const STORED_PREFIX_LENGTH = storedPrefixOf(
  '0'.repeat(KEY_ID_LENGTH),
).length;

export enum DecryptionFailure {
  WrongKey = 'wrong key',
  UnknownFormat = 'unknown format',
  FailedAuthentication = 'failed authentication',
}

export class DecryptionError extends Error {
  constructor(
    readonly failure: DecryptionFailure,
    message: string,
  ) {
    super(message);
  }
}

export interface EncryptedValue {
  keyId: string;
  iv: Buffer;
  authTag: Buffer;
  ciphertext: Buffer;
}

// Each value names the key that sealed it, so a rotated key fails loudly instead of decrypting garbage.
export class DataCipher {
  readonly keyId: string;

  constructor(private readonly key: Buffer) {
    if (key.length !== KEY_BYTES) {
      throw new Error(`The data encryption key must be ${KEY_BYTES} bytes`);
    }
    this.keyId = identifyKey(key);
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    return serialise({
      keyId: this.keyId,
      iv,
      authTag: cipher.getAuthTag(),
      ciphertext,
    });
  }

  decrypt(storedValue: string): string {
    const encryptedValue = parse(storedValue);
    if (encryptedValue.keyId !== this.keyId) {
      throw new DecryptionError(
        DecryptionFailure.WrongKey,
        `Value was encrypted with key ${encryptedValue.keyId}, but the current key is ${this.keyId}`,
      );
    }
    try {
      return this.open(encryptedValue);
    } catch {
      throw new DecryptionError(
        DecryptionFailure.FailedAuthentication,
        'Value was changed after it was encrypted',
      );
    }
  }

  private open({ iv, authTag, ciphertext }: EncryptedValue): string {
    const decipher = createDecipheriv(ALGORITHM, this.key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  }
}

export function readDataEncryptionKey(env: EnvLookup): Buffer {
  const hexKey = env('DATA_ENCRYPTION_KEY');
  if (!hexKey || !KEY_PATTERN.test(hexKey)) {
    throw new Error(
      'DATA_ENCRYPTION_KEY must be 64 hex characters; see .env.example',
    );
  }
  return Buffer.from(hexKey, 'hex');
}

function identifyKey(key: Buffer): string {
  return createHash('sha256').update(key).digest('hex').slice(0, KEY_ID_LENGTH);
}

export function storedPrefixOf(keyId: string): string {
  return `${FORMAT_VERSION}:${keyId}:`;
}

function serialise({ keyId, iv, authTag, ciphertext }: EncryptedValue): string {
  return [
    FORMAT_VERSION,
    keyId,
    iv.toString('base64'),
    authTag.toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
}

function parse(storedValue: string): EncryptedValue {
  const [version, keyId, iv, authTag, ciphertext] = storedValue.split(':');
  if (version !== FORMAT_VERSION || !keyId || !iv || !authTag || !ciphertext) {
    throw new DecryptionError(
      DecryptionFailure.UnknownFormat,
      'Not a value produced by DataCipher',
    );
  }
  return {
    keyId,
    iv: Buffer.from(iv, 'base64'),
    authTag: Buffer.from(authTag, 'base64'),
    ciphertext: Buffer.from(ciphertext, 'base64'),
  };
}
