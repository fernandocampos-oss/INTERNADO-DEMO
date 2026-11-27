import { randomBytes } from 'crypto';
import * as bcrypt from 'bcryptjs';
import type { AuthConfig } from '../config/auth.config';
import type { Clock } from '../services/clock';
import { ApiError } from '../http/api-error';

export class PasswordService {
  constructor(private readonly config: AuthConfig, private readonly clock: Clock) {}

  validInput(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0 && !value.includes('\0') && Buffer.byteLength(value, 'utf8') <= 72;
  }

  validateNew(value: unknown): asserts value is string {
    if (!this.validInput(value) || Array.from(value).length < this.config.minimumPasswordLength) {
      throw new ApiError(422, 'PASSWORD_POLICY', 'Password does not meet the configured length policy');
    }
  }

  async hash(value: string): Promise<string> {
    this.validateNew(value);
    return bcrypt.hash(value, this.config.bcryptCost);
  }

  async verify(value: string, hash: string): Promise<boolean> {
    if (!this.validInput(value) || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash)) return false;
    const cost = bcrypt.getRounds(hash);
    if (cost < (this.config.environment === 'test' ? 4 : 10) || cost > 15) return false;
    return bcrypt.compare(value, hash);
  }

  // Future authorized create/reset command persists only hash/expiry; plaintext is returned once in memory.
  async generateTemporary(): Promise<{ plaintext: string; hash: string; expiresAt: Date }> {
    const plaintext = randomBytes(48).toString('base64url');
    const hash = await this.hash(plaintext);
    return { plaintext, hash, expiresAt: new Date(this.clock.now().getTime() + this.config.temporaryTtlSeconds * 1000) };
  }
}
