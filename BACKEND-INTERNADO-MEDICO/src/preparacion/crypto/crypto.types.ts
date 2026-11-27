export type KeyPurpose = 'QUESTION_CONTENT' | 'CORRECT_ANSWER';

export interface KeyReference {
  purpose: KeyPurpose;
  version: string;
  keyId: string;
  reference: string;
}

export interface KeyProvider {
  current(purpose: KeyPurpose): Promise<KeyReference>;
  resolve(purpose: KeyPurpose, version: string): Promise<KeyReference>;
}

export interface SymmetricKeyProvider extends KeyProvider {
  getKeyMaterial(purpose: KeyPurpose, version: string): Promise<Buffer>;
}

export interface ProtectionContext {
  processId: string;
  questionVersionId: string;
  field: string;
  purpose: KeyPurpose;
}

export interface ProtectedContent {
  ciphertext: Uint8Array;
  digest: Uint8Array;
  keyId: string;
  keyVersion: string;
  cryptoVersion: string;
}

export interface ProtectedContentService {
  protect(plaintext: string, context: ProtectionContext): Promise<ProtectedContent>;
  reveal(content: ProtectedContent, context: ProtectionContext): Promise<string>;
}