import { createHash, randomBytes, randomUUID } from 'crypto';
import type { DataSource, EntityManager } from 'typeorm';
import type { AuthConfig } from '../config/auth.config';
import type { Clock } from '../services/clock';
import type { ActorRole } from '../services/authorization';
import { ApiError } from '../http/api-error';
import { PasswordService } from './passwords';
import { AuthAuditHook, emitAuthAudit } from './audit-hook';
import { disableUniversityAccounts, universityClosure, UniversityClosure } from './university-access';

interface UserRow {
  id: string; dni: string; nombres: string; apellidos: string; rol_codigo: ActorRole; habilitado: boolean;
}
interface CredentialRow {
  password_hash: string; must_change_password: boolean; credential_version: string; temporary_expires_at: Date | null;
}
export interface SessionIdentity {
  user: UserRow;
  sessionId: string;
  type: 'NORMAL' | 'CAMBIO_PASSWORD';
}
interface SessionRow extends UserRow, CredentialRow {
  session_id: string; tipo: 'NORMAL' | 'CAMBIO_PASSWORD'; session_version: string; expires_at: Date; revoked_at: Date | null;
}
const invalidCredentials = () => new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
const invalidSession = () => new ApiError(401, 'UNAUTHENTICATED', 'Valid session required');
const closedAccess = (closure: UniversityClosure) => new ApiError(403, 'UNIVERSITY_ACCESS_CLOSED',
  `${closure.motivo === 'ENTREGA_COMPLETA' ? 'La entrega de preguntas ha concluido.' : 'La recepción de preguntas ha finalizado.'} Se recibieron ${closure.recibidas} de ${closure.esperadas} preguntas. Su acceso ha sido cerrado.`, closure);

export function sessionDigest(token: string): Buffer | undefined {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
  return createHash('sha256').update(token, 'ascii').digest();
}
export function profile(user: UserRow) {
  return { id: user.id, dni: user.dni, nombres: user.nombres, apellidos: user.apellidos, rol: user.rol_codigo };
}

export class AuthService {
  private constructor(
    private readonly source: DataSource, readonly passwords: PasswordService, readonly config: AuthConfig,
    private readonly clock: Clock, private readonly dummyHash: string, private readonly audit?: AuthAuditHook
  ) {}

  static async create(source: DataSource, config: AuthConfig, clock: Clock, audit?: AuthAuditHook): Promise<AuthService> {
    const passwords = new PasswordService(config, clock);
    const dummyHash = await passwords.hash(randomBytes(48).toString('base64url'));
    const service = new AuthService(source, passwords, config, clock, dummyHash, audit);
    if (config.environment !== 'test') {
      void service.sweepUniversityClosures().catch(() => { /* Se reintentará en el siguiente ciclo. */ });
      setInterval(() => {
        void service.sweepUniversityClosures().catch(() => { /* Se reintentará en el siguiente ciclo. */ });
      }, 30000).unref();
    }
    return service;
  }

  private async sweepUniversityClosures(): Promise<void> {
    const users: Array<{ id: string }> = await this.source.query(
      `SELECT u.id FROM preparacion.usuario_aplicacion u
       WHERE u.rol_codigo='UNIVERSIDAD' AND u.habilitado=true`);
    for (const user of users) {
      await this.source.transaction(async manager => {
        const closure = await universityClosure(manager, user.id, this.clock.now());
        if (closure) await disableUniversityAccounts(manager, user.id, this.clock.now());
      });
    }
  }

  private async event(manager: EntityManager, user: UserRow, action: string, requestId: string): Promise<void> {
    await emitAuthAudit(manager, { actor: { id: user.id, role: user.rol_codigo }, action, requestId,
      occurredAt: this.clock.now(), outcome: 'SUCCESS' }, this.audit);
  }

  async login(dni: string, password: string, requestId: string) {
    const result = await this.source.transaction(async manager => {
      const users: UserRow[] = await manager.query(
        'SELECT id,dni,nombres,apellidos,rol_codigo,habilitado FROM preparacion.usuario_aplicacion WHERE dni=$1 FOR UPDATE', [dni]);
      const user = users[0];
      const identities: CredentialRow[] = user ? await manager.query(
        'SELECT password_hash,must_change_password,credential_version,temporary_expires_at FROM preparacion.identidad_usuario WHERE usuario_id=$1 FOR UPDATE', [user.id]) : [];
      const identity = identities[0];
      const valid = await this.passwords.verify(password, identity?.password_hash ?? this.dummyHash);
      const now = this.clock.now();
      if (!valid || !user || !identity || (identity.must_change_password &&
        (!identity.temporary_expires_at || identity.temporary_expires_at <= now))) throw invalidCredentials();
      if (user.rol_codigo === 'UNIVERSIDAD') {
        const closure = await universityClosure(manager, user.id, now);
        if (closure) {
          if (user.habilitado) await disableUniversityAccounts(manager, user.id, now);
          return { closure };
        }
      }
      if (!user.habilitado) throw invalidCredentials();
      const type = identity.must_change_password ? 'CAMBIO_PASSWORD' : 'NORMAL';
      const ttl = type === 'NORMAL' ? this.config.normalTtlSeconds : this.config.challengeTtlSeconds;
      const expiresAt = new Date(Math.min(now.getTime() + ttl * 1000,
        type === 'CAMBIO_PASSWORD' ? identity.temporary_expires_at!.getTime() : Infinity));
      const token = randomBytes(32).toString('base64url');
      await manager.query('INSERT INTO preparacion.sesion_usuario(id,usuario_id,token_digest,tipo,credential_version,expires_at,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [randomUUID(), user.id, sessionDigest(token), type, identity.credential_version, expiresAt, now]);
      await this.event(manager, user, 'auth.login', requestId);
      return { token, expiresAt, maxAge: expiresAt.getTime() - now.getTime(),
        data: identity.must_change_password ? { mustChangePassword: true } : { ...profile(user), mustChangePassword: false } };
    });
    if (result.closure) throw closedAccess(result.closure);
    return result;
  }

  private async row(manager: EntityManager, token: string, lock: boolean): Promise<SessionRow | undefined> {
    const digest = sessionDigest(token);
    if (!digest) return undefined;
    if (lock) {
      const ids = await manager.query('SELECT usuario_id FROM preparacion.sesion_usuario WHERE token_digest=$1', [digest]);
      if (!ids.length) return undefined;
      // All auth mutations lock user first, then credential/session. Future disable/reset must keep this order.
      await manager.query('SELECT id FROM preparacion.usuario_aplicacion WHERE id=$1 FOR UPDATE', [ids[0].usuario_id]);
    }
    const rows = await manager.query(
      'SELECT u.id,u.dni,u.nombres,u.apellidos,u.rol_codigo,u.habilitado,i.password_hash,i.must_change_password,i.credential_version,i.temporary_expires_at,' +
      's.id AS session_id,s.tipo,s.credential_version AS session_version,s.expires_at,s.revoked_at ' +
      'FROM preparacion.sesion_usuario s JOIN preparacion.usuario_aplicacion u ON u.id=s.usuario_id ' +
      'JOIN preparacion.identidad_usuario i ON i.usuario_id=u.id WHERE s.token_digest=$1' + (lock ? ' FOR UPDATE OF i,s' : ''), [digest]);
    return rows[0];
  }

  private validate(row: SessionRow | undefined): SessionRow {
    const now = this.clock.now();
    if (!row || !row.habilitado || row.revoked_at || row.expires_at <= now || row.session_version !== row.credential_version ||
      (row.tipo === 'NORMAL' && row.must_change_password) ||
      (row.tipo === 'CAMBIO_PASSWORD' && (!row.must_change_password || !row.temporary_expires_at || row.temporary_expires_at <= now))) {
      throw invalidSession();
    }
    return row;
  }

  async resolveInTransaction(manager: EntityManager, token: string): Promise<SessionIdentity> {
    const row = this.validate(await this.row(manager, token, true));
    return { user: { id: row.id, dni: row.dni, nombres: row.nombres, apellidos: row.apellidos,
      rol_codigo: row.rol_codigo, habilitado: row.habilitado }, sessionId: row.session_id, type: row.tipo };
  }

  async resolve(token: string): Promise<SessionIdentity> {
    const result = await this.source.transaction(async manager => {
      const row = await this.row(manager, token, false);
      if (row?.rol_codigo === 'UNIVERSIDAD' && row.expires_at > this.clock.now() &&
        row.session_version === row.credential_version) {
        const closure = await universityClosure(manager, row.id, this.clock.now());
        if (closure) {
          if (row.habilitado) await disableUniversityAccounts(manager, row.id, this.clock.now());
          return { closure };
        }
      }
      const validRow = this.validate(row);
      return { identity: { user: { id: validRow.id, dni: validRow.dni, nombres: validRow.nombres, apellidos: validRow.apellidos,
        rol_codigo: validRow.rol_codigo, habilitado: validRow.habilitado }, sessionId: validRow.session_id, type: validRow.tipo } as SessionIdentity };
    });
    if (result.closure) throw closedAccess(result.closure);
    return result.identity!;
  }

  async changePassword(token: string, actual: string, nueva: string, requestId: string): Promise<void> {
    this.passwords.validateNew(nueva);
    await this.source.transaction(async manager => {
      const row = this.validate(await this.row(manager, token, true));
      if (!await this.passwords.verify(actual, row.password_hash)) throw invalidCredentials();
      if (await this.passwords.verify(nueva, row.password_hash)) {
        throw new ApiError(422, 'PASSWORD_REUSED', 'New password must differ from the current password');
      }
      const hash = await this.passwords.hash(nueva);
      // Recheck expiration after expensive hash work, before committing any change.
      this.validate(row);
      const now = this.clock.now();
      await manager.query('UPDATE preparacion.identidad_usuario SET password_hash=$1,must_change_password=false,' +
        'credential_version=credential_version+1,temporary_expires_at=NULL,password_changed_at=$2,updated_at=$2,row_version=row_version+1 WHERE usuario_id=$3',
        [hash, now, row.id]);
      await manager.query('UPDATE preparacion.sesion_usuario SET revoked_at=$1 WHERE usuario_id=$2 AND revoked_at IS NULL', [now, row.id]);
      await this.event(manager, row, 'auth.password-change', requestId);
    });
  }

  async logout(token: string, requestId: string): Promise<void> {
    await this.source.transaction(async manager => {
      const row = await this.row(manager, token, true);
      if (!row || row.revoked_at) return;
      await manager.query('UPDATE preparacion.sesion_usuario SET revoked_at=$1 WHERE id=$2', [this.clock.now(), row.session_id]);
      await this.event(manager, row, 'auth.logout', requestId);
    });
  }
}
