// ============================================================================
// AES-256-GCM encryption for WalletConnect session topics at rest.
// ============================================================================

import {
    createCipheriv,
    createDecipheriv,
    randomBytes,
    scryptSync,
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const SALT_LENGTH = 32;
const KEY_LENGTH = 32;

const deriveKey = (password: string, salt: Buffer): Buffer =>
    scryptSync(password, salt, KEY_LENGTH) as Buffer;

export const encrypt = (plaintext: string, password: string): string => {
    const salt = randomBytes(SALT_LENGTH);
    const key = deriveKey(password, salt);
    const iv = randomBytes(IV_LENGTH);

    const cipher = createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([
        cipher.update(plaintext, 'utf8'),
        cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    // Format: salt:iv:tag:ciphertext (all hex-encoded)
    return [
        salt.toString('hex'),
        iv.toString('hex'),
        tag.toString('hex'),
        encrypted.toString('hex'),
    ].join(':');
};

export const decrypt = (encoded: string, password: string): string => {
    const [saltHex, ivHex, tagHex, ciphertextHex] = encoded.split(':');
    if (!saltHex || !ivHex || !tagHex || !ciphertextHex) {
        throw new Error('Invalid encrypted data format');
    }

    const salt = Buffer.from(saltHex, 'hex');
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const ciphertext = Buffer.from(ciphertextHex, 'hex');

    const key = deriveKey(password, salt);
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);

    return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
    ]).toString('utf8');
};
