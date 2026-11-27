import { randomUUID } from 'crypto';
import type { DataSource, EntityManager } from 'typeorm';
import { AuthService, SessionIdentity } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import { persistAudit } from '../services/audit-persistence';

export interface UniversityDto {
  id: string;
  codigo: string;
  nombre: string;
  habilitada: boolean;
  revision: string;
}

export interface UniversityInput {
  codigo?: string;
  nombre?: string;
  enabled?: boolean;
  motivo?: string;
  revision?: string;
}

export function universityDto(row: { id: string; codigo: string; nombre: string; habilitada: boolean; row_version: string }): UniversityDto {
  return {
    id: row.id,
    codigo: row.codigo,
    nombre: row.nombre,
    habilitada: row.habilitada,
    revision: row.row_version,
  };
}

const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Action not allowed');
const notFound = () => new ApiError(404, 'NOT_FOUND', 'University not found');

export class UniversitiesService {
  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly audit: typeof persistAudit = persistAudit,
  ) {}

  private async execute<T>(
    token: string,
    targetId: string | undefined,
    action: string,
    requestId: string,
    work: (manager: EntityManager, actor: SessionIdentity) => Promise<{ data: T; resourceId?: string }>,
  ): Promise<T> {
    const initial = await this.auth.resolve(token);
    if (initial.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    const event = (actor: SessionIdentity, outcome: AuditEvent['outcome'], resourceId?: string): AuditEvent => ({
      actor: { id: actor.user.id, role: actor.user.rol_codigo },
      action,
      outcome,
      requestId,
      resourceId,
      occurredAt: this.clock.now(),
    });

    try {
      return await this.source.transaction(async (manager) => {
        const actor = await this.auth.resolveInTransaction(manager, token);
        if (actor.type !== 'NORMAL') throw forbidden();
        const result = await work(manager, actor);
        await this.audit(manager, event(actor, 'SUCCESS', result.resourceId));
        return result.data;
      });
    } catch (error) {
      const mapped = (error as { code?: string }).code === '23505'
        ? new ApiError(409, 'DUPLICATE_UNIVERSITY', 'University code already exists')
        : error;

      if (mapped instanceof ApiError && !['UNAUTHENTICATED', 'PASSWORD_CHANGE_REQUIRED'].includes(mapped.code)) {
        await this.source.transaction(async (manager) => {
          const actor = await this.auth.resolveInTransaction(manager, token);
          await this.audit(manager, event(actor, mapped.status === 403 || mapped.status === 404 ? 'DENIED' : 'FAILED', targetId));
        });
      }
      throw mapped;
    }
  }

  private managerOnly(actor: SessionIdentity): void {
    if (!['SUPERADMIN', 'ADMIN'].includes(actor.user.rol_codigo)) throw forbidden();
  }

  list(token: string, requestId: string, limit: number, cursor?: string, habilitada?: boolean, codigo?: string) {
    return this.execute(token, undefined, 'universities.list', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows: Array<{ id: string; codigo: string; nombre: string; habilitada: boolean; row_version: string }> = await manager.query(
        'SELECT id, codigo, nombre, habilitada, row_version FROM preparacion.universidad ' +
        'WHERE ($1::uuid IS NULL OR id > $1) AND ($2::boolean IS NULL OR habilitada = $2) AND ($3::text IS NULL OR codigo = $3) ' +
        'ORDER BY id LIMIT $4',
        [cursor ?? null, habilitada ?? null, codigo ? codigo.trim().toUpperCase() : null, limit + 1],
      );
      const items = rows.slice(0, limit).map(universityDto);
      return {
        data: {
          items,
          nextCursor: rows.length > limit ? items[items.length - 1].id : null,
        },
      };
    });
  }

  get(token: string, requestId: string, id: string) {
    return this.execute(token, id, 'universities.read', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query(
        'SELECT id, codigo, nombre, habilitada, row_version FROM preparacion.universidad WHERE id = $1',
        [id],
      );
      if (!rows[0]) throw notFound();
      return { data: universityDto(rows[0]), resourceId: id };
    });
  }

  create(token: string, requestId: string, input: { codigo: string; nombre: string }) {
    return this.execute(token, undefined, 'universities.create', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const codigo = input.codigo.trim().toUpperCase();
      const nombre = input.nombre.trim();
      if (!codigo || codigo.length > 50) throw new ApiError(400, 'INVALID_INPUT', 'Invalid university code');
      if (!nombre || nombre.length > 200) throw new ApiError(400, 'INVALID_INPUT', 'Invalid university name');

      const existing = await manager.query('SELECT id FROM preparacion.universidad WHERE codigo = $1', [codigo]);
      if (existing[0]) throw new ApiError(409, 'DUPLICATE_UNIVERSITY', 'University code already exists');

      const id = randomUUID();
      const now = this.clock.now();
      const rows = await manager.query(
        'INSERT INTO preparacion.universidad(id, codigo, nombre, habilitada, created_at, updated_at, row_version) ' +
        'VALUES($1, $2, $3, true, $4, $4, 1) RETURNING *',
        [id, codigo, nombre, now],
      );
      return { data: universityDto(rows[0]), resourceId: id };
    });
  }

  patch(token: string, requestId: string, id: string, input: { nombre?: string; codigo?: string }, expectedRevision: string) {
    return this.execute(token, id, 'universities.update', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.universidad WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];
      if (current.row_version !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');

      const newCodigo = input.codigo !== undefined ? input.codigo.trim().toUpperCase() : current.codigo;
      const newNombre = input.nombre !== undefined ? input.nombre.trim() : current.nombre;
      if (!newCodigo || newCodigo.length > 50) throw new ApiError(400, 'INVALID_INPUT', 'Invalid university code');
      if (!newNombre || newNombre.length > 200) throw new ApiError(400, 'INVALID_INPUT', 'Invalid university name');

      if (newCodigo !== current.codigo) {
        const conflict = await manager.query('SELECT id FROM preparacion.universidad WHERE codigo = $1 AND id <> $2', [newCodigo, id]);
        if (conflict[0]) throw new ApiError(409, 'DUPLICATE_UNIVERSITY', 'University code already exists');
      }

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      const now = this.clock.now();
      const [updatedRows] = await manager.query(
        'UPDATE preparacion.universidad SET codigo = $1, nombre = $2, row_version = $3, updated_at = $4 WHERE id = $5 RETURNING *',
        [newCodigo, newNombre, nextRevision, now, id],
      );
      return { data: universityDto(updatedRows[0]), resourceId: id };
    });
  }

  enabled(token: string, requestId: string, id: string, input: { enabled: boolean; motivo: string }, expectedRevision: string) {
    return this.execute(token, id, input.enabled ? 'universities.enabled' : 'universities.disabled', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.universidad WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];
      if (current.row_version !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');

      const now = this.clock.now();
      const disabledAt = input.enabled ? null : now;
      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      const [updatedRows] = await manager.query(
        'UPDATE preparacion.universidad SET habilitada = $1, disabled_at = $2, row_version = $3, updated_at = $4 WHERE id = $5 RETURNING *',
        [input.enabled, disabledAt, nextRevision, now, id],
      );
      return { data: universityDto(updatedRows[0]), resourceId: id };
    });
  }

  listUsers(token: string, requestId: string, universityId: string) {
    return this.execute(token, universityId, 'universities.users.list', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo === 'EXPERTO') throw forbidden();
      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        const membership = await manager.query(
          'SELECT universidad_id FROM preparacion.usuario_universidad WHERE usuario_id = $1',
          [actor.user.id],
        );
        if (!membership[0] || membership[0].universidad_id !== universityId) {
          throw notFound();
        }
      }

      const uni = await manager.query('SELECT id FROM preparacion.universidad WHERE id = $1', [universityId]);
      if (!uni[0]) throw notFound();

      const rows: Array<{
        id: string;
        dni: string;
        nombres: string;
        apellidos: string;
        rol_codigo: string;
        habilitado: boolean;
        cargo: string | null;
        telefono: string | null;
        correo_institucional: string | null;
      }> = await manager.query(
        'SELECT u.id, u.dni, u.nombres, u.apellidos, u.rol_codigo, u.habilitado, u.cargo, u.telefono, u.correo_institucional ' +
        'FROM preparacion.usuario_aplicacion u ' +
        'INNER JOIN preparacion.usuario_universidad uu ON uu.usuario_id = u.id ' +
        'WHERE uu.universidad_id = $1 AND u.habilitado = true ORDER BY u.id',
        [universityId],
      );

      const items = rows.map((r) => ({
        id: r.id,
        dni: r.dni,
        nombres: r.nombres,
        apellidos: r.apellidos,
        rol: r.rol_codigo,
        habilitado: r.habilitado,
        cargo: r.cargo,
        telefono: r.telefono,
        correoInstitucional: r.correo_institucional,
      }));

      return { data: { items }, resourceId: universityId };
    });
  }
}
