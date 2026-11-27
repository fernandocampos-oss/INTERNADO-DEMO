import type { EntityManager } from 'typeorm';
import { AuditEvent, shouldAudit } from '../services/audit';

// No writer/table in 1B. Future implementation must use this same transaction and never log credentials.
export type AuthAuditHook = (manager: EntityManager, event: AuditEvent) => Promise<void>;
export async function emitAuthAudit(manager: EntityManager, event: AuditEvent, hook?: AuthAuditHook): Promise<void> {
  if (shouldAudit(event.actor.role) && hook) await hook(manager, event);
}
