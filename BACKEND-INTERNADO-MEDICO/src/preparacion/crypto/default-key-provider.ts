import * as crypto from 'crypto';
import { KeyPurpose, KeyReference, SymmetricKeyProvider } from './crypto.types';

const DEFAULT_SECRET = 'essalud-internado-medico-default-encryption-secret-2026';

/**
 * Symmetric key provider for development, QA, and environments where an external
 * HSM / Key Custodian is not yet configured.
 *
 * Derives a deterministic 32-byte (256-bit) AES key per purpose and version using
 * SHA-256 from an environment variable (PREPARACION_CRYPTO_KEY) or a default fallback.
 */
export class DefaultKeyProvider implements SymmetricKeyProvider {
  private readonly secret: string;

  constructor(secret?: string) {
    this.secret = secret || process.env.PREPARACION_CRYPTO_KEY || DEFAULT_SECRET;
  }

  async current(purpose: KeyPurpose): Promise<KeyReference> {
    return {
      purpose,
      version: '1',
      keyId: `default-${purpose.toLowerCase()}-v1`,
      reference: 'local-default',
    };
  }

  async resolve(purpose: KeyPurpose, version: string): Promise<KeyReference> {
    return {
      purpose,
      version,
      keyId: `default-${purpose.toLowerCase()}-v${version}`,
      reference: 'local-default',
    };
  }

  async getKeyMaterial(purpose: KeyPurpose, version: string): Promise<Buffer> {
    return crypto
      .createHash('sha256')
      .update(`${this.secret}:${purpose}:${version}`)
      .digest();
  }
}