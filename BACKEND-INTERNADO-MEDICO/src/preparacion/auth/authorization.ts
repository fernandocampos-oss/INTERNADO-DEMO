import { AuthorizationContext, DenyByDefaultAuthorization } from '../services/authorization';

export class AuthAuthorization extends DenyByDefaultAuthorization {
  isAllowed(context: AuthorizationContext): boolean {
    if (context.actor && ['SUPERADMIN', 'ADMIN', 'UNIVERSIDAD', 'EXPERTO'].includes(context.actor.role) &&
      ['auth.me', 'auth.password-change', 'auth.logout'].includes(context.action)) return true;
    return super.isAllowed(context);
  }
}
