import { ApiError } from '../http/errors';
import { KeyPurpose, KeyReference, SymmetricKeyProvider } from './crypto.types';

/**
 * Default production fail-closed key provider.
 * The institutional algorithm, external custodian, and hardware security module
 * are pending institutional decisions. In the absence of an explicitly configured
 * provider, all cryptographic operations fail closed to prevent plaintext persistence.
 */
export class FailClosedKeyProvider implements SymmetricKeyProvider {
  async current(purpose: KeyPurpose): Promise<KeyReference> {
    throw new ApiError(
      500,
      'CRYPTO_UNAVAILABLE',
      'Institutional cryptographic key provider is not configured. Production requires an external key custodian.',
    );
  }

  async resolve(purpose: KeyPurpose, version: string): Promise<KeyReference> {
    throw new ApiError(
      500,
      'CRYPTO_UNAVAILABLE',
      'Institutional cryptographic key provider is not configured. Production requires an external key custodian.',
    );
  }

  async getKeyMaterial(purpose: KeyPurpose, version: string): Promise<Buffer> {
    throw new ApiError(
      500,
      'CRYPTO_UNAVAILABLE',
      'Institutional cryptographic key provider is not configured. Production requires an external key custodian.',
    );
  }
}
