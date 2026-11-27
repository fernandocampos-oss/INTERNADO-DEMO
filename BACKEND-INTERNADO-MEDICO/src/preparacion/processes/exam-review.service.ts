import type { DataSource, EntityManager } from 'typeorm';
import { randomUUID, createHash } from 'crypto';
import { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import type { ActorRole } from '../services/authorization';
import { persistAudit } from '../services/audit-persistence';
import { CryptoService } from '../crypto';
import { IdempotencyStore, CommandIdentity } from '../services/idempotency';

export interface ReviewCategorySummaryDto {
  procesoCategoriaId: string;
  categoriaCodigo: string;
  categoriaNombre: string;
  orden: number;
  cuotaExamen: number;
  preguntasEfectivas: number;
  preguntasSustituidas: number;
  observacionesAbiertas: number;
  observacionesResueltas: number;
  completo: boolean;
}

export interface ReviewSummaryDto {
  procesoId: string;
  etapaActual: string;
  totalEsperado: number;
  totalEfectivo: number;
  totalSustituciones: number;
  totalObservaciones: number;
  observacionesAbiertas: number;
  observacionesResueltas: number;
  observacionesDescartadas: number;
  listoParaCierre: boolean;
  categorias: ReviewCategorySummaryDto[];
}

export interface ReviewQuestionItemDto {
  id: string;
  procesoCategoriaId: string;
  categoriaCodigo: string;
  categoriaNombre: string;
  categoriaOrden: number;
  codigoOriginal: string;
  universidadNombre: string;
  universidadCodigo: string;
  numeroVersion: number;
  esReemplazo: boolean;
  motivoSustitucion?: string;
  sustituidoEn?: string;
  totalObservaciones: number;
  observacionesAbiertas: number;
  tieneObservacionesAbiertas: boolean;
}

export interface ReviewAlternativeDto {
  posicion: number;
  texto: string;
}

export interface ReviewObservationDto {
  id: string;
  preguntaId: string;
  motivo: string;
  estado: 'ABIERTA' | 'SUBSANADA' | 'RECHAZADA' | 'DESCARTADA' | 'RESUELTA';
  creadoPor: {
    id: string;
    nombres: string;
    apellidos: string;
    rol: string;
  };
  creadoEn: string;
  resueltoPor?: {
    id: string;
    nombres: string;
    apellidos: string;
  } | null;
  resolucionMotivo?: string | null;
  resueltoEn?: string | null;
}

export interface ReviewQuestionDetailDto {
  id: string;
  preguntaVersionId: string;
  procesoCategoriaId: string;
  categoriaCodigo: string;
  categoriaNombre: string;
  codigoOriginal: string;
  universidadNombre: string;
  universidadCodigo: string;
  numeroVersion: number;
  esReemplazo: boolean;
  motivoSustitucion?: string;
  sustituidoEn?: string;
  enunciado: string;
  alternativas: ReviewAlternativeDto[];
  observaciones: ReviewObservationDto[];
}

export interface CreateObservationDto {
  motivo: string;
}

export interface ResolveObservationDto {
  estado: 'SUBSANADA' | 'RECHAZADA' | 'DESCARTADA' | 'RESUELTA';
  resolucionMotivo: string;
}

export interface SubstituteQuestionDto {
  preguntaDescartadaId: string;
  preguntaReemplazoId: string;
  observacionId?: string;
  motivo: string;
}

export interface ReplacementCandidateDto {
  preguntaId: string;
  codigoOriginal: string;
  universidadNombre: string;
  universidadCodigo: string;
  numeroVersion: number;
  createdAt: string;
}

export interface ReviewReadinessDto {
  listoParaCierre: boolean;
  totalEsperado: number;
  totalEfectivo: number;
  observacionesAbiertas: number;
  sustitucionesRealizadas: number;
  cuotasCompletas: boolean;
  categorias: {
    procesoCategoriaId: string;
    categoriaCodigo: string;
    categoriaNombre: string;
    cuota: number;
    efectivas: number;
    completo: boolean;
    observacionesAbiertas: number;
  }[];
  bloqueos: string[];
}

export interface ReviewQuestionsQuery {
  procesoCategoriaId?: string;
}

export class ExamReviewService {
  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly cryptoService: CryptoService,
    private readonly audit: typeof persistAudit = persistAudit,
    private readonly idempotencyStore?: IdempotencyStore,
  ) {}

  private assertToken(token: string | undefined): string {
    if (!token) throw new ApiError(401, 'UNAUTHORIZED', 'Missing authorization token');
    return token;
  }

  private async assertProcessInRevision(processId: string, manager: EntityManager): Promise<any> {
    const rows = await manager.query(
      'SELECT id, estado, nombre, anio, total_preguntas FROM preparacion.proceso_examen WHERE id = $1',
      [processId],
    );
    if (!rows || rows.length === 0) {
      throw new ApiError(404, 'PROCESS_NOT_FOUND', 'Proceso no encontrado');
    }
    const proc = rows[0];
    if (proc.estado !== 'REVISION_EXAMEN') {
      throw new ApiError(
        409,
        'STAGE_CONFLICT',
        `El proceso no se encuentra en etapa de REVISION_EXAMEN (etapa actual: ${proc.estado})`,
      );
    }
    return proc;
  }

  private async getExpertAssignedCategoryIds(
    processId: string,
    usuarioId: string,
    manager: EntityManager,
  ): Promise<string[]> {
    const rows = await manager.query(
      `SELECT ec.proceso_categoria_id
       FROM preparacion.experto_categoria ec
       JOIN preparacion.proceso_experto pe ON pe.id = ec.proceso_experto_id
       WHERE pe.proceso_id = $1 AND pe.usuario_id = $2 AND pe.habilitado = true AND ec.habilitado = true`,
      [processId, usuarioId],
    );
    return rows.map((r: any) => r.proceso_categoria_id);
  }

  private async logAuditIfRequired(
    actor: { id: string; role: ActorRole },
    action: string,
    resourceId: string,
    requestId: string,
    manager: EntityManager,
  ): Promise<void> {
    if (actor.role === 'SUPERADMIN') return;
    const event: AuditEvent = {
      actor,
      action,
      outcome: 'SUCCESS',
      requestId,
      resourceId,
      occurredAt: this.clock.now(),
    };
    await this.audit(manager, event);
  }

  async getReviewSummary(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<ReviewSummaryDto> {
    return this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }
      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Acceso denegado para rol UNIVERSIDAD');
      }

      const proc = await this.assertProcessInRevision(processId, manager);

      let expertCatIds: string[] | null = null;
      if (actor.user.rol_codigo === 'EXPERTO') {
        expertCatIds = await this.getExpertAssignedCategoryIds(processId, actor.user.id, manager);
      }

      const categories = await manager.query(
        `SELECT pc.id AS proceso_categoria_id, pc.cuota_examen, pc.orden,
                pc.codigo_snapshot AS categoria_codigo, pc.nombre_snapshot AS categoria_nombre
         FROM preparacion.proceso_categoria pc
         WHERE pc.proceso_id = $1 AND pc.habilitada = true
         ORDER BY pc.orden ASC`,
        [processId],
      );

      const effectiveStats = await manager.query(
        `WITH descartadas AS (
           SELECT pregunta_descartada_id AS id
           FROM preparacion.sustitucion_pregunta
           WHERE proceso_id = $1
         ),
         reemplazos AS (
           SELECT sp.pregunta_reemplazo_id AS pregunta_id, sp.proceso_categoria_id, true AS es_reemplazo
           FROM preparacion.sustitucion_pregunta sp
           WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
         ),
         confirmadas AS (
           SELECT sel.pregunta_id, sel.proceso_categoria_id, false AS es_reemplazo
           FROM preparacion.seleccion_pregunta sel
           WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
         ),
         efectivas AS (
           SELECT * FROM confirmadas
           UNION ALL
           SELECT * FROM reemplazos
         )
         SELECT 
           proceso_categoria_id,
           COUNT(*)::int AS efectivas,
           COUNT(*) FILTER (WHERE es_reemplazo = true)::int AS sustituidas
         FROM efectivas
         GROUP BY proceso_categoria_id`,
        [processId],
      );

      const statsMap = new Map<string, { efectivas: number; sustituidas: number }>();
      for (const s of effectiveStats) {
        statsMap.set(s.proceso_categoria_id, {
          efectivas: Number(s.efectivas),
          sustituidas: Number(s.sustituidas),
        });
      }

      const obsStats = await manager.query(
        `SELECT 
           pv.proceso_categoria_id,
           COUNT(*) FILTER (WHERE op.estado = 'ABIERTA')::int AS abiertas,
           COUNT(*) FILTER (WHERE op.estado IN ('SUBSANADA', 'RESUELTA'))::int AS resueltas,
           COUNT(*) FILTER (WHERE op.estado IN ('DESCARTADA', 'RECHAZADA'))::int AS descartadas,
           COUNT(*)::int AS total
         FROM preparacion.observacion_pregunta op
         JOIN preparacion.pregunta_version pv ON pv.id = op.pregunta_version_id
         WHERE op.proceso_id = $1
         GROUP BY pv.proceso_categoria_id`,
        [processId],
      );

      const obsMap = new Map<string, { abiertas: number; resueltas: number; descartadas: number; total: number }>();
      for (const o of obsStats) {
        obsMap.set(o.proceso_categoria_id, {
          abiertas: Number(o.abiertas),
          resueltas: Number(o.resueltas),
          descartadas: Number(o.descartadas),
          total: Number(o.total),
        });
      }

      const catDtos: ReviewCategorySummaryDto[] = [];
      let totalEsperado = 0;
      let totalEfectivo = 0;
      let totalSustituciones = 0;
      let totalObservaciones = 0;
      let observacionesAbiertas = 0;
      let observacionesResueltas = 0;
      let observacionesDescartadas = 0;

      for (const cat of categories) {
        const isAssigned = expertCatIds === null || expertCatIds.includes(cat.proceso_categoria_id);
        const s = statsMap.get(cat.proceso_categoria_id) || { efectivas: 0, sustituidas: 0 };
        const o = obsMap.get(cat.proceso_categoria_id) || { abiertas: 0, resueltas: 0, descartadas: 0, total: 0 };

        totalEsperado += Number(cat.cuota_examen);
        totalEfectivo += s.efectivas;
        totalSustituciones += s.sustituidas;
        totalObservaciones += o.total;
        observacionesAbiertas += o.abiertas;
        observacionesResueltas += o.resueltas;
        observacionesDescartadas += o.descartadas;

        if (isAssigned) {
          catDtos.push({
            procesoCategoriaId: cat.proceso_categoria_id,
            categoriaCodigo: cat.categoria_codigo,
            categoriaNombre: cat.categoria_nombre,
            orden: cat.orden,
            cuotaExamen: Number(cat.cuota_examen),
            preguntasEfectivas: s.efectivas,
            preguntasSustituidas: s.sustituidas,
            observacionesAbiertas: o.abiertas,
            observacionesResueltas: o.resueltas,
            completo: s.efectivas === Number(cat.cuota_examen),
          });
        }
      }

      const listoParaCierre =
        totalEfectivo === totalEsperado &&
        observacionesAbiertas === 0 &&
        categories.every((c: any) => (statsMap.get(c.proceso_categoria_id)?.efectivas ?? 0) === Number(c.cuota_examen));

      return {
        procesoId: processId,
        etapaActual: proc.estado,
        totalEsperado,
        totalEfectivo,
        totalSustituciones,
        totalObservaciones,
        observacionesAbiertas,
        observacionesResueltas,
        observacionesDescartadas,
        listoParaCierre,
        categorias: catDtos,
      };
    });
  }

  async listReviewQuestions(
    token: string | undefined,
    processId: string,
    query: ReviewQuestionsQuery,
    requestId: string,
  ): Promise<ReviewQuestionItemDto[]> {
    return this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }
      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Acceso denegado para rol UNIVERSIDAD');
      }

      await this.assertProcessInRevision(processId, manager);

      let expertCatIds: string[] | null = null;
      if (actor.user.rol_codigo === 'EXPERTO') {
        expertCatIds = await this.getExpertAssignedCategoryIds(processId, actor.user.id, manager);
        if (query.procesoCategoriaId && !expertCatIds.includes(query.procesoCategoriaId)) {
          throw new ApiError(403, 'FORBIDDEN', 'El miembro del Comité no tiene asignada esta categoría');
        }
      }

      const rows = await manager.query(
        `WITH descartadas AS (
           SELECT pregunta_descartada_id AS id
           FROM preparacion.sustitucion_pregunta
           WHERE proceso_id = $1
         ),
         reemplazos AS (
           SELECT 
             sp.pregunta_reemplazo_id AS pregunta_id,
             sp.proceso_categoria_id,
             true AS es_reemplazo,
             sp.motivo AS motivo_sustitucion,
             sp.sustituido_at AS sustituido_en
           FROM preparacion.sustitucion_pregunta sp
           WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
         ),
         confirmadas AS (
           SELECT 
             sel.pregunta_id,
             sel.proceso_categoria_id,
             false AS es_reemplazo,
             NULL::text AS motivo_sustitucion,
             NULL::timestamptz AS sustituido_en
           FROM preparacion.seleccion_pregunta sel
           WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
         ),
         efectivas AS (
           SELECT * FROM confirmadas
           UNION ALL
           SELECT * FROM reemplazos
         )
         SELECT 
           e.pregunta_id AS id,
           e.proceso_categoria_id,
           e.es_reemplazo,
           e.motivo_sustitucion,
           e.sustituido_en,
           pc.codigo_snapshot AS categoria_codigo,
           pc.nombre_snapshot AS categoria_nombre,
           pc.orden AS categoria_orden,
           p.codigo_original,
           pu.nombre_snapshot AS universidad_nombre,
           pu.codigo_snapshot AS universidad_codigo,
           pv.numero_version,
           (SELECT count(*)::int FROM preparacion.observacion_pregunta op 
            WHERE op.pregunta_id = e.pregunta_id AND op.proceso_id = $1) AS total_observaciones,
           (SELECT count(*)::int FROM preparacion.observacion_pregunta op 
            WHERE op.pregunta_id = e.pregunta_id AND op.proceso_id = $1 AND op.estado = 'ABIERTA') AS observaciones_abiertas
         FROM efectivas e
         JOIN preparacion.pregunta p ON p.id = e.pregunta_id
         JOIN preparacion.proceso_categoria pc ON pc.id = e.proceso_categoria_id
         JOIN preparacion.proceso_universidad_categoria puc 
           ON puc.proceso_id = $1 AND puc.proceso_categoria_id = e.proceso_categoria_id AND puc.habilitada = true
         JOIN preparacion.proceso_universidad pu ON pu.id = puc.proceso_universidad_id
         JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         JOIN preparacion.pregunta_version pv ON pv.lote_id = li.id AND pv.pregunta_id = p.id
         WHERE ($2::uuid IS NULL OR e.proceso_categoria_id = $2)
         ORDER BY pc.orden ASC, p.codigo_original ASC`,
        [processId, query.procesoCategoriaId || null],
      );

      const filteredRows = expertCatIds
        ? rows.filter((r: any) => expertCatIds!.includes(r.proceso_categoria_id))
        : rows;

      return filteredRows.map((r: any) => ({
        id: r.id,
        procesoCategoriaId: r.proceso_categoria_id,
        categoriaCodigo: r.categoria_codigo,
        categoriaNombre: r.categoria_nombre,
        categoriaOrden: r.categoria_orden,
        codigoOriginal: r.codigo_original,
        universidadNombre: r.universidad_nombre,
        universidadCodigo: r.universidad_codigo,
        numeroVersion: r.numero_version,
        esReemplazo: r.es_reemplazo,
        motivoSustitucion: r.motivo_sustitucion || undefined,
        sustituidoEn: r.sustituido_en ? new Date(r.sustituido_en).toISOString() : undefined,
        totalObservaciones: r.total_observaciones,
        observacionesAbiertas: r.observaciones_abiertas,
        tieneObservacionesAbiertas: r.observaciones_abiertas > 0,
      }));
    });
  }

  async getReviewQuestionDetail(
    token: string | undefined,
    processId: string,
    questionId: string,
    requestId: string,
  ): Promise<ReviewQuestionDetailDto> {
    return this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }
      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Acceso denegado para rol UNIVERSIDAD');
      }

      await this.assertProcessInRevision(processId, manager);

      const rows = await manager.query(
        `WITH descartadas AS (
           SELECT pregunta_descartada_id AS id
           FROM preparacion.sustitucion_pregunta
           WHERE proceso_id = $1
         ),
         reemplazos AS (
           SELECT 
             sp.pregunta_reemplazo_id AS pregunta_id,
             sp.proceso_categoria_id,
             true AS es_reemplazo,
             sp.motivo AS motivo_sustitucion,
             sp.sustituido_at AS sustituido_en
           FROM preparacion.sustitucion_pregunta sp
           WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
         ),
         confirmadas AS (
           SELECT 
             sel.pregunta_id,
             sel.proceso_categoria_id,
             false AS es_reemplazo,
             NULL::text AS motivo_sustitucion,
             NULL::timestamptz AS sustituido_en
           FROM preparacion.seleccion_pregunta sel
           WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
         ),
         efectivas AS (
           SELECT * FROM confirmadas
           UNION ALL
           SELECT * FROM reemplazos
         )
         SELECT 
           e.pregunta_id AS id,
           e.proceso_categoria_id,
           e.es_reemplazo,
           e.motivo_sustitucion,
           e.sustituido_en,
           pc.codigo_snapshot AS categoria_codigo,
           pc.nombre_snapshot AS categoria_nombre,
           p.codigo_original,
           pu.nombre_snapshot AS universidad_nombre,
           pu.codigo_snapshot AS universidad_codigo,
           pv.id AS pregunta_version_id,
           pv.numero_version,
           pv.enunciado_cifrado,
           pv.enunciado_digest,
           pv.key_id,
           pv.key_version,
           pv.crypto_version
         FROM efectivas e
         JOIN preparacion.pregunta p ON p.id = e.pregunta_id
         JOIN preparacion.proceso_categoria pc ON pc.id = e.proceso_categoria_id
         JOIN preparacion.proceso_universidad_categoria puc 
           ON puc.proceso_id = $1 AND puc.proceso_categoria_id = e.proceso_categoria_id AND puc.habilitada = true
         JOIN preparacion.proceso_universidad pu ON pu.id = puc.proceso_universidad_id
         JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         JOIN preparacion.pregunta_version pv ON pv.lote_id = li.id AND pv.pregunta_id = p.id
         WHERE e.pregunta_id = $2`,
        [processId, questionId],
      );

      if (!rows || rows.length === 0) {
        throw new ApiError(404, 'QUESTION_NOT_IN_REVIEW', 'La pregunta no forma parte del examen en revisión');
      }

      const q = rows[0];

      if (actor.user.rol_codigo === 'EXPERTO') {
        const expertCatIds = await this.getExpertAssignedCategoryIds(processId, actor.user.id, manager);
        if (!expertCatIds.includes(q.proceso_categoria_id)) {
          throw new ApiError(403, 'FORBIDDEN', 'El miembro del Comité no tiene asignada esta categoría');
        }
      }

      const decryptedEnunciado = await this.cryptoService.reveal(
        {
          ciphertext: q.enunciado_cifrado,
          digest: q.enunciado_digest,
          keyId: q.key_id,
          keyVersion: q.key_version,
          cryptoVersion: q.crypto_version,
        },
        {
          processId,
          questionVersionId: q.pregunta_version_id,
          field: 'enunciado',
          purpose: 'QUESTION_CONTENT',
        },
      );

      const alts = await manager.query(
        `SELECT posicion, texto_cifrado, texto_digest, key_id, key_version, crypto_version
         FROM preparacion.alternativa
         WHERE pregunta_version_id = $1
         ORDER BY posicion ASC`,
        [q.pregunta_version_id],
      );

      const decryptedAlts: ReviewAlternativeDto[] = [];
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
            questionVersionId: q.pregunta_version_id,
            field: `alternativa_${alt.posicion}`,
            purpose: 'QUESTION_CONTENT',
          },
        );
        decryptedAlts.push({
          posicion: alt.posicion,
          texto: decryptedTexto,
        });
      }

      const obsRows = await manager.query(
        `SELECT 
           op.id,
           op.pregunta_id,
           op.motivo,
           op.estado,
           op.created_at,
           op.resolucion_motivo,
           op.resuelto_at,
           uc.id AS creador_id,
           uc.nombres AS creador_nombres,
           uc.apellidos AS creador_apellidos,
           uc.rol_codigo AS creador_rol,
           ur.id AS resolutor_id,
           ur.nombres AS resolutor_nombres,
           ur.apellidos AS resolutor_apellidos
         FROM preparacion.observacion_pregunta op
         JOIN preparacion.usuario_aplicacion uc ON uc.id = op.creado_por
         LEFT JOIN preparacion.usuario_aplicacion ur ON ur.id = op.resuelto_por
         WHERE op.proceso_id = $1 AND op.pregunta_id = $2
         ORDER BY op.created_at ASC`,
        [processId, questionId],
      );

      const observaciones: ReviewObservationDto[] = obsRows.map((o: any) => ({
        id: o.id,
        preguntaId: o.pregunta_id,
        motivo: o.motivo,
        estado: o.estado,
        creadoPor: {
          id: o.creador_id,
          nombres: o.creador_nombres,
          apellidos: o.creador_apellidos,
          rol: o.creador_rol,
        },
        creadoEn: new Date(o.created_at).toISOString(),
        resueltoPor: o.resolutor_id
          ? {
              id: o.resolutor_id,
              nombres: o.resolutor_nombres,
              apellidos: o.resolutor_apellidos,
            }
          : null,
        resolucionMotivo: o.resolucion_motivo || null,
        resueltoEn: o.resuelto_at ? new Date(o.resuelto_at).toISOString() : null,
      }));

      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo as ActorRole },
        'processes.review.reveal_question',
        questionId,
        requestId,
        manager,
      );

      return {
        id: q.id,
        preguntaVersionId: q.pregunta_version_id,
        procesoCategoriaId: q.proceso_categoria_id,
        categoriaCodigo: q.categoria_codigo,
        categoriaNombre: q.categoria_nombre,
        codigoOriginal: q.codigo_original,
        universidadNombre: q.universidad_nombre,
        universidadCodigo: q.universidad_codigo,
        numeroVersion: q.numero_version,
        esReemplazo: q.es_reemplazo,
        motivoSustitucion: q.motivo_sustitucion || undefined,
        sustituidoEn: q.sustituido_en ? new Date(q.sustituido_en).toISOString() : undefined,
        enunciado: decryptedEnunciado,
        alternativas: decryptedAlts,
        observaciones,
      };
    });
  }

  async createObservation(
    token: string | undefined,
    processId: string,
    questionId: string,
    dto: CreateObservationDto,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<ReviewObservationDto> {
    if (!dto.motivo || typeof dto.motivo !== 'string') {
      throw new ApiError(400, 'INVALID_MOTIVO', 'El motivo de la observación es obligatorio');
    }
    const motivo = dto.motivo.trim();
    if (motivo.length < 10 || motivo.length > 1000) {
      throw new ApiError(
        400,
        'INVALID_MOTIVO_LENGTH',
        'El motivo de la observación debe tener entre 10 y 1000 caracteres',
      );
    }

    return this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }
      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Acceso denegado para rol UNIVERSIDAD');
      }

      let idemIdentity: CommandIdentity | undefined;
      if (idempotencyKey && this.idempotencyStore) {
        const fingerprint = createHash('sha256')
          .update(JSON.stringify({ processId, questionId, motivo }))
          .digest('hex');
        idemIdentity = {
          actorId: actor.user.id,
          operation: 'CREATE_OBSERVATION',
          key: idempotencyKey,
          fingerprint,
        };
        const claim = await this.idempotencyStore.claim(idemIdentity, manager);
        if (claim.status === 'REPLAY') {
          return claim.responsePayload as ReviewObservationDto;
        }
        if (claim.status === 'CONFLICT') {
          throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Clave de idempotencia usada con parámetros distintos');
        }
        if (claim.status === 'IN_PROGRESS') {
          throw new ApiError(409, 'OPERATION_IN_PROGRESS', 'Operación en curso con la misma clave de idempotencia');
        }
      }

      await this.assertProcessInRevision(processId, manager);

      const rows = await manager.query(
        `WITH descartadas AS (
           SELECT pregunta_descartada_id AS id
           FROM preparacion.sustitucion_pregunta
           WHERE proceso_id = $1
         ),
         reemplazos AS (
           SELECT sp.pregunta_reemplazo_id AS pregunta_id, sp.proceso_categoria_id
           FROM preparacion.sustitucion_pregunta sp
           WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
         ),
         confirmadas AS (
           SELECT sel.pregunta_id, sel.proceso_categoria_id
           FROM preparacion.seleccion_pregunta sel
           WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
         ),
         efectivas AS (
           SELECT * FROM confirmadas
           UNION ALL
           SELECT * FROM reemplazos
         )
         SELECT e.pregunta_id, e.proceso_categoria_id, pv.id AS pregunta_version_id
         FROM efectivas e
         JOIN preparacion.proceso_universidad_categoria puc 
           ON puc.proceso_id = $1 AND puc.proceso_categoria_id = e.proceso_categoria_id AND puc.habilitada = true
         JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         JOIN preparacion.pregunta_version pv ON pv.lote_id = li.id AND pv.pregunta_id = e.pregunta_id
         WHERE e.pregunta_id = $2`,
        [processId, questionId],
      );

      if (!rows || rows.length === 0) {
        throw new ApiError(404, 'QUESTION_NOT_IN_REVIEW', 'La pregunta no forma parte del examen en revisión');
      }

      const { proceso_categoria_id: procesoCategoriaId, pregunta_version_id: preguntaVersionId } = rows[0];

      if (actor.user.rol_codigo === 'EXPERTO') {
        const expertCatIds = await this.getExpertAssignedCategoryIds(processId, actor.user.id, manager);
        if (!expertCatIds.includes(procesoCategoriaId)) {
          throw new ApiError(403, 'FORBIDDEN', 'El miembro del Comité no tiene asignada esta categoría');
        }
      }

      const obsId = randomUUID();
      const createdAt = this.clock.now();

      await manager.query(
        `INSERT INTO preparacion.observacion_pregunta (
           id, proceso_id, pregunta_id, pregunta_version_id, creado_por, motivo, estado, created_at, updated_at, row_version
         ) VALUES ($1, $2, $3, $4, $5, $6, 'ABIERTA', $7, $7, 1)`,
        [obsId, processId, questionId, preguntaVersionId, actor.user.id, motivo, createdAt],
      );

      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo as ActorRole },
        'processes.review.create_observation',
        obsId,
        requestId,
        manager,
      );

      const userRow = await manager.query(
        'SELECT nombres, apellidos FROM preparacion.usuario_aplicacion WHERE id = $1',
        [actor.user.id],
      );
      const nombres = userRow[0]?.nombres || '';
      const apellidos = userRow[0]?.apellidos || '';

      const resultDto: ReviewObservationDto = {
        id: obsId,
        preguntaId: questionId,
        motivo,
        estado: 'ABIERTA',
        creadoPor: {
          id: actor.user.id,
          nombres,
          apellidos,
          rol: actor.user.rol_codigo,
        },
        creadoEn: createdAt.toISOString(),
        resueltoPor: null,
        resolucionMotivo: null,
        resueltoEn: null,
      };

      if (idemIdentity && this.idempotencyStore) {
        await this.idempotencyStore.complete(idemIdentity, obsId, 201, resultDto, manager);
      }

      return resultDto;
    });
  }

  async resolveObservation(
    token: string | undefined,
    processId: string,
    observacionId: string,
    dto: ResolveObservationDto,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<ReviewObservationDto> {
    const validStates = ['SUBSANADA', 'RECHAZADA', 'DESCARTADA', 'RESUELTA'];
    if (!dto.estado || !validStates.includes(dto.estado)) {
      throw new ApiError(400, 'INVALID_ESTADO', "El estado debe ser 'SUBSANADA', 'DESCARTADA', o 'RECHAZADA'");
    }

    if (!dto.resolucionMotivo || typeof dto.resolucionMotivo !== 'string') {
      throw new ApiError(400, 'INVALID_RESOLUCION_MOTIVO', 'El motivo de resolución es obligatorio');
    }
    const resolucionMotivo = dto.resolucionMotivo.trim();
    if (resolucionMotivo.length < 5 || resolucionMotivo.length > 1000) {
      throw new ApiError(
        400,
        'INVALID_RESOLUCION_MOTIVO_LENGTH',
        'El motivo de resolución debe tener entre 5 y 1000 caracteres',
      );
    }

    return this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }
      if (actor.user.rol_codigo === 'UNIVERSIDAD' || actor.user.rol_codigo === 'EXPERTO') {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'Solo administradores pueden resolver o descartar observaciones',
        );
      }

      let idemIdentity: CommandIdentity | undefined;
      if (idempotencyKey && this.idempotencyStore) {
        const fingerprint = createHash('sha256')
          .update(JSON.stringify({ processId, observacionId, estado: dto.estado, resolucionMotivo }))
          .digest('hex');
        idemIdentity = {
          actorId: actor.user.id,
          operation: 'RESOLVE_OBSERVATION',
          key: idempotencyKey,
          fingerprint,
        };
        const claim = await this.idempotencyStore.claim(idemIdentity, manager);
        if (claim.status === 'REPLAY') {
          return claim.responsePayload as ReviewObservationDto;
        }
        if (claim.status === 'CONFLICT') {
          throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Clave de idempotencia usada con parámetros distintos');
        }
        if (claim.status === 'IN_PROGRESS') {
          throw new ApiError(409, 'OPERATION_IN_PROGRESS', 'Operación en curso con la misma clave de idempotencia');
        }
      }

      await this.assertProcessInRevision(processId, manager);

      const rows = await manager.query(
        `SELECT op.*, 
                uc.nombres AS creador_nombres, uc.apellidos AS creador_apellidos, uc.rol_codigo AS creador_rol
         FROM preparacion.observacion_pregunta op
         JOIN preparacion.usuario_aplicacion uc ON uc.id = op.creado_por
         WHERE op.id = $1 AND op.proceso_id = $2
         FOR UPDATE`,
        [observacionId, processId],
      );

      if (!rows || rows.length === 0) {
        throw new ApiError(404, 'OBSERVATION_NOT_FOUND', 'Observación no encontrada en este proceso');
      }

      const obs = rows[0];
      if (obs.estado !== 'ABIERTA') {
        throw new ApiError(
          409,
          'OBSERVATION_ALREADY_RESOLVED',
          `La observación ya se encuentra en estado ${obs.estado}`,
        );
      }

      const resueltoAt = this.clock.now();
      // Map 'RESUELTA' to 'SUBSANADA' for the database check constraint
      const dbEstado = dto.estado === 'RESUELTA' ? 'SUBSANADA' : dto.estado;

      await manager.query(
        `UPDATE preparacion.observacion_pregunta
         SET estado = $1, resolucion_motivo = $2, resuelto_por = $3, resuelto_at = $4, updated_at = $4
         WHERE id = $5`,
        [dbEstado, resolucionMotivo, actor.user.id, resueltoAt, observacionId],
      );

      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo as ActorRole },
        'processes.review.resolve_observation',
        observacionId,
        requestId,
        manager,
      );

      const userRow = await manager.query(
        'SELECT nombres, apellidos FROM preparacion.usuario_aplicacion WHERE id = $1',
        [actor.user.id],
      );

      const resultDto: ReviewObservationDto = {
        id: obs.id,
        preguntaId: obs.pregunta_id,
        motivo: obs.motivo,
        estado: dbEstado as any,
        creadoPor: {
          id: obs.creado_por,
          nombres: obs.creador_nombres,
          apellidos: obs.creador_apellidos,
          rol: obs.creador_rol,
        },
        creadoEn: new Date(obs.created_at).toISOString(),
        resueltoPor: {
          id: actor.user.id,
          nombres: userRow[0]?.nombres || '',
          apellidos: userRow[0]?.apellidos || '',
        },
        resolucionMotivo,
        resueltoEn: resueltoAt.toISOString(),
      };

      if (idemIdentity && this.idempotencyStore) {
        await this.idempotencyStore.complete(idemIdentity, observacionId, 200, resultDto, manager);
      }

      return resultDto;
    });
  }

  async getReplacementCandidates(
    token: string | undefined,
    processId: string,
    procesoCategoriaId: string,
    requestId: string,
  ): Promise<ReplacementCandidateDto[]> {
    return this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }
      if (actor.user.rol_codigo === 'UNIVERSIDAD' || actor.user.rol_codigo === 'EXPERTO') {
        throw new ApiError(403, 'FORBIDDEN', 'Solo administradores pueden consultar reemplazos candidatos');
      }

      await this.assertProcessInRevision(processId, manager);

      const rows = await manager.query(
        `SELECT 
           p.id AS pregunta_id,
           p.codigo_original,
           pu.codigo_snapshot AS universidad_codigo,
           pu.nombre_snapshot AS universidad_nombre,
           pv.id AS pregunta_version_id,
           pv.numero_version,
           p.created_at
         FROM preparacion.proceso_universidad_categoria puc
         JOIN preparacion.proceso_universidad pu 
           ON pu.id = puc.proceso_universidad_id AND pu.habilitada = true
         JOIN preparacion.lote_importacion li 
           ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         JOIN preparacion.pregunta_version pv 
           ON pv.lote_id = li.id AND pv.proceso_categoria_id = $2
         JOIN preparacion.pregunta p 
           ON p.id = pv.pregunta_id
         WHERE puc.proceso_id = $1
           AND puc.proceso_categoria_id = $2
           AND puc.habilitada = true
           AND p.id NOT IN (
             SELECT sel.pregunta_id 
             FROM preparacion.seleccion_pregunta sel 
             WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA'
           )
           AND p.id NOT IN (
             SELECT sp.pregunta_reemplazo_id 
             FROM preparacion.sustitucion_pregunta sp 
             WHERE sp.proceso_id = $1
           )
           AND p.id NOT IN (
             SELECT sp.pregunta_descartada_id 
             FROM preparacion.sustitucion_pregunta sp 
             WHERE sp.proceso_id = $1
           )
         ORDER BY p.codigo_original ASC`,
        [processId, procesoCategoriaId],
      );

      return rows.map((r: any) => ({
        preguntaId: r.pregunta_id,
        codigoOriginal: r.codigo_original,
        universidadNombre: r.universidad_nombre,
        universidadCodigo: r.universidad_codigo,
        numeroVersion: r.numero_version,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    });
  }

  async substituteQuestion(
    token: string | undefined,
    processId: string,
    dto: SubstituteQuestionDto,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<any> {
    if (!dto.preguntaDescartadaId || !dto.preguntaReemplazoId) {
      throw new ApiError(
        400,
        'INVALID_SUBSTITUTION_DATA',
        'Se requiere preguntaDescartadaId y preguntaReemplazoId',
      );
    }
    if (dto.preguntaDescartadaId === dto.preguntaReemplazoId) {
      throw new ApiError(
        400,
        'SAME_QUESTION',
        'La pregunta de reemplazo no puede ser la misma que la pregunta descartada',
      );
    }

    if (!dto.motivo || typeof dto.motivo !== 'string') {
      throw new ApiError(400, 'INVALID_MOTIVO', 'El motivo del descarte/sustitución es obligatorio');
    }
    const motivo = dto.motivo.trim();
    if (motivo.length < 10 || motivo.length > 1000) {
      throw new ApiError(
        400,
        'INVALID_MOTIVO_LENGTH',
        'El motivo de sustitución debe tener entre 10 y 1000 caracteres',
      );
    }

    return this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }
      if (actor.user.rol_codigo === 'UNIVERSIDAD' || actor.user.rol_codigo === 'EXPERTO') {
        throw new ApiError(403, 'FORBIDDEN', 'Solo administradores pueden sustituir preguntas');
      }

      let idemIdentity: CommandIdentity | undefined;
      if (idempotencyKey && this.idempotencyStore) {
        const fingerprint = createHash('sha256')
          .update(
            JSON.stringify({
              processId,
              preguntaDescartadaId: dto.preguntaDescartadaId,
              preguntaReemplazoId: dto.preguntaReemplazoId,
              observacionId: dto.observacionId,
              motivo,
            }),
          )
          .digest('hex');
        idemIdentity = {
          actorId: actor.user.id,
          operation: 'SUBSTITUTE_QUESTION',
          key: idempotencyKey,
          fingerprint,
        };
        const claim = await this.idempotencyStore.claim(idemIdentity, manager);
        if (claim.status === 'REPLAY') {
          return claim.responsePayload;
        }
        if (claim.status === 'CONFLICT') {
          throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Clave de idempotencia usada con parámetros distintos');
        }
        if (claim.status === 'IN_PROGRESS') {
          throw new ApiError(409, 'OPERATION_IN_PROGRESS', 'Operación en curso con la misma clave de idempotencia');
        }
      }

      const procRows = await manager.query(
        'SELECT id, estado FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE',
        [processId],
      );
      if (!procRows || procRows.length === 0) {
        throw new ApiError(404, 'PROCESS_NOT_FOUND', 'Proceso no encontrado');
      }
      if (procRows[0].estado !== 'REVISION_EXAMEN') {
        throw new ApiError(
          409,
          'STAGE_CONFLICT',
          `El proceso no se encuentra en etapa de REVISION_EXAMEN (etapa actual: ${procRows[0].estado})`,
        );
      }

      // Check preguntaDescartadaId is currently in the effective set
      const discardedCheck = await manager.query(
        `WITH descartadas AS (
           SELECT pregunta_descartada_id AS id
           FROM preparacion.sustitucion_pregunta
           WHERE proceso_id = $1
         ),
         reemplazos AS (
           SELECT sp.pregunta_reemplazo_id AS pregunta_id, sp.proceso_categoria_id
           FROM preparacion.sustitucion_pregunta sp
           WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
         ),
         confirmadas AS (
           SELECT sel.pregunta_id, sel.proceso_categoria_id
           FROM preparacion.seleccion_pregunta sel
           WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
         ),
         efectivas AS (
           SELECT * FROM confirmadas
           UNION ALL
           SELECT * FROM reemplazos
         )
         SELECT e.pregunta_id, e.proceso_categoria_id, pv.id AS pregunta_version_id
         FROM efectivas e
         JOIN preparacion.proceso_universidad_categoria puc 
           ON puc.proceso_id = $1 AND puc.proceso_categoria_id = e.proceso_categoria_id AND puc.habilitada = true
         JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         JOIN preparacion.pregunta_version pv ON pv.lote_id = li.id AND pv.pregunta_id = e.pregunta_id
         WHERE e.pregunta_id = $2`,
        [processId, dto.preguntaDescartadaId],
      );

      if (!discardedCheck || discardedCheck.length === 0) {
        throw new ApiError(
          409,
          'QUESTION_NOT_IN_ACTIVE_EXAM',
          'La pregunta a descartar no forma parte activa del examen en revisión',
        );
      }

      const { proceso_categoria_id: procesoCategoriaId, pregunta_version_id: discardedVersionId } = discardedCheck[0];

      await manager.query(
        'SELECT id FROM preparacion.proceso_categoria WHERE id = $1 FOR UPDATE',
        [procesoCategoriaId],
      );

      const replacementCandidates = await manager.query(
        `SELECT p.id, pv.id AS pregunta_version_id
         FROM preparacion.proceso_universidad_categoria puc
         JOIN preparacion.lote_importacion li 
           ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         JOIN preparacion.pregunta_version pv 
           ON pv.lote_id = li.id AND pv.proceso_categoria_id = $2
         JOIN preparacion.pregunta p 
           ON p.id = pv.pregunta_id
         WHERE puc.proceso_id = $1
           AND puc.proceso_categoria_id = $2
           AND puc.habilitada = true
           AND p.id = $3
           AND p.id NOT IN (
             SELECT sel.pregunta_id 
             FROM preparacion.seleccion_pregunta sel 
             WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA'
           )
           AND p.id NOT IN (
             SELECT sp.pregunta_reemplazo_id 
             FROM preparacion.sustitucion_pregunta sp 
             WHERE sp.proceso_id = $1
           )
           AND p.id NOT IN (
             SELECT sp.pregunta_descartada_id 
             FROM preparacion.sustitucion_pregunta sp 
             WHERE sp.proceso_id = $1
           )`,
        [processId, procesoCategoriaId, dto.preguntaReemplazoId],
      );

      if (!replacementCandidates || replacementCandidates.length === 0) {
        throw new ApiError(
          409,
          'REPLACEMENT_NOT_ELIGIBLE',
          'La pregunta de reemplazo no es elegible (debe ser de la misma categoría, lote vigente, y no haber sido seleccionada ni descartada)',
        );
      }

      const replacementVersionId = replacementCandidates[0].pregunta_version_id;

      if (dto.observacionId) {
        const obsRows = await manager.query(
          `SELECT id, estado, pregunta_id 
           FROM preparacion.observacion_pregunta 
           WHERE id = $1 AND proceso_id = $2 
           FOR UPDATE`,
          [dto.observacionId, processId],
        );
        if (!obsRows || obsRows.length === 0) {
          throw new ApiError(404, 'OBSERVATION_NOT_FOUND', 'Observación vinculada no encontrada');
        }
        if (obsRows[0].pregunta_id !== dto.preguntaDescartadaId) {
          throw new ApiError(
            400,
            'OBSERVATION_MISMATCH',
            'La observación no corresponde a la pregunta descartada',
          );
        }
        if (obsRows[0].estado === 'ABIERTA') {
          await manager.query(
            `UPDATE preparacion.observacion_pregunta
             SET estado = 'DESCARTADA',
                 resolucion_motivo = $1,
                 resuelto_por = $2,
                 resuelto_at = $3,
                 updated_at = $3
             WHERE id = $4`,
            [
              `Pregunta sustituida por ${dto.preguntaReemplazoId}: ${motivo}`,
              actor.user.id,
              this.clock.now(),
              dto.observacionId,
            ],
          );
        }
      }

      await manager.query(
        `UPDATE preparacion.observacion_pregunta
         SET estado = 'DESCARTADA',
             resolucion_motivo = $1,
             resuelto_por = $2,
             resuelto_at = $3,
             updated_at = $3
         WHERE proceso_id = $4 AND pregunta_id = $5 AND estado = 'ABIERTA'`,
        [
          `Pregunta descartada y sustituida: ${motivo}`,
          actor.user.id,
          this.clock.now(),
          processId,
          dto.preguntaDescartadaId,
        ],
      );

      const sustitucionId = randomUUID();
      const createdAt = this.clock.now();

      await manager.query(
        `INSERT INTO preparacion.sustitucion_pregunta (
           id, proceso_id, proceso_categoria_id, observacion_id, pregunta_descartada_id,
           pregunta_descartada_version_id, pregunta_reemplazo_id, pregunta_reemplazo_version_id,
           motivo, sustituido_por, sustituido_at, created_at, row_version
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11, 1)`,
        [
          sustitucionId,
          processId,
          procesoCategoriaId,
          dto.observacionId || null,
          dto.preguntaDescartadaId,
          discardedVersionId,
          dto.preguntaReemplazoId,
          replacementVersionId,
          motivo,
          actor.user.id,
          createdAt,
        ],
      );

      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo as ActorRole },
        'processes.review.substitute_question',
        sustitucionId,
        requestId,
        manager,
      );

      const resultDto = {
        id: sustitucionId,
        procesoExamenId: processId,
        procesoCategoriaId,
        preguntaDescartadaId: dto.preguntaDescartadaId,
        preguntaReemplazoId: dto.preguntaReemplazoId,
        observacionId: dto.observacionId || null,
        motivoDescarte: motivo,
        createdAt: createdAt.toISOString(),
      };

      if (idemIdentity && this.idempotencyStore) {
        await this.idempotencyStore.complete(idemIdentity, sustitucionId, 201, resultDto, manager);
      }

      return resultDto;
    });
  }

  async getReviewReadiness(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<ReviewReadinessDto> {
    return this.source.transaction(async (manager) => {
      const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
      if (actor.type !== 'NORMAL') {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }
      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Acceso denegado para rol UNIVERSIDAD');
      }

      await this.assertProcessInRevision(processId, manager);

      const categories = await manager.query(
        `SELECT pc.id AS proceso_categoria_id, pc.cuota_examen, pc.orden,
                pc.codigo_snapshot AS categoria_codigo, pc.nombre_snapshot AS categoria_nombre
         FROM preparacion.proceso_categoria pc
         WHERE pc.proceso_id = $1 AND pc.habilitada = true
         ORDER BY pc.orden ASC`,
        [processId],
      );

      const effectiveStats = await manager.query(
        `WITH descartadas AS (
           SELECT pregunta_descartada_id AS id
           FROM preparacion.sustitucion_pregunta
           WHERE proceso_id = $1
         ),
         reemplazos AS (
           SELECT sp.pregunta_reemplazo_id AS pregunta_id, sp.proceso_categoria_id, true AS es_reemplazo
           FROM preparacion.sustitucion_pregunta sp
           WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
         ),
         confirmadas AS (
           SELECT sel.pregunta_id, sel.proceso_categoria_id, false AS es_reemplazo
           FROM preparacion.seleccion_pregunta sel
           WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
         ),
         efectivas AS (
           SELECT * FROM confirmadas
           UNION ALL
           SELECT * FROM reemplazos
         )
         SELECT 
           proceso_categoria_id,
           COUNT(*)::int AS efectivas,
           COUNT(*) FILTER (WHERE es_reemplazo = true)::int AS sustituidas
         FROM efectivas
         GROUP BY proceso_categoria_id`,
        [processId],
      );

      const statsMap = new Map<string, { efectivas: number; sustituidas: number }>();
      for (const s of effectiveStats) {
        statsMap.set(s.proceso_categoria_id, {
          efectivas: Number(s.efectivas),
          sustituidas: Number(s.sustituidas),
        });
      }

      const openObsStats = await manager.query(
        `WITH descartadas AS (
           SELECT pregunta_descartada_id AS id
           FROM preparacion.sustitucion_pregunta
           WHERE proceso_id = $1
         ),
         reemplazos AS (
           SELECT sp.pregunta_reemplazo_id AS pregunta_id, sp.proceso_categoria_id, true AS es_reemplazo
           FROM preparacion.sustitucion_pregunta sp
           WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
         ),
         confirmadas AS (
           SELECT sel.pregunta_id, sel.proceso_categoria_id, false AS es_reemplazo
           FROM preparacion.seleccion_pregunta sel
           WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
         ),
         efectivas AS (
           SELECT * FROM confirmadas
           UNION ALL
           SELECT * FROM reemplazos
         )
         SELECT 
           e.proceso_categoria_id,
           COUNT(op.id)::int AS abiertas
         FROM efectivas e
         JOIN preparacion.observacion_pregunta op 
           ON op.pregunta_id = e.pregunta_id AND op.proceso_id = $1 AND op.estado = 'ABIERTA'
         GROUP BY e.proceso_categoria_id`,
        [processId],
      );

      const openObsMap = new Map<string, number>();
      for (const o of openObsStats) {
        openObsMap.set(o.proceso_categoria_id, Number(o.abiertas));
      }

      const totalSustitucionesRow = await manager.query(
        'SELECT count(*)::int AS total FROM preparacion.sustitucion_pregunta WHERE proceso_id = $1',
        [processId],
      );
      const sustitucionesRealizadas = Number(totalSustitucionesRow[0]?.total || 0);

      const bloqueos: string[] = [];
      let totalEsperado = 0;
      let totalEfectivo = 0;
      let totalOpenObs = 0;

      const catDtos = categories.map((cat: any) => {
        const cuota = Number(cat.cuota_examen);
        const s = statsMap.get(cat.proceso_categoria_id) || { efectivas: 0, sustituidas: 0 };
        const catOpenObs = openObsMap.get(cat.proceso_categoria_id) || 0;

        totalEsperado += cuota;
        totalEfectivo += s.efectivas;
        totalOpenObs += catOpenObs;

        const completo = s.efectivas === cuota;
        if (!completo) {
          bloqueos.push(
            `La categoría ${cat.categoria_codigo} tiene ${s.efectivas}/${cuota} preguntas cubiertas`,
          );
        }
        if (catOpenObs > 0) {
          bloqueos.push(
            `La categoría ${cat.categoria_codigo} tiene ${catOpenObs} observación(es) abierta(s)`,
          );
        }

        return {
          procesoCategoriaId: cat.proceso_categoria_id,
          categoriaCodigo: cat.categoria_codigo,
          categoriaNombre: cat.categoria_nombre,
          cuota,
          efectivas: s.efectivas,
          completo,
          observacionesAbiertas: catOpenObs,
        };
      });

      if (totalEfectivo !== totalEsperado) {
        bloqueos.push(
          `El total de preguntas del examen (${totalEfectivo}) no coincide con el total requerido (${totalEsperado})`,
        );
      }

      const cuotasCompletas = catDtos.every((c: any) => c.completo);
      const listoParaCierre = bloqueos.length === 0;

      return {
        listoParaCierre,
        totalEsperado,
        totalEfectivo,
        observacionesAbiertas: totalOpenObs,
        sustitucionesRealizadas,
        cuotasCompletas,
        categorias: catDtos,
        bloqueos,
      };
    });
  }
}
