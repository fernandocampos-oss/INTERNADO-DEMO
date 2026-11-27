import { randomUUID } from 'crypto';
import type { DataSource, EntityManager } from 'typeorm';
import { AuthService, SessionIdentity } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import { persistAudit } from '../services/audit-persistence';

type Role = SessionIdentity['user']['rol_codigo'];
interface User {
  id: string; dni: string; nombres: string; apellidos: string; rol_codigo: Role; habilitado: boolean;
  cargo: string | null; telefono: string | null; correo_institucional: string | null; row_version: string;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export interface UserInput { dni?: string; nombres?: string; apellidos?: string; rol?: Role; cargo?: string | null;
  telefono?: string | null; correoInstitucional?: string | null; enabled?: boolean; motivo?: string; universidadId?: string | null; }
const notFound = () => new ApiError(404, 'NOT_FOUND', 'User not found');
const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Action not allowed');
export function administrable(actor: Role, target: Role): boolean {
  return (actor === 'SUPERADMIN' && ['ADMIN', 'UNIVERSIDAD', 'EXPERTO'].includes(target)) ||
    (actor === 'ADMIN' && ['UNIVERSIDAD', 'EXPERTO'].includes(target));
}
export function userDto(user: User, universidadId?: string | null) {
  return { id: user.id, dni: user.dni, nombres: user.nombres, apellidos: user.apellidos, rol: user.rol_codigo,
    habilitado: user.habilitado, cargo: user.cargo, telefono: user.telefono, correoInstitucional: user.correo_institucional,
    ...(universidadId ? { universidadId } : {}),
    revision: user.row_version };
}

export class UsersService {
  constructor(private readonly source: DataSource, private readonly auth: AuthService, private readonly clock: Clock,
    private readonly audit: typeof persistAudit = persistAudit) {}

  private async execute<T>(token: string, targetId: string | undefined, action: string, requestId: string,
    work: (manager: EntityManager, actor: SessionIdentity) => Promise<{ data: T; resourceId?: string }>): Promise<T> {
    const initial = await this.auth.resolve(token);
    if (initial.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    const event = (actor: SessionIdentity, outcome: AuditEvent['outcome'], resourceId?: string): AuditEvent => ({
      actor: { id: actor.user.id, role: actor.user.rol_codigo }, action, outcome, requestId, resourceId,
      occurredAt: this.clock.now(),
    });
    try {
      return await this.source.transaction(async manager => {
        // Stable lock order across administrator, target, own profile, disable and reset.
        await manager.query('SELECT id FROM preparacion.usuario_aplicacion WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',
          [[initial.user.id, ...(targetId ? [targetId] : [])]]);
        const actor = await this.auth.resolveInTransaction(manager, token);
        if (actor.type !== 'NORMAL') throw forbidden();
        const result = await work(manager, actor);
        await this.audit(manager, event(actor, 'SUCCESS', result.resourceId));
        return result.data;
      });
    } catch (error) {
      const mapped = (error as { code?: string }).code === '23505' ? new ApiError(409, 'DUPLICATE_USER', 'User already exists') : error;
      // Revalidate actor after rollback. No audit attribution to unverified/expired identities.
      if (mapped instanceof ApiError && !['UNAUTHENTICATED', 'PASSWORD_CHANGE_REQUIRED'].includes(mapped.code)) {
        await this.source.transaction(async manager => {
          const actor = await this.auth.resolveInTransaction(manager, token);
          await this.audit(manager, event(actor, mapped.status === 403 || mapped.status === 404 ? 'DENIED' : 'FAILED'));
        });
      }
      throw mapped;
    }
  }

  private managerOnly(actor: SessionIdentity): void {
    if (!['SUPERADMIN', 'ADMIN'].includes(actor.user.rol_codigo)) throw forbidden();
  }
  private async target(manager: EntityManager, actor: SessionIdentity, id: string, self = false): Promise<User> {
    const rows: User[] = await manager.query('SELECT * FROM preparacion.usuario_aplicacion WHERE id=$1', [id]);
    if (!rows[0] || !(administrable(actor.user.rol_codigo, rows[0].rol_codigo) || (self && actor.user.id === id))) throw notFound();
    return rows[0];
  }
  private revision(user: User, revision: string): void {
    if (user.row_version !== revision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
  }

  list(token: string, requestId: string, limit: number, cursor?: string, role?: string, enabled?: boolean) {
    return this.execute(token, undefined, 'users.list', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const roles = actor.user.rol_codigo === 'SUPERADMIN' ? ['ADMIN', 'UNIVERSIDAD', 'EXPERTO'] : ['UNIVERSIDAD', 'EXPERTO'];
      const rows: User[] = await manager.query('SELECT * FROM preparacion.usuario_aplicacion WHERE rol_codigo=ANY($1::text[]) ' +
        'AND ($2::uuid IS NULL OR id>$2) AND ($3::text IS NULL OR rol_codigo=$3) AND ($4::boolean IS NULL OR habilitado=$4) ORDER BY id LIMIT $5',
        [roles, cursor ?? null, role ?? null, enabled ?? null, limit + 1]);
      const items = rows.slice(0, limit).map((u) => userDto(u));
      return { data: { items, nextCursor: rows.length > limit ? items[items.length - 1].id : null } };
    });
  }
  get(token: string, requestId: string, id: string) {
    return this.execute(token, id, 'users.read', requestId, async (manager, actor) => {
      const user = await this.target(manager, actor, id, true);
      let universidadId: string | undefined;
      if (user.rol_codigo === 'UNIVERSIDAD') {
        const uni = await manager.query('SELECT universidad_id FROM preparacion.usuario_universidad WHERE usuario_id=$1', [user.id]);
        if (uni[0]) universidadId = uni[0].universidad_id;
      }
      return { data: userDto(user, universidadId), resourceId: user.id };
    });
  }
  create(token: string, requestId: string, input: UserInput) {
    return this.execute(token, undefined, 'users.create', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      if (!input.rol || !administrable(actor.user.rol_codigo, input.rol)) throw forbidden();
      if (input.rol === 'UNIVERSIDAD') {
        if (!input.universidadId || typeof input.universidadId !== 'string' || !uuid.test(input.universidadId)) {
          throw new ApiError(422, 'UNIVERSITY_REQUIRED', 'University is required for UNIVERSIDAD role');
        }
        const uniRows = await manager.query('SELECT id, habilitada FROM preparacion.universidad WHERE id=$1', [input.universidadId.toLowerCase()]);
        if (!uniRows[0]) {
          throw new ApiError(422, 'UNIVERSITY_NOT_FOUND', 'University not found');
        }
        if (!uniRows[0].habilitada) {
          throw new ApiError(422, 'UNIVERSITY_DISABLED', 'University is disabled');
        }
      } else if (input.universidadId !== undefined && input.universidadId !== null) {
        throw new ApiError(400, 'INVALID_INPUT', 'Membership is not editable for non-university role');
      }
      const existingRows: User[] = await manager.query(
        'SELECT * FROM preparacion.usuario_aplicacion WHERE dni=$1 FOR UPDATE', [input.dni]);
      const existing = existingRows[0];
      if (existing) {
        if (existing.habilitado) throw new ApiError(409, 'DUPLICATE_USER', 'User already exists');
        if (!administrable(actor.user.rol_codigo, existing.rol_codigo)) throw forbidden();
        const temporary = await this.auth.passwords.generateTemporary();
        const now = this.clock.now();
        // A reused identity keeps its history but must not regain earlier expert access.
        await manager.query(
          'UPDATE preparacion.experto_categoria SET habilitado=false,row_version=row_version+1,updated_at=$1 ' +
          'WHERE proceso_experto_id IN (SELECT id FROM preparacion.proceso_experto WHERE usuario_id=$2) AND habilitado=true',
          [now, existing.id]);
        await manager.query(
          'UPDATE preparacion.proceso_experto SET habilitado=false,row_version=row_version+1,updated_at=$1 ' +
          'WHERE usuario_id=$2 AND habilitado=true', [now, existing.id]);
        const [identity] = await manager.query(
          'UPDATE preparacion.identidad_usuario SET password_hash=$1,must_change_password=true,temporary_expires_at=$2,' +
          'password_changed_at=NULL,credential_version=credential_version+1,row_version=row_version+1,updated_at=$3 ' +
          'WHERE usuario_id=$4 RETURNING usuario_id', [temporary.hash, temporary.expiresAt, now, existing.id]);
        if (!identity.length) throw new ApiError(409, 'IDENTITY_MISSING', 'Local identity is unavailable');
        await manager.query('UPDATE preparacion.sesion_usuario SET revoked_at=$1 WHERE usuario_id=$2 AND revoked_at IS NULL',
          [now, existing.id]);
        if (input.rol === 'UNIVERSIDAD') {
          await manager.query(
            'INSERT INTO preparacion.usuario_universidad(usuario_id,universidad_id,created_at) VALUES ($1,$2,$3) ' +
            'ON CONFLICT (usuario_id) DO UPDATE SET universidad_id=EXCLUDED.universidad_id',
            [existing.id, input.universidadId!.toLowerCase(), now]);
        } else {
          await manager.query('DELETE FROM preparacion.usuario_universidad WHERE usuario_id=$1', [existing.id]);
        }
        const [rows]: [User[]] = await manager.query(
          'UPDATE preparacion.usuario_aplicacion SET nombres=$1,apellidos=$2,rol_codigo=$3,cargo=$4,telefono=$5,' +
          'correo_institucional=$6,habilitado=true,disabled_at=NULL,row_version=row_version+1,updated_at=$7 ' +
          'WHERE id=$8 RETURNING *',
          [input.nombres, input.apellidos, input.rol, input.cargo ?? null, input.telefono ?? null,
            input.correoInstitucional ?? null, now, existing.id]);
        return { data: { usuario: userDto(rows[0], input.universidadId?.toLowerCase()),
          temporal: temporary.plaintext, operacionId: randomUUID() }, resourceId: existing.id };
      }
      const temporary = await this.auth.passwords.generateTemporary();
      const id = randomUUID(), now = this.clock.now();
      const rows: User[] = await manager.query('INSERT INTO preparacion.usuario_aplicacion(id,dni,nombres,apellidos,rol_codigo,cargo,telefono,correo_institucional,created_at,updated_at) ' +
        'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9) RETURNING *',
        [id, input.dni, input.nombres, input.apellidos, input.rol, input.cargo ?? null, input.telefono ?? null, input.correoInstitucional ?? null, now]);
      await manager.query('INSERT INTO preparacion.identidad_usuario(id,usuario_id,password_hash,must_change_password,temporary_expires_at,created_at,updated_at) VALUES ($1,$2,$3,true,$4,$5,$5)',
        [randomUUID(), id, temporary.hash, temporary.expiresAt, now]);
      if (input.rol === 'UNIVERSIDAD' && input.universidadId) {
        await manager.query('INSERT INTO preparacion.usuario_universidad(usuario_id,universidad_id,created_at) VALUES ($1,$2,$3)',
          [id, input.universidadId.toLowerCase(), now]);
      }
      return { data: { usuario: userDto(rows[0], input.universidadId?.toLowerCase()), temporal: temporary.plaintext, operacionId: randomUUID() }, resourceId: id };
    });
  }
  patch(token: string, requestId: string, id: string | undefined, input: UserInput, revision: string, own = false) {
    return this.execute(token, id, own ? 'me.profile' : 'users.update', requestId, async (manager, actor) => {
      if (!own) this.managerOnly(actor);
      const user = await this.target(manager, actor, own ? actor.user.id : id!, own);
      this.revision(user, revision);
      const columns: Record<string, string> = own ? { cargo: 'cargo', telefono: 'telefono', correoInstitucional: 'correo_institucional' } :
        { nombres: 'nombres', apellidos: 'apellidos', cargo: 'cargo', telefono: 'telefono', correoInstitucional: 'correo_institucional' };
      const fields = Object.keys(input).filter(key => Object.hasOwnProperty.call(columns, key));
      if (!fields.length) throw new ApiError(422, 'EMPTY_UPDATE', 'No editable fields');
      const values = fields.map(key => input[key as keyof UserInput]);
      const setters = fields.map((key, index) => columns[key] + '=$' + (index + 1));
      const n = values.length;
      const [rows]: [User[]] = await manager.query('UPDATE preparacion.usuario_aplicacion SET ' + setters.join(',') +
        ',row_version=row_version+1,updated_at=$' + (n+1) + ' WHERE id=$' + (n+2) + ' AND row_version=$' + (n+3) + ' RETURNING *',
        [...values, this.clock.now(), user.id, revision]);
      if (!rows.length) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      return { data: userDto(rows[0]), resourceId: user.id };
    });
  }
  promoteToSuperadmin(token: string, requestId: string, id: string, revision: string) {
    return this.execute(token, id, 'users.promote-superadmin', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'SUPERADMIN') throw forbidden();
      const user = await this.target(manager, actor, id);
      if (user.rol_codigo !== 'ADMIN') throw new ApiError(409, 'INVALID_ROLE', 'Only administrators can be promoted');
      this.revision(user, revision);
      if (!user.habilitado) throw new ApiError(409, 'USER_DISABLED', 'Disabled administrator cannot be promoted');
      const now = this.clock.now();
      const rows: User[] = await manager.query(
        "UPDATE preparacion.usuario_aplicacion SET rol_codigo='SUPERADMIN', row_version=row_version+1, updated_at=$1 " +
          "WHERE id=$2 AND rol_codigo='ADMIN' AND row_version=$3 RETURNING *",
        [now, id, revision],
      );
      if (!rows[0]) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      await manager.query('UPDATE preparacion.sesion_usuario SET revoked_at=$1 WHERE usuario_id=$2 AND revoked_at IS NULL', [now, id]);
      return { data: userDto(rows[0]), resourceId: id };
    });
  }
  enabled(token: string, requestId: string, id: string, input: UserInput, revision: string) {
    return this.execute(token, id, input.enabled ? 'users.enabled' : 'users.disabled', requestId, async (manager, actor) => {
      this.managerOnly(actor); const user = await this.target(manager, actor, id); this.revision(user, revision);
      const now = this.clock.now();
      const [rows]: [User[]] = await manager.query('UPDATE preparacion.usuario_aplicacion SET habilitado=$1,disabled_at=$2,updated_at=$3,row_version=row_version+1 WHERE id=$4 AND row_version=$5 RETURNING *',
        [input.enabled, input.enabled ? null : now, now, id, revision]);
      if (!input.enabled) await manager.query('UPDATE preparacion.sesion_usuario SET revoked_at=$1 WHERE usuario_id=$2 AND revoked_at IS NULL', [now, id]);
      return { data: userDto(rows[0]), resourceId: id };
    });
  }
  reset(token: string, requestId: string, id: string, revision: string) {
    return this.execute(token, id, 'users.password-reset', requestId, async (manager, actor) => {
      this.managerOnly(actor); const user = await this.target(manager, actor, id); this.revision(user, revision);
      const temporary = await this.auth.passwords.generateTemporary(), now = this.clock.now();
      const [changed] = await manager.query('UPDATE preparacion.identidad_usuario SET password_hash=$1,must_change_password=true,temporary_expires_at=$2,password_changed_at=NULL,' +
        'credential_version=credential_version+1,row_version=row_version+1,updated_at=$3 WHERE usuario_id=$4 RETURNING usuario_id', [temporary.hash, temporary.expiresAt, now, id]);
      if (!changed.length) throw new ApiError(409, 'IDENTITY_MISSING', 'Local identity is unavailable');
      await manager.query('UPDATE preparacion.sesion_usuario SET revoked_at=$1 WHERE usuario_id=$2 AND revoked_at IS NULL', [now, id]);
      const [rows]: [User[]] = await manager.query('UPDATE preparacion.usuario_aplicacion SET row_version=row_version+1,updated_at=$1 WHERE id=$2 AND row_version=$3 RETURNING *', [now, id, revision]);
      return { data: { usuario: userDto(rows[0]), temporal: temporary.plaintext, operacionId: randomUUID() }, resourceId: id };
    });
  }
}
