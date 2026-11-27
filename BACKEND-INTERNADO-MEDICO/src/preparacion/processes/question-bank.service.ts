import type { DataSource, EntityManager } from 'typeorm';
import { AuthService, SessionIdentity } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import { persistAudit } from '../services/audit-persistence';
import { CryptoService } from '../crypto';

export interface BankAlternativeDto {
  posicion: number;
  texto: string;
}

export interface BankQuestionCategoryDto {
  id: string;
  codigo: string;
  nombre: string;
  orden: number;
}

export interface BankQuestionUniversityDto {
  id: string;
  codigo: string;
  nombre: string;
}

export interface BankQuestionDto {
  id: string;
  preguntaVersionId: string;
  codigoOriginal: string;
  categoria: BankQuestionCategoryDto;
  enunciado: string;
  alternativas: BankAlternativeDto[];
  universidad: BankQuestionUniversityDto;
  numeroVersion: number;
  createdAt: string;
  selectionState?: 'AVAILABLE' | 'RESERVED' | 'CONFIRMED';
  isReservedByMe?: boolean;
  isConfirmedByMe?: boolean;
}

export interface BankCategorySummaryDto {
  categoriaId: string;
  codigo: string;
  nombre: string;
  orden: number;
  total: number;
}

export interface BankSummaryDto {
  totalVigente: number;
  porCategoria: BankCategorySummaryDto[];
}

export interface QuestionBankQuery {
  limit?: number;
  offset?: number;
  cursor?: string;
  categoriaId?: string;
  universidadId?: string;
  selectionState?: 'AVAILABLE' | 'RESERVED' | 'CONFIRMED';
}

export interface QuestionBankListResult {
  items: BankQuestionDto[];
  pagination: {
    limit: number;
    offset: number;
    cursor?: string;
    nextCursor?: string | null;
    hasMore: boolean;
    total: number;
  };
  resumen: BankSummaryDto;
}

export function encodeBankCursor(offset: number, processId: string): string {
  return Buffer.from(JSON.stringify({ o: offset, p: processId })).toString('base64url');
}

export function decodeBankCursor(cursor: string, expectedProcessId: string): number {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw);
    if (typeof parsed.o !== 'number' || parsed.o < 0 || parsed.p !== expectedProcessId) {
      throw new Error();
    }
    return parsed.o;
  } catch {
    throw new ApiError(400, 'INVALID_CURSOR', 'Invalid pagination cursor');
  }
}

export class QuestionBankService {
  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly cryptoService: CryptoService,
    private readonly audit: typeof persistAudit = persistAudit,
  ) {}

  async listQuestions(
    token: string,
    processId: string,
    query: QuestionBankQuery,
    requestId: string,
  ): Promise<QuestionBankListResult> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    let offset = 0;
    if (query.cursor) {
      offset = decodeBankCursor(query.cursor, processId);
    } else if (query.offset !== undefined) {
      offset = Math.max(query.offset, 0);
    }

    return await this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, token);
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }

      // 1. Verify process exists
      const processRows = await manager.query(
        'SELECT id, estado, modo FROM preparacion.proceso_examen WHERE id = $1',
        [processId],
      );
      if (!processRows || processRows.length === 0) {
        throw new ApiError(404, 'NOT_FOUND', 'Process not found');
      }
      const process = processRows[0];

      // 2. Authorization and university filtering
      let filterUniId: string | null = query.universidadId || null;

      let expertAssignmentId: string | null = null;
      let expertProcesoCatIds: string[] | null = null;

      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'Las universidades no tienen acceso de consulta al banco de preguntas por razones de confidencialidad y custodia',
        );
      } else if (actor.user.rol_codigo === 'EXPERTO') {
        if (process.estado === 'BORRADOR' || process.estado === 'RECEPCION_PREGUNTAS') {
          throw new ApiError(
            409,
            'STAGE_NOT_ACTIVE',
            'Question bank is not available for experts until selection stage',
          );
        }

        const expRows = await manager.query(
          `SELECT pe.*, u.habilitado AS user_hab 
           FROM preparacion.proceso_experto pe 
           JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id 
           WHERE pe.proceso_id = $1 AND pe.usuario_id = $2`,
          [processId, actor.user.id],
        );
        if (!expRows[0] || !expRows[0].habilitado || !expRows[0].user_hab) {
          throw new ApiError(403, 'FORBIDDEN', 'Expert is not assigned or is disabled in this process');
        }
        expertAssignmentId = expRows[0].id;
        let isInGenerals = Boolean(expRows[0]?.avanzado_generales_at);
        if (!isInGenerals) {
          const advCheck = await manager.query(
            `SELECT completed_at, created_at FROM preparacion.registro_idempotencia 
             WHERE actor_id = $1 AND operation = 'processes.experts.advance_general' AND resource_id = $2 AND estado = 'COMPLETED'`,
            [actor.user.id, expertAssignmentId],
          );
          if (advCheck[0]) isInGenerals = true;
        }

        const catRows = await manager.query(
          `SELECT ec.proceso_categoria_id, pc.categoria_id, pc.comun 
           FROM preparacion.experto_categoria ec 
           JOIN preparacion.proceso_categoria pc ON pc.id = ec.proceso_categoria_id 
           WHERE ec.proceso_experto_id = $1 AND ec.habilitado = true AND pc.habilitada = true`,
          [expertAssignmentId],
        );
        const filteredCatRows = catRows.filter((r: any) => (isInGenerals ? Boolean(r.comun) : !r.comun));
        expertProcesoCatIds = filteredCatRows.map((r: any) => r.proceso_categoria_id);
        const allowedCatIds = filteredCatRows.map((r: any) => r.categoria_id);

        if (query.categoriaId && !allowedCatIds.includes(query.categoriaId)) {
          throw new ApiError(403, 'FORBIDDEN', 'Expert is not authorized for this category');
        }
      } else if (actor.user.rol_codigo !== 'SUPERADMIN' && actor.user.rol_codigo !== 'ADMIN') {
        throw new ApiError(403, 'FORBIDDEN', 'Action not allowed');
      }

      const catFilter = query.categoriaId || null;
      const selFilter = query.selectionState || null;
      const catIdsParam = expertProcesoCatIds ? (expertProcesoCatIds.length > 0 ? expertProcesoCatIds : ['00000000-0000-0000-0000-000000000000']) : null;

      // 3. Count matching questions in vigente bank
      const countRes = await manager.query(
        `SELECT COUNT(pv.id)::int AS total
         FROM preparacion.proceso_universidad_categoria puc
         INNER JOIN preparacion.proceso_universidad pu ON pu.id = puc.proceso_universidad_id
         INNER JOIN preparacion.lote_importacion li 
           ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         INNER JOIN preparacion.pregunta_version pv 
           ON pv.lote_id = li.id
         INNER JOIN preparacion.pregunta p 
           ON p.id = pv.pregunta_id
         INNER JOIN preparacion.categoria_pregunta c 
           ON c.id = pv.categoria_id
         INNER JOIN preparacion.proceso_categoria pc 
           ON pc.proceso_id = puc.proceso_id AND pc.categoria_id = c.id
         LEFT JOIN preparacion.seleccion_pregunta sp
           ON sp.proceso_id = puc.proceso_id AND sp.pregunta_id = p.id AND sp.estado IN ('RESERVADA', 'CONFIRMADA')
         WHERE puc.proceso_id = $1
           AND puc.habilitada = true
           AND pu.habilitada = true
           AND ($2::uuid IS NULL OR c.id = $2)
           AND ($3::uuid IS NULL OR puc.universidad_id = $3)
           AND ($4::uuid[] IS NULL OR pv.proceso_categoria_id = ANY($4::uuid[]))
           AND (
             $5::text IS NULL OR
             ($5 = 'AVAILABLE' AND sp.id IS NULL) OR
             ($5 = 'RESERVED' AND sp.estado = 'RESERVADA') OR
             ($5 = 'CONFIRMED' AND sp.estado = 'CONFIRMADA')
           )`,
        [processId, catFilter, filterUniId, catIdsParam, selFilter],
      );
      const total = countRes[0]?.total || 0;

      // 4. Category summary respecting official order (ProcesoCategoria.orden)
      const catSummaryRes = await manager.query(
        `SELECT 
           c.id AS categoria_id,
           c.codigo AS categoria_codigo,
           c.nombre AS categoria_nombre,
           pc.orden AS categoria_orden,
           COUNT(pv.id)::int AS total
         FROM preparacion.proceso_categoria pc
         INNER JOIN preparacion.categoria_pregunta c ON c.id = pc.categoria_id
         LEFT JOIN preparacion.proceso_universidad_categoria puc 
           ON puc.proceso_id = pc.proceso_id AND puc.proceso_categoria_id = pc.id AND puc.habilitada = true AND ($2::uuid IS NULL OR puc.universidad_id = $2)
         LEFT JOIN preparacion.lote_importacion li 
           ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         LEFT JOIN preparacion.pregunta_version pv 
           ON pv.lote_id = li.id AND pv.categoria_id = c.id
         WHERE pc.proceso_id = $1
         GROUP BY c.id, c.codigo, c.nombre, pc.orden
         ORDER BY pc.orden ASC`,
        [processId, filterUniId],
      );

      const porCategoria: BankCategorySummaryDto[] = catSummaryRes.map((r: any) => ({
        categoriaId: r.categoria_id,
        codigo: r.categoria_codigo,
        nombre: r.categoria_nombre,
        orden: r.categoria_orden,
        total: r.total,
      }));

      const totalVigente = porCategoria.reduce((acc, c) => acc + c.total, 0);

      // 5. Fetch questions page
      const pageRows = await manager.query(
        `SELECT 
           p.id AS pregunta_id,
           p.codigo_original,
           puc.universidad_id,
           pu.codigo_snapshot AS uni_codigo,
           pu.nombre_snapshot AS uni_nombre,
           c.id AS categoria_id,
           c.codigo AS categoria_codigo,
           c.nombre AS categoria_nombre,
           pc.orden AS categoria_orden,
           pv.id AS pregunta_version_id,
           pv.numero_version,
           pv.enunciado_cifrado,
           pv.enunciado_digest,
           pv.key_id,
           pv.key_version,
           pv.crypto_version,
           pv.created_at AS version_created_at,
           sp.estado AS seleccion_estado,
           sp.proceso_experto_id AS seleccion_experto_id
         FROM preparacion.proceso_universidad_categoria puc
         INNER JOIN preparacion.proceso_universidad pu ON pu.id = puc.proceso_universidad_id
         INNER JOIN preparacion.lote_importacion li 
           ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         INNER JOIN preparacion.pregunta_version pv 
           ON pv.lote_id = li.id
         INNER JOIN preparacion.pregunta p 
           ON p.id = pv.pregunta_id
         INNER JOIN preparacion.categoria_pregunta c 
           ON c.id = pv.categoria_id
         INNER JOIN preparacion.proceso_categoria pc 
           ON pc.proceso_id = puc.proceso_id AND pc.categoria_id = c.id
         LEFT JOIN preparacion.seleccion_pregunta sp
           ON sp.proceso_id = puc.proceso_id AND sp.pregunta_id = p.id AND sp.estado IN ('RESERVADA', 'CONFIRMADA')
         WHERE puc.proceso_id = $1
           AND puc.habilitada = true
           AND pu.habilitada = true
           AND ($2::uuid IS NULL OR c.id = $2)
           AND ($3::uuid IS NULL OR puc.universidad_id = $3)
           AND ($4::uuid[] IS NULL OR pv.proceso_categoria_id = ANY($4::uuid[]))
           AND (
             $5::text IS NULL OR
             ($5 = 'AVAILABLE' AND sp.id IS NULL) OR
             ($5 = 'RESERVED' AND sp.estado = 'RESERVADA') OR
             ($5 = 'CONFIRMED' AND sp.estado = 'CONFIRMADA')
           )
         ORDER BY pc.orden ASC, p.id ASC
         LIMIT $6 OFFSET $7`,
        [processId, catFilter, filterUniId, catIdsParam, selFilter, limit, offset],
      );

      // 6. Fetch alternatives in batch for all questions on the page
      const versionIds = pageRows.map((r: any) => r.pregunta_version_id);
      const alternativesByVersion = new Map<string, any[]>();

      if (versionIds.length > 0) {
        const altRows = await manager.query(
          `SELECT 
             id, pregunta_version_id, posicion,
             texto_cifrado, texto_digest, key_id, key_version, crypto_version
           FROM preparacion.alternativa
           WHERE pregunta_version_id = ANY($1::uuid[])
           ORDER BY pregunta_version_id ASC, posicion ASC`,
          [versionIds],
        );
        for (const alt of altRows) {
          const list = alternativesByVersion.get(alt.pregunta_version_id) || [];
          list.push(alt);
          alternativesByVersion.set(alt.pregunta_version_id, list);
        }
      }

      // 7. Decrypt only the questions and alternatives of the requested page
      const items: BankQuestionDto[] = [];
      for (const row of pageRows) {
        const decryptedEnunciado = await this.cryptoService.reveal(
          {
            ciphertext: row.enunciado_cifrado,
            digest: row.enunciado_digest,
            keyId: row.key_id,
            keyVersion: row.key_version,
            cryptoVersion: row.crypto_version,
          },
          {
            processId,
            questionVersionId: row.pregunta_version_id,
            field: 'enunciado',
            purpose: 'QUESTION_CONTENT',
          },
        );

        const alts = alternativesByVersion.get(row.pregunta_version_id) || [];
        const decryptedAlts: BankAlternativeDto[] = [];
        for (const alt of alts) {
          const decryptedTexto = await this.cryptoService.reveal(
            {
              ciphertext: alt.texto_cifrado,
              digest: alt.texto_digest,
              keyId: alt.key_id,
              keyVersion: alt.key_version,
              cryptoVersion: alt.crypto_version,
            },
            {
              processId,
              questionVersionId: row.pregunta_version_id,
              field: `alternativa_${alt.posicion}`,
              purpose: 'QUESTION_CONTENT',
            },
          );
          decryptedAlts.push({
            posicion: alt.posicion,
            texto: decryptedTexto,
          });
        }

        const selState: 'AVAILABLE' | 'RESERVED' | 'CONFIRMED' =
          row.seleccion_estado === 'CONFIRMADA'
            ? 'CONFIRMED'
            : row.seleccion_estado === 'RESERVADA'
            ? 'RESERVED'
            : 'AVAILABLE';

        const isReservedByMe =
          selState === 'RESERVED' && expertAssignmentId !== null && row.seleccion_experto_id === expertAssignmentId;
        const isConfirmedByMe =
          selState === 'CONFIRMED' && expertAssignmentId !== null && row.seleccion_experto_id === expertAssignmentId;

        items.push({
          id: row.pregunta_id,
          preguntaVersionId: row.pregunta_version_id,
          codigoOriginal: row.codigo_original,
          categoria: {
            id: row.categoria_id,
            codigo: row.categoria_codigo,
            nombre: row.categoria_nombre,
            orden: row.categoria_orden,
          },
          enunciado: decryptedEnunciado,
          alternativas: decryptedAlts,
          universidad: {
            id: row.universidad_id,
            codigo: row.uni_codigo,
            nombre: row.uni_nombre,
          },
          numeroVersion: row.numero_version,
          createdAt: new Date(row.version_created_at).toISOString(),
          selectionState: selState,
          isReservedByMe,
          isConfirmedByMe,
        });
      }

      // 8. Audit event: SUPERADMIN = 0 audit, others = audit safe metadata
      if (actor.user.rol_codigo !== 'SUPERADMIN') {
        const event: AuditEvent = {
          actor: { id: actor.user.id, role: actor.user.rol_codigo },
          action: 'processes.questions.list',
          outcome: 'SUCCESS',
          requestId,
          resourceId: processId,
          occurredAt: this.clock.now(),
        };
        await this.audit(manager, event);
      }

      const hasMore = offset + items.length < total;
      const nextCursor = hasMore ? encodeBankCursor(offset + limit, processId) : null;

      return {
        items,
        pagination: {
          limit,
          offset,
          cursor: query.cursor,
          nextCursor,
          hasMore,
          total,
        },
        resumen: {
          totalVigente,
          porCategoria,
        },
      };
    });
  }

  async getQuestionById(
    token: string,
    processId: string,
    questionId: string,
    requestId: string,
  ): Promise<BankQuestionDto> {
    return await this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, token);
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }

      const processRows = await manager.query(
        'SELECT id, estado FROM preparacion.proceso_examen WHERE id = $1',
        [processId],
      );
      if (!processRows || processRows.length === 0) {
        throw new ApiError(404, 'NOT_FOUND', 'Process not found');
      }
      const process = processRows[0];

      let userUniId: string | null = null;
      let expertAssignmentId: string | null = null;
      let expertProcesoCatIds: string[] | null = null;

      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'Las universidades no tienen acceso de consulta al banco de preguntas por razones de confidencialidad y custodia',
        );
      } else if (actor.user.rol_codigo === 'EXPERTO') {
        if (process.estado === 'BORRADOR' || process.estado === 'RECEPCION_PREGUNTAS') {
          throw new ApiError(
            409,
            'STAGE_NOT_ACTIVE',
            'Question bank is not available for experts until selection stage',
          );
        }
        const expRows = await manager.query(
          `SELECT pe.*, u.habilitado AS user_hab 
           FROM preparacion.proceso_experto pe 
           JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id 
           WHERE pe.proceso_id = $1 AND pe.usuario_id = $2`,
          [processId, actor.user.id],
        );
        if (!expRows[0] || !expRows[0].habilitado || !expRows[0].user_hab) {
          throw new ApiError(403, 'FORBIDDEN', 'Expert is not assigned or is disabled in this process');
        }
        expertAssignmentId = expRows[0].id;
        let isInGenerals = Boolean(expRows[0]?.avanzado_generales_at);
        if (!isInGenerals) {
          const advCheck = await manager.query(
            `SELECT completed_at, created_at FROM preparacion.registro_idempotencia 
             WHERE actor_id = $1 AND operation = 'processes.experts.advance_general' AND resource_id = $2 AND estado = 'COMPLETED'`,
            [actor.user.id, expertAssignmentId],
          );
          if (advCheck[0]) isInGenerals = true;
        }

        const catRows = await manager.query(
          `SELECT ec.proceso_categoria_id, pc.categoria_id, pc.comun 
           FROM preparacion.experto_categoria ec 
           JOIN preparacion.proceso_categoria pc ON pc.id = ec.proceso_categoria_id 
           WHERE ec.proceso_experto_id = $1 AND ec.habilitado = true AND pc.habilitada = true`,
          [expertAssignmentId],
        );
        const filteredCatRows = catRows.filter((r: any) => (isInGenerals ? Boolean(r.comun) : !r.comun));
        expertProcesoCatIds = filteredCatRows.map((r: any) => r.proceso_categoria_id);
      } else if (actor.user.rol_codigo !== 'SUPERADMIN' && actor.user.rol_codigo !== 'ADMIN') {
        throw new ApiError(403, 'FORBIDDEN', 'Action not allowed');
      }

      const rows = await manager.query(
        `SELECT 
           p.id AS pregunta_id,
           p.codigo_original,
           pu.universidad_id,
           pu.codigo_snapshot AS uni_codigo,
           pu.nombre_snapshot AS uni_nombre,
           c.id AS categoria_id,
           c.codigo AS categoria_codigo,
           c.nombre AS categoria_nombre,
           pc.orden AS categoria_orden,
           pv.id AS pregunta_version_id,
           pv.proceso_categoria_id,
           pv.numero_version,
           pv.enunciado_cifrado,
           pv.enunciado_digest,
           pv.key_id,
           pv.key_version,
           pv.crypto_version,
           pv.created_at AS version_created_at,
           sp.estado AS seleccion_estado,
           sp.proceso_experto_id AS seleccion_experto_id
         FROM preparacion.proceso_universidad_categoria puc
         INNER JOIN preparacion.proceso_universidad pu ON pu.id = puc.proceso_universidad_id
         INNER JOIN preparacion.lote_importacion li 
           ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         INNER JOIN preparacion.pregunta_version pv 
           ON pv.lote_id = li.id
         INNER JOIN preparacion.pregunta p 
           ON p.id = pv.pregunta_id
         INNER JOIN preparacion.categoria_pregunta c 
           ON c.id = pv.categoria_id
         INNER JOIN preparacion.proceso_categoria pc 
           ON pc.proceso_id = puc.proceso_id AND pc.categoria_id = c.id
         LEFT JOIN preparacion.seleccion_pregunta sp
           ON sp.proceso_id = puc.proceso_id AND sp.pregunta_id = p.id AND sp.estado IN ('RESERVADA', 'CONFIRMADA')
         WHERE puc.proceso_id = $1
           AND p.id = $2
           AND puc.habilitada = true
           AND pu.habilitada = true`,
        [processId, questionId],
      );

      if (!rows || rows.length === 0) {
        throw new ApiError(404, 'NOT_FOUND', 'Question not found in active bank');
      }
      const row = rows[0];

      // Anti-enumeration for UNIVERSIDAD role
      if (userUniId && row.universidad_id !== userUniId) {
        throw new ApiError(404, 'NOT_FOUND', 'Question not found in active bank');
      }

      // Check category assignment for EXPERTO role
      if (expertProcesoCatIds && !expertProcesoCatIds.includes(row.proceso_categoria_id)) {
        throw new ApiError(403, 'FORBIDDEN', 'Expert is not authorized for this question category');
      }

      const altRows = await manager.query(
        `SELECT 
           id, pregunta_version_id, posicion,
           texto_cifrado, texto_digest, key_id, key_version, crypto_version
         FROM preparacion.alternativa
         WHERE pregunta_version_id = $1
         ORDER BY posicion ASC`,
        [row.pregunta_version_id],
      );

      const decryptedEnunciado = await this.cryptoService.reveal(
        {
          ciphertext: row.enunciado_cifrado,
          digest: row.enunciado_digest,
          keyId: row.key_id,
          keyVersion: row.key_version,
          cryptoVersion: row.crypto_version,
        },
        {
          processId,
          questionVersionId: row.pregunta_version_id,
          field: 'enunciado',
          purpose: 'QUESTION_CONTENT',
        },
      );

      const decryptedAlts: BankAlternativeDto[] = [];
      for (const alt of altRows) {
        const decryptedTexto = await this.cryptoService.reveal(
          {
            ciphertext: alt.texto_cifrado,
            digest: alt.texto_digest,
            keyId: alt.key_id,
            keyVersion: alt.key_version,
            cryptoVersion: alt.crypto_version,
          },
          {
            processId,
            questionVersionId: row.pregunta_version_id,
            field: `alternativa_${alt.posicion}`,
            purpose: 'QUESTION_CONTENT',
          },
        );
        decryptedAlts.push({
          posicion: alt.posicion,
          texto: decryptedTexto,
        });
      }

      if (actor.user.rol_codigo !== 'SUPERADMIN') {
        const event: AuditEvent = {
          actor: { id: actor.user.id, role: actor.user.rol_codigo },
          action: 'processes.questions.read',
          outcome: 'SUCCESS',
          requestId,
          resourceId: questionId,
          occurredAt: this.clock.now(),
        };
        await this.audit(manager, event);
      }

      const selState: 'AVAILABLE' | 'RESERVED' | 'CONFIRMED' =
        row.seleccion_estado === 'CONFIRMADA'
          ? 'CONFIRMED'
          : row.seleccion_estado === 'RESERVADA'
          ? 'RESERVED'
          : 'AVAILABLE';

      const isReservedByMe =
        selState === 'RESERVED' && expertAssignmentId !== null && row.seleccion_experto_id === expertAssignmentId;
      const isConfirmedByMe =
        selState === 'CONFIRMED' && expertAssignmentId !== null && row.seleccion_experto_id === expertAssignmentId;

      return {
        id: row.pregunta_id,
        preguntaVersionId: row.pregunta_version_id,
        codigoOriginal: row.codigo_original,
        categoria: {
          id: row.categoria_id,
          codigo: row.categoria_codigo,
          nombre: row.categoria_nombre,
          orden: row.categoria_orden,
        },
        enunciado: decryptedEnunciado,
        alternativas: decryptedAlts,
        universidad: {
          id: row.universidad_id,
          codigo: row.uni_codigo,
          nombre: row.uni_nombre,
        },
        numeroVersion: row.numero_version,
        createdAt: new Date(row.version_created_at).toISOString(),
        selectionState: selState,
        isReservedByMe,
        isConfirmedByMe,
      };
    });
  }
}
