import { randomUUID } from 'crypto';
import type { DataSource, EntityManager } from 'typeorm';
import { AuthService, SessionIdentity } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import { persistAudit } from '../services/audit-persistence';

export interface CategoryDto {
  id: string;
  codigo: string;
  nombre: string;
  habilitada: boolean;
  disabledAt: string | null;
  revision: string;
}

export interface CategoryInput {
  codigo?: string;
  nombre?: string;
  enabled?: boolean;
  revision?: string;
}

export function categoryDto(row: {
  id: string;
  codigo: string;
  nombre: string;
  habilitada: boolean;
  disabled_at: Date | string | null;
  row_version: string;
}): CategoryDto {
  return {
    id: row.id,
    codigo: row.codigo,
    nombre: row.nombre,
    habilitada: row.habilitada,
    disabledAt: row.disabled_at ? new Date(row.disabled_at).toISOString() : null,
    revision: String(row.row_version),
  };
}

function extractRow(queryResult: any): any {
  if (Array.isArray(queryResult) && Array.isArray(queryResult[0])) {
    return queryResult[0][0];
  }
  if (Array.isArray(queryResult)) {
    return queryResult[0];
  }
  return queryResult;
}

const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Action not allowed');
const notFound = () => new ApiError(404, 'NOT_FOUND', 'Category not found');

export class CategoriesService {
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
      const mapped =
        (error as { code?: string }).code === '23505'
          ? new ApiError(409, 'DUPLICATE_CATEGORY', 'Category code already exists')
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
    return this.execute(token, undefined, 'categories.list', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows: Array<{
        id: string;
        codigo: string;
        nombre: string;
        habilitada: boolean;
        disabled_at: Date | string | null;
        row_version: string;
      }> = await manager.query(
        'SELECT id, codigo, nombre, habilitada, disabled_at, row_version FROM preparacion.categoria_pregunta ' +
          'WHERE ($1::uuid IS NULL OR id > $1) AND ($2::boolean IS NULL OR habilitada = $2) AND ($3::text IS NULL OR codigo = $3) ' +
          'ORDER BY id LIMIT $4',
        [cursor ?? null, habilitada ?? null, codigo ? codigo.trim().toUpperCase() : null, limit + 1],
      );
      const items = rows.slice(0, limit).map(categoryDto);
      return {
        data: {
          items,
          nextCursor: rows.length > limit ? items[items.length - 1].id : null,
        },
      };
    });
  }

  get(token: string, requestId: string, id: string) {
    return this.execute(token, id, 'categories.read', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query(
        'SELECT id, codigo, nombre, habilitada, disabled_at, row_version FROM preparacion.categoria_pregunta WHERE id = $1',
        [id],
      );
      if (!rows[0]) throw notFound();
      return { data: categoryDto(rows[0]), resourceId: id };
    });
  }

  create(token: string, requestId: string, input: { codigo: string; nombre: string }) {
    return this.execute(token, undefined, 'categories.create', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const codigo = input.codigo.trim().toUpperCase();
      const nombre = input.nombre.trim();
      if (!codigo || codigo.length > 64) throw new ApiError(400, 'INVALID_INPUT', 'Invalid category code');
      if (!nombre || nombre.length > 255) throw new ApiError(400, 'INVALID_INPUT', 'Invalid category name');

      const existing = await manager.query('SELECT id FROM preparacion.categoria_pregunta WHERE codigo = $1', [codigo]);
      if (existing[0]) throw new ApiError(409, 'DUPLICATE_CATEGORY', 'Category code already exists');

      const id = randomUUID();
      const now = this.clock.now();
      const rows = await manager.query(
        'INSERT INTO preparacion.categoria_pregunta(id, codigo, nombre, habilitada, created_at, updated_at, row_version) ' +
          'VALUES($1, $2, $3, true, $4, $4, 1) RETURNING *',
        [id, codigo, nombre, now],
      );
      return { data: categoryDto(extractRow(rows)), resourceId: id };
    });
  }

  patch(token: string, requestId: string, id: string, input: { nombre?: string; enabled?: boolean }, expectedRevision: string) {
    const isEnabling = input.enabled !== undefined;
    const auditAction = isEnabling
      ? input.enabled
        ? 'categories.enabled'
        : 'categories.disabled'
      : 'categories.update';

    return this.execute(token, id, auditAction, requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.categoria_pregunta WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];
      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');

      const newNombre = input.nombre !== undefined ? input.nombre.trim() : current.nombre;
      if (!newNombre || newNombre.length > 255) throw new ApiError(400, 'INVALID_INPUT', 'Invalid category name');

      const newHabilitada = input.enabled !== undefined ? input.enabled : current.habilitada;
      const now = this.clock.now();
      const newDisabledAt = input.enabled !== undefined ? (input.enabled ? null : now) : current.disabled_at;
      const nextRevision = String(BigInt(current.row_version) + BigInt(1));

      const updatedRows = await manager.query(
        'UPDATE preparacion.categoria_pregunta SET nombre = $1, habilitada = $2, disabled_at = $3, row_version = $4, updated_at = $5 WHERE id = $6 RETURNING *',
        [newNombre, newHabilitada, newDisabledAt, nextRevision, now, id],
      );
      return { data: categoryDto(extractRow(updatedRows)), resourceId: id };
    });
  }
}
