import * as crypto from 'crypto';
import { ApiError } from '../http/errors';
import {
  KeyPurpose,
  KeyReference,
  ProtectedContent,
  ProtectedContentService,
  ProtectionContext,
  SymmetricKeyProvider,
} from './crypto.types';

export const CURRENT_CRYPTO_VERSION = 'AES-256-GCM-V1';

/**
 * Application-level authenticated encryption service.
 * Enforces AES-256-GCM encryption with Additional Authenticated Data (AAD)
 * bound to the exact process, question version, field, and cryptographic purpose.
 *
 * Guarantees that ciphertext cannot be transposed or reused in another question,
 * field, or process.
 */
export class CryptoService implements ProtectedContentService {
  constructor(private readonly keyProvider: SymmetricKeyProvider) {}

  private buildAad(context: ProtectionContext): Buffer {
    return Buffer.from(
      `${context.processId}:${context.questionVersionId}:${context.field}:${context.purpose}`,
      'utf8',
    );
  }

  async protect(plaintext: string, context: ProtectionContext): Promise<ProtectedContent> {
    const keyRef = await this.keyProvider.current(context.purpose);
    const keyMaterial = await this.keyProvider.getKeyMaterial(context.purpose, keyRef.version);

    if (!Buffer.isBuffer(keyMaterial) || keyMaterial.length !== 32) {
      throw new ApiError(500, 'CRYPTO_ERROR', 'Invalid cryptographic key length for AES-256');
    }

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', keyMaterial, iv);
    const aad = this.buildAad(context);
    cipher.setAAD(aad);

    const plaintextBuf = Buffer.from(plaintext, 'utf8');
    const ciphertextBuf = Buffer.concat([cipher.update(plaintextBuf), cipher.final()]);
    const tag = cipher.getAuthTag();

    // Packed envelope: IV (12 bytes) + Tag (16 bytes) + Ciphertext (N bytes)
    const packed = Buffer.concat([iv, tag, ciphertextBuf]);

    // SHA-256 digest of plaintext for integrity / deduplication verification
    const digest = crypto.createHash('sha256').update(plaintextBuf).digest();

    return {
      ciphertext: packed,
      digest,
      keyId: keyRef.keyId,
      keyVersion: keyRef.version,
      cryptoVersion: CURRENT_CRYPTO_VERSION,
    };
  }

  async reveal(content: ProtectedContent, context: ProtectionContext): Promise<string> {
    if (content.cryptoVersion !== CURRENT_CRYPTO_VERSION) {
      throw new ApiError(
        500,
        'CRYPTO_UNSUPPORTED_VERSION',
        `Unsupported crypto version: ${content.cryptoVersion}`,
      );
    }

    const packed = Buffer.isBuffer(content.ciphertext)
      ? content.ciphertext
      : Buffer.from(content.ciphertext);

    if (packed.length < 28) {
      // 12 (IV) + 16 (Tag) = 28 minimum bytes
      throw new ApiError(500, 'CRYPTO_ERROR', 'Invalid ciphertext payload structure');
    }

    const iv = packed.subarray(0, 12);
    const tag = packed.subarray(12, 28);
    const ciphertext = packed.subarray(28);

    const keyMaterial = await this.keyProvider.getKeyMaterial(context.purpose, content.keyVersion);

    if (!Buffer.isBuffer(keyMaterial) || keyMaterial.length !== 32) {
      throw new ApiError(500, 'CRYPTO_ERROR', 'Invalid cryptographic key length for AES-256');
    }

    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', keyMaterial, iv);
      const aad = this.buildAad(context);
      decipher.setAAD(aad);
      decipher.setAuthTag(tag);

      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

      // Check digest if provided
      if (content.digest && content.digest.length === 32) {
        const expectedDigest = Buffer.isBuffer(content.digest)
          ? content.digest
          : Buffer.from(content.digest);
        const actualDigest = crypto.createHash('sha256').update(decrypted).digest();
        if (!actualDigest.equals(expectedDigest)) {
          throw new ApiError(500, 'CRYPTO_ERROR', 'Decrypted content digest mismatch');
        }
      }

      return decrypted.toString('utf8');
    } catch (err: any) {
      if (err instanceof ApiError) {
        throw err;
      }
      // Never leak key material, tag or raw errors containing plaintext
      throw new ApiError(500, 'CRYPTO_ERROR', 'Failed to decrypt authenticated payload');
    }
  }
}
