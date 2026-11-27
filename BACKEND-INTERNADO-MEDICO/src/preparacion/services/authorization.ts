export type ActorRole = 'SUPERADMIN' | 'ADMIN' | 'UNIVERSIDAD' | 'EXPERTO';

// Future authentication resolves this from a verified server session, never request payloads.
export interface AuthenticatedActor {
  id: string;
  role: ActorRole;
}

export interface AuthorizationContext {
  actor?: AuthenticatedActor;
  action: string;
  resource?: { type: string; id?: string; processId?: string; universityId?: string };
}

export interface AuthorizationService {
  isAllowed(context: AuthorizationContext): boolean;
}

// No business permissions are configured in phase 0, including for SUPERADMIN.
export class DenyByDefaultAuthorization implements AuthorizationService {
  isAllowed(_context: AuthorizationContext): boolean {
    return false;
  }
}
