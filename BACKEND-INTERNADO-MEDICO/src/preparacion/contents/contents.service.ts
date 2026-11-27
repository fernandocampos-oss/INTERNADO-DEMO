import { createHash, randomUUID } from 'crypto';
import type { DataSource, EntityManager } from 'typeorm';
import type { AuthService } from '../auth/auth.service';
import type { SessionIdentity } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import { persistAudit } from '../services/audit-persistence';

const notFound = () => new ApiError(404, 'NOT_FOUND', 'Content not found');
const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Action not allowed');

export const ALLOWED_CONTENT_TYPES = ['DECLARACION', 'INSTRUCCIONES', 'INFORMATIVO'] as const;
export type ContentType = (typeof ALLOWED_CONTENT_TYPES)[number];

const EXECUTABLE_HTML_REGEX = /<script\b|<iframe\b|<object\b|<embed\b|<applet\b|<form\b|<svg\b|javascript:|onerror\s*=|onload\s*=|onclick\s*=/i;

export interface ContentInput {
  codigo?: string;
  tipo?: string;
  nombre?: string;
  enabled?: boolean;
  motivo?: string;
  texto?: string;
  revision?: string;
}

export function contentDto(c: any, ultimaVersionNumero?: number | null) {
  return {
    id: c.id,
    codigo: c.codigo,
    tipo: c.tipo,
    nombre: c.nombre,
    habilitado: c.habilitado,
    ultimaVersionNumero:
      ultimaVersionNumero !== undefined
        ? ultimaVersionNumero
        : c.ultima_version_numero !== undefined && c.ultima_version_numero !== null
        ? Number(c.ultima_version_numero)
        : null,
    revision: String(c.row_version),
  };
}

export function versionDto(v: any) {
  const digestHex = Buffer.isBuffer(v.texto_digest)
    ? v.texto_digest.toString('hex')
    : typeof v.texto_digest === 'string' && v.texto_digest.startsWith('\\x')
    ? v.texto_digest.slice(2)
    : String(v.texto_digest);
  return {
    id: v.id,
    contenidoId: v.contenido_id,
    numero: Number(v.numero),
    texto: v.texto,
    textoDigest: digestHex,
    autorId: v.autor_id,
    publicadaAt: v.publicada_at instanceof Date ? v.publicada_at.toISOString() : new Date(v.publicada_at).toISOString(),
  };
}

export function versionSummaryDto(v: any) {
  const digestHex = Buffer.isBuffer(v.texto_digest)
    ? v.texto_digest.toString('hex')
    : typeof v.texto_digest === 'string' && v.texto_digest.startsWith('\\x')
    ? v.texto_digest.slice(2)
    : String(v.texto_digest);
  return {
    id: v.id,
    contenidoId: v.contenido_id,
    numero: Number(v.numero),
    textoDigest: digestHex,
    autorId: v.autor_id,
    publicadaAt: v.publicada_at instanceof Date ? v.publicada_at.toISOString() : new Date(v.publicada_at).toISOString(),
  };
}

export class ContentsService {
  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly audit: typeof persistAudit = persistAudit,
  ) {}

  private managerOnly(actor: SessionIdentity): void {
    if (actor.user.rol_codigo !== 'SUPERADMIN' && actor.user.rol_codigo !== 'ADMIN') {
      throw forbidden();
    }
  }

  private async execute<T>(
    token: string,
    resourceId: string | undefined,
    action: string,
    requestId: string,
    work: (manager: EntityManager, actor: SessionIdentity) => Promise<{ data: T; resourceId?: string; resourceType?: string }>,
  ): Promise<T> {
    const initial = await this.auth.resolve(token);
    if (initial.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    this.managerOnly(initial);

    const event = (
      actor: SessionIdentity,
      outcome: AuditEvent['outcome'],
      resId?: string,
      resType?: string,
    ): AuditEvent => ({
      actor: { id: actor.user.id, role: actor.user.rol_codigo },
      action,
      outcome,
      requestId,
      resourceId: resId,
      resourceType: resType,
      occurredAt: this.clock.now(),
    });

    try {
      return await this.source.transaction(async (manager) => {
        const actor = await this.auth.resolveInTransaction(manager, token);
        if (actor.type !== 'NORMAL') throw forbidden();
        this.managerOnly(actor);

        const result = await work(manager, actor);
        await this.audit(manager, event(actor, 'SUCCESS', result.resourceId ?? resourceId, result.resourceType));
        return result.data;
      });
    } catch (error) {
      const mapped =
        (error as { code?: string }).code === '23505'
          ? new ApiError(409, 'DUPLICATE_CONTENT', 'Content code already exists')
          : error;

      if (mapped instanceof ApiError && !['UNAUTHENTICATED', 'PASSWORD_CHANGE_REQUIRED'].includes(mapped.code)) {
        await this.source.transaction(async (manager) => {
          const actor = await this.auth.resolveInTransaction(manager, token);
          await this.audit(
            manager,
            event(actor, mapped.status === 403 || mapped.status === 404 ? 'DENIED' : 'FAILED', resourceId),
          );
        });
      }
      throw mapped;
    }
  }

  list(token: string, requestId: string, limit: number, cursor?: string, tipo?: string, habilitado?: boolean, codigo?: string) {
    return this.execute(token, undefined, 'contents.list', requestId, async (manager) => {
      const rows: any[] = await manager.query(
        'SELECT c.*, ' +
          '(SELECT MAX(cv.numero) FROM preparacion.contenido_version cv WHERE cv.contenido_id = c.id) AS ultima_version_numero ' +
          'FROM preparacion.contenido_funcional c ' +
          'WHERE ($1::text IS NULL OR c.tipo = $1) ' +
          'AND ($2::boolean IS NULL OR c.habilitado = $2) ' +
          'AND ($3::text IS NULL OR c.codigo ILIKE $3) ' +
          'AND ($4::uuid IS NULL OR c.id > $4) ' +
          'ORDER BY c.codigo ASC, c.id ASC ' +
          'LIMIT $5',
        [tipo ?? null, habilitado ?? null, codigo ? `%${codigo}%` : null, cursor ?? null, limit + 1],
      );

      const items = rows.slice(0, limit).map((r) => contentDto(r));
      return {
        data: {
          items,
          nextCursor: rows.length > limit ? items[items.length - 1].id : null,
        },
      };
    });
  }

  get(token: string, requestId: string, id: string) {
    return this.execute(token, id, 'contents.read', requestId, async (manager) => {
      const rows = await manager.query(
        'SELECT c.*, ' +
          '(SELECT MAX(cv.numero) FROM preparacion.contenido_version cv WHERE cv.contenido_id = c.id) AS ultima_version_numero ' +
          'FROM preparacion.contenido_funcional c WHERE c.id = $1',
        [id],
      );
      if (!rows[0]) throw notFound();

      const content = rows[0];
      let ultimaVersion: any = null;
      if (content.ultima_version_numero) {
        const vRows = await manager.query(
          'SELECT id, contenido_id, numero, texto_digest, autor_id, publicada_at ' +
            'FROM preparacion.contenido_version WHERE contenido_id = $1 AND numero = $2',
          [id, content.ultima_version_numero],
        );
        if (vRows[0]) {
          ultimaVersion = versionSummaryDto(vRows[0]);
        }
      }

      return {
        data: {
          ...contentDto(content),
          ultimaVersion,
        },
        resourceId: id,
      };
    });
  }

  create(token: string, requestId: string, input: { codigo: string; tipo: string; nombre?: string }) {
    return this.execute(token, undefined, 'contents.create', requestId, async (manager) => {
      const normalizedCodigo = input.codigo.trim().toUpperCase();
      if (!normalizedCodigo || normalizedCodigo.length > 64) {
        throw new ApiError(400, 'INVALID_INPUT', 'Codigo must be between 1 and 64 characters');
      }

      const normalizedTipo = input.tipo.trim().toUpperCase();
      if (!ALLOWED_CONTENT_TYPES.includes(normalizedTipo as ContentType)) {
        throw new ApiError(400, 'INVALID_INPUT', 'Tipo must be DECLARACION, INSTRUCCIONES or INFORMATIVO');
      }

      const normalizedNombre = (input.nombre ?? normalizedCodigo).trim();
      if (!normalizedNombre || normalizedNombre.length > 255) {
        throw new ApiError(400, 'INVALID_INPUT', 'Nombre must be between 1 and 255 characters');
      }

      const id = randomUUID();
      const rows = await manager.query(
        'INSERT INTO preparacion.contenido_funcional (id, codigo, tipo, nombre) VALUES ($1, $2, $3, $4) RETURNING *',
        [id, normalizedCodigo, normalizedTipo, normalizedNombre],
      );

      return { data: contentDto(rows[0], null), resourceId: id };
    });
  }

  patch(token: string, requestId: string, id: string, input: { nombre?: string }, expectedRevision: string) {
    return this.execute(token, id, 'contents.update', requestId, async (manager) => {
      const rows = await manager.query('SELECT * FROM preparacion.contenido_funcional WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();

      const current = rows[0];
      if (String(current.row_version) !== expectedRevision) {
        throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      }

      const normalizedNombre = input.nombre !== undefined ? input.nombre.trim() : current.nombre;
      if (!normalizedNombre || normalizedNombre.length > 255) {
        throw new ApiError(400, 'INVALID_INPUT', 'Nombre must be between 1 and 255 characters');
      }

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      const now = this.clock.now();
      const [updatedRows] = await manager.query(
        'UPDATE preparacion.contenido_funcional SET nombre = $1, row_version = $2, updated_at = $3 WHERE id = $4 RETURNING *',
        [normalizedNombre, nextRevision, now, id],
      );

      return { data: contentDto(updatedRows[0]), resourceId: id };
    });
  }

  enabled(token: string, requestId: string, id: string, input: { enabled: boolean; motivo?: string }, expectedRevision: string) {
    return this.execute(token, id, input.enabled ? 'contents.enabled' : 'contents.disabled', requestId, async (manager) => {
      const rows = await manager.query('SELECT * FROM preparacion.contenido_funcional WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();

      const current = rows[0];
      if (String(current.row_version) !== expectedRevision) {
        throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      }

      const now = this.clock.now();
      const disabledAt = input.enabled ? null : now;
      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      const [updatedRows] = await manager.query(
        'UPDATE preparacion.contenido_funcional SET habilitado = $1, disabled_at = $2, row_version = $3, updated_at = $4 WHERE id = $5 RETURNING *',
        [input.enabled, disabledAt, nextRevision, now, id],
      );

      return { data: contentDto(updatedRows[0]), resourceId: id };
    });
  }

  publishVersion(token: string, requestId: string, id: string, input: { texto: string }, expectedRevision?: string) {
    return this.execute(token, id, 'contents.version.publish', requestId, async (manager, actor) => {
      const texto = input.texto;
      if (typeof texto !== 'string' || !texto.trim() || texto.length > 100000) {
        throw new ApiError(400, 'INVALID_INPUT', 'Texto is required and must not exceed 100000 characters');
      }

      if (EXECUTABLE_HTML_REGEX.test(texto)) {
        throw new ApiError(422, 'INVALID_TEXT', 'Executable HTML is not permitted');
      }

      const rows = await manager.query('SELECT * FROM preparacion.contenido_funcional WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();

      const current = rows[0];
      if (expectedRevision !== undefined && String(current.row_version) !== expectedRevision) {
        throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      }

      const numRows = await manager.query(
        'SELECT COALESCE(MAX(numero), 0) AS max_num FROM preparacion.contenido_version WHERE contenido_id = $1',
        [id],
      );
      const nextNumero = Number(numRows[0].max_num) + 1;

      const digest = createHash('sha256').update(Buffer.from(texto, 'utf8')).digest();
      const versionId = randomUUID();
      const now = this.clock.now();

      const vRows = await manager.query(
        'INSERT INTO preparacion.contenido_version (id, contenido_id, numero, texto, texto_digest, autor_id, publicada_at, created_at) ' +
          'VALUES ($1, $2, $3, $4, $5, $6, $7, $7) RETURNING *',
        [versionId, id, nextNumero, texto, digest, actor.user.id, now],
      );

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      await manager.query(
        'UPDATE preparacion.contenido_funcional SET row_version = $1, updated_at = $2 WHERE id = $3',
        [nextRevision, now, id],
      );

      return {
        data: versionDto(vRows[0]),
        resourceId: versionId,
        resourceType: 'contenido_version',
      };
    });
  }

  listVersions(token: string, requestId: string, id: string, limit = 50) {
    return this.execute(token, id, 'contents.versions.list', requestId, async (manager) => {
      const cRows = await manager.query('SELECT id FROM preparacion.contenido_funcional WHERE id = $1', [id]);
      if (!cRows[0]) throw notFound();

      const rows: any[] = await manager.query(
        'SELECT id, contenido_id, numero, texto_digest, autor_id, publicada_at, created_at ' +
          'FROM preparacion.contenido_version WHERE contenido_id = $1 ORDER BY numero DESC LIMIT $2',
        [id, limit],
      );

      return {
        data: {
          items: rows.map((r) => versionSummaryDto(r)),
        },
        resourceId: id,
      };
    });
  }

  getVersion(token: string, requestId: string, id: string, versionRef: string) {
    return this.execute(token, id, 'contents.version.read', requestId, async (manager) => {
      const cRows = await manager.query('SELECT id FROM preparacion.contenido_funcional WHERE id = $1', [id]);
      if (!cRows[0]) throw notFound();

      let vRows: any[];
      if (/^\d+$/.test(versionRef)) {
        vRows = await manager.query(
          'SELECT * FROM preparacion.contenido_version WHERE contenido_id = $1 AND numero = $2',
          [id, +versionRef],
        );
      } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(versionRef)) {
        vRows = await manager.query(
          'SELECT * FROM preparacion.contenido_version WHERE contenido_id = $1 AND id = $2',
          [id, versionRef.toLowerCase()],
        );
      } else {
        throw new ApiError(400, 'INVALID_VERSION_REFERENCE', 'Version must be a positive integer number or a UUID');
      }

      if (!vRows[0]) throw notFound();
      return {
        data: versionDto(vRows[0]),
        resourceId: vRows[0].id,
        resourceType: 'contenido_version',
      };
    });
  }
}
