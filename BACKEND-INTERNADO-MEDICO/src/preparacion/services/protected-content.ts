export type KeyPurpose = 'QUESTION_CONTENT' | 'CORRECT_ANSWER';

export interface KeyReference {
  purpose: KeyPurpose;
  version: string;
  reference: string;
}

// References may represent non-exportable keys in a future external custodian.
// No provider, key material, algorithm or key persistence is implemented here.
export interface KeyProvider {
  current(purpose: KeyPurpose): Promise<KeyReference>;
  resolve(purpose: KeyPurpose, version: string): Promise<KeyReference>;
}

export interface ProtectionContext {
  processId: string;
  questionVersionId: string;
  field: string;
  purpose: KeyPurpose;
}

export interface ProtectedContent {
  ciphertext: Uint8Array;
  keyVersion: string;
  formatVersion: string;
}

// Authorization precedes reveal. These contracts provide no encryption implementation.
export interface ProtectedContentService {
  protect(plaintext: string, context: ProtectionContext): Promise<ProtectedContent>;
  reveal(content: ProtectedContent, context: ProtectionContext): Promise<string>;
}
