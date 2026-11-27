import { createHmac, randomBytes } from 'crypto';
import type { AuthConfig } from '../config/auth.config';
import type { Clock } from '../services/clock';

// Shared implementations must atomically charge keys across all service instances and fail closed.
export interface LoginLimiter {
  readonly scope: 'local' | 'shared';
  consume(account: string, source: string): Promise<boolean>;
  reset?(account: string): Promise<void>;
}

export class LocalLoginLimiter implements LoginLimiter {
  readonly scope = 'local';
  private readonly secret = randomBytes(32);
  private readonly entries = new Map<string, { count: number; until: number }>();
  constructor(private readonly config: AuthConfig, private readonly clock: Clock) {
    if (config.environment === 'production') throw new Error('Local limiter is not a production control');
  }
  async consume(account: string, _source: string): Promise<boolean> {
    const now = this.clock.now().getTime();
    for (const [key, item] of this.entries) if (item.until <= now) this.entries.delete(key);
    // Rate limit strictly per account (DNI) to prevent shared-IP lockout (e.g. proxy, institutional NAT)
    const keys = ['account:' + account].map(value => createHmac('sha256', this.secret).update(value).digest('hex'));
    if (this.entries.size + keys.filter(key => !this.entries.has(key)).length > 10000) return false;
    let allowed = true;
    for (const key of keys) {
      const item = this.entries.get(key) ?? { count: 0, until: now + this.config.rateWindowSeconds * 1000 };
      item.count = Math.min(item.count + 1, this.config.rateMaxAttempts + 1);
      this.entries.set(key, item);
      if (item.count > this.config.rateMaxAttempts) allowed = false;
    }
    return allowed;
  }
  async reset(account: string): Promise<void> {
    const key = createHmac('sha256', this.secret).update('account:' + account).digest('hex');
    this.entries.delete(key);
  }
}

export function createLoginLimiter(config: AuthConfig, clock: Clock, shared?: LoginLimiter): LoginLimiter {
  if (config.rateMode === 'shared') {
    if (!shared || shared.scope !== 'shared') throw new Error('Shared login limiter provider required');
    return shared;
  }
  return new LocalLoginLimiter(config, clock);
}
