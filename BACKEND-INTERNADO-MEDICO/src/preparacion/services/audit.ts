import type { AuthenticatedActor } from './authorization';

export function shouldAudit(actorRole: unknown): boolean {
  if (actorRole === 'SUPERADMIN') return false;
  if (actorRole === 'ADMIN' || actorRole === 'UNIVERSIDAD' || actorRole === 'EXPERTO') return true;
  // Invalid roles must not become an unauthenticated audit-exclusion bypass.
  throw new Error('Invalid audit actor role');
}

export interface AuditEvent {
  actor: AuthenticatedActor;
  action: string;
  resourceId?: string;
  resourceType?: string;
  processId?: string;
  requestId: string;
  occurredAt: Date;
  outcome: 'SUCCESS' | 'DENIED' | 'FAILED';
}

// Future persistence must call shouldAudit with the authenticated role. No writer yet.
export interface AuditWriter {
  record(event: AuditEvent): Promise<void>;
}
