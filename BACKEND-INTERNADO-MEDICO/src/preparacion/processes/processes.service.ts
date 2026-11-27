import * as crypto from 'crypto';
import { randomUUID } from 'crypto';
import type { DataSource, EntityManager } from 'typeorm';
import { AuthService, SessionIdentity } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import { persistAudit } from '../services/audit-persistence';
import {
  computeProcessConfigDigest,
  generateProcessTemplateXlsx,
  generateCategoryTemplateXlsx,
  parseWorkbookInMemory,
  validateQuestionBatch,
  validateXlsxSecurity,
  QuestionsService,
} from '../questions';
import { CryptoService, FailClosedKeyProvider } from '../crypto';
import { IdempotencyStore, PostgresIdempotencyStore, CommandIdentity } from '../services/idempotency';
import {
  DashboardService,
  ProcessDashboardSummaryDto,
  ProcessDashboardCategoryDto,
  ProcessDashboardUniversityDto,
  ProcessDashboardMatrixDto,
  ProcessDashboardActivityDto,
  UniversityMyProgressDto,
  UniversityCategoryProgressDto,
} from './dashboard.service';
import {
  ExamReviewService,
  ReviewSummaryDto,
  ReviewCategorySummaryDto,
  ReviewQuestionItemDto,
  ReviewQuestionDetailDto,
  ReviewObservationDto,
  CreateObservationDto,
  ResolveObservationDto,
  SubstituteQuestionDto,
  ReplacementCandidateDto,
  ReviewReadinessDto,
  ReviewQuestionsQuery,
} from './exam-review.service';
import {
  ExamGenerationService,
  ExamGenerationSummaryDto,
  GenerationCategorySummaryDto,
} from './exam-generation.service';
import {
  TraceabilityService,
  TraceabilityItemDto,
  QuestionLineageDto,
  TraceabilityFilter,
} from '../traceability/traceability.service';
import {
  QuestionBankService,
  QuestionBankQuery,
  QuestionBankListResult,
  BankQuestionDto,
  BankCategorySummaryDto,
  BankSummaryDto,
  BankAlternativeDto,
} from './question-bank.service';
import { ModeBService, ModeBReadinessDto, ProtectedAnswerRevealDto } from '../mode-b';
import { ExamDocumentsService, GeneratedDocumentResult, PdfGeneratorService } from '../exam-documents';

export {
  ExamReviewService,
  ReviewSummaryDto,
  ReviewCategorySummaryDto,
  ReviewQuestionItemDto,
  ReviewQuestionDetailDto,
  ReviewObservationDto,
  CreateObservationDto,
  ResolveObservationDto,
  SubstituteQuestionDto,
  ReplacementCandidateDto,
  ReviewReadinessDto,
  ReviewQuestionsQuery,
  DashboardService,
  ProcessDashboardSummaryDto,
  ProcessDashboardCategoryDto,
  ProcessDashboardUniversityDto,
  ProcessDashboardMatrixDto,
  ProcessDashboardActivityDto,
  UniversityMyProgressDto,
  UniversityCategoryProgressDto,
  QuestionBankService,
  QuestionBankQuery,
  QuestionBankListResult,
  BankQuestionDto,
  BankCategorySummaryDto,
  BankSummaryDto,
  BankAlternativeDto,
};

import type {
  ProcessQuestionSelectionDto,
  SelectionCategoryProgressDto,
  SelectionProgressDto,
  MySelectionItemDto,
  MySelectionDto,
  ProcessExpertCategoryDto,
  ProcessExpertDto,
  AvailableExpertDto,
  SelectionCategoryConfigDto,
  ProcessReadinessCheckDto,
  ProcessSelectionConfigDto,
  ProcessReadinessDto,
  SelectionReadinessDto,
  ExpertMyAssignmentsDto,
  ProcessDto,
  ProcessDetailDto,
  ActiveOverrideDto,
  ProcessCategoryConfigDto,
  ProcessUniversityConfigDto,
  ProcessContentDto,
  ResponsibleDesignationDto,
  DeclarationAcceptanceDto,
  UniversityComplianceDto,
  UploadBatchDto,
  UploadBatchDetailDto,
  CorrectionRequestDto,
} from './process.types';
export * from './process.types';

import {
  processDto,
  computeProcessDetail,
  extractRow,
  mapProcessCategoryConfig,
  mapProcessUniversityConfig,
  mapResponsibleDesignation,
  mapDeclarationAcceptance,
  mapUploadBatch,
  mapUploadBatchDetail,
  mapCorrectionRequest,
} from './helpers/process-mappers';
import {
  evaluateReceptionReadiness,
  evaluateSelectionReadiness,
} from './helpers/process-readiness.helpers';
import {
  validateTransitionPreconditions,
  ensureProcessUniversityCategories,
} from './helpers/process-transition.rules';
import {
  assertSelectionOperativelyActive,
  buildSelectionProgressDto,
  buildMySelectionDto,
} from './helpers/expert-selection.helpers';
import {
  buildUniversityComplianceDto,
  buildProcessTemplate,
} from './helpers/university-reception.helpers';

export {
  processDto,
  computeProcessDetail,
  extractRow,
  mapProcessCategoryConfig,
  mapProcessUniversityConfig,
  mapResponsibleDesignation,
  mapDeclarationAcceptance,
  mapUploadBatch,
  mapUploadBatchDetail,
  mapCorrectionRequest,
};

const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Action not allowed');
const notFound = () => new ApiError(404, 'NOT_FOUND', 'Process not found');
const archivedProcessSuffix = ' [ELIMINADO]';

export class ProcessesService {
  private readonly dashboardService: DashboardService;
  private readonly questionBankService: QuestionBankService;
  private readonly examReviewService: ExamReviewService;
  private readonly examGenerationService: ExamGenerationService;
  private readonly traceabilityService: TraceabilityService;
  public readonly modeBService: ModeBService;
  public readonly examDocumentsService: ExamDocumentsService;

  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly audit: typeof persistAudit = persistAudit,
    private readonly cryptoService?: CryptoService,
    private readonly questionsService: QuestionsService = new QuestionsService(),
    private readonly idempotencyStore: IdempotencyStore = new PostgresIdempotencyStore(source),
    dashboardService?: DashboardService,
    questionBankService?: QuestionBankService,
    examReviewService?: ExamReviewService,
    examGenerationService?: ExamGenerationService,
    traceabilityService?: TraceabilityService,
    modeBService?: ModeBService,
    examDocumentsService?: ExamDocumentsService,
  ) {
    this.dashboardService = dashboardService || new DashboardService(source, clock);
    this.questionBankService =
      questionBankService ||
      new QuestionBankService(
        source,
        auth,
        clock,
        this.cryptoService || new CryptoService(new FailClosedKeyProvider()),
        audit,
      );
    this.examReviewService =
      examReviewService ||
      new ExamReviewService(
        source,
        auth,
        clock,
        this.cryptoService || new CryptoService(new FailClosedKeyProvider()),
        audit,
        this.idempotencyStore,
      );
    this.examGenerationService =
      examGenerationService ||
      new ExamGenerationService(source, auth, clock, audit, this.cryptoService);
    this.traceabilityService =
      traceabilityService ||
      new TraceabilityService(source, auth, clock, audit, this.cryptoService || new CryptoService(new FailClosedKeyProvider()));
    this.modeBService =
      modeBService ||
      new ModeBService(
        source,
        auth,
        clock,
        this.cryptoService || new CryptoService(new FailClosedKeyProvider()),
      );
    this.examDocumentsService =
      examDocumentsService ||
      new ExamDocumentsService(
        source,
        auth,
        clock,
        this.cryptoService || new CryptoService(new FailClosedKeyProvider()),
        new PdfGeneratorService(),
        audit,
      );
  }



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
      let mapped: any = error;
      const dbErr = error as { code?: string; message?: string };
      if (dbErr.code === '42501' && dbErr.message?.includes('Structural configuration is frozen')) {
        mapped = new ApiError(409, 'CONFIG_FROZEN', 'Structural configuration is frozen for this process');
      } else if (dbErr.code === '42501' && dbErr.message?.includes('Cannot transition back to BORRADOR')) {
        mapped = new ApiError(409, 'INVALID_TRANSITION', 'Cannot transition back to BORRADOR');
      } else if (dbErr.code === '42501' && dbErr.message?.includes('Invalid state transition')) {
        mapped = new ApiError(409, 'INVALID_TRANSITION', dbErr.message);
      } else if (dbErr.code === '42501' && dbErr.message?.includes('Declaration content is frozen after BORRADOR')) {
        mapped = new ApiError(409, 'STAGE_FROZEN', 'Declaration content is frozen after BORRADOR');
      } else if (dbErr.code === '42501' && dbErr.message?.includes('Declaration acceptances are immutable')) {
        mapped = new ApiError(409, 'IMMUTABLE_RECORD', 'Declaration acceptances are immutable');
      } else if (dbErr.code === '42501' && (
        dbErr.message?.includes('Expert is disabled') ||
        dbErr.message?.includes('Expert user is disabled') ||
        dbErr.message?.includes('Expert is not assigned') ||
        dbErr.message?.includes('Expert is disabled for this category') ||
        dbErr.message?.includes('Expert is not authorized for this category') ||
        dbErr.message?.includes('Expert assignment does not exist') ||
        dbErr.message?.includes('Expert assignment process mismatch')
      )) {
        mapped = new ApiError(403, 'FORBIDDEN', dbErr.message);
      } else if (dbErr.code === '42501' && dbErr.message?.includes('Category quota exceeded')) {
        mapped = new ApiError(409, 'CATEGORY_QUOTA_EXCEEDED', 'Category selection quota has already been reached');
      } else if (dbErr.code === '42501' && dbErr.message?.includes('Process is not in SELECCION_EXPERTOS stage')) {
        mapped = new ApiError(409, 'STAGE_NOT_ACTIVE', 'Question reservation is only allowed during SELECCION_EXPERTOS stage');
      } else if (dbErr.code === '42501' && dbErr.message?.includes('Question is already reserved')) {
        mapped = new ApiError(409, 'QUESTION_ALREADY_RESERVED', 'Question is already reserved by another expert');
      } else if (dbErr.code === '42501' && dbErr.message?.includes('Question is already confirmed')) {
        mapped = new ApiError(409, 'QUESTION_ALREADY_CONFIRMED', 'Question is already confirmed');
      } else if (dbErr.code === '42501' && (
        dbErr.message?.includes('Question version does not belong to active accepted batch') ||
        dbErr.message?.includes('Question version attributes mismatch')
      )) {
        mapped = new ApiError(409, 'INVALID_QUESTION_VERSION', dbErr.message);
      } else if (dbErr.code === '42501' && dbErr.message?.includes('Question version does not exist')) {
        mapped = new ApiError(404, 'NOT_FOUND', 'Question version does not exist');
      } else if (dbErr.code === '42501') {
        mapped = new ApiError(409, 'OPERATION_NOT_ALLOWED', dbErr.message || 'Operation not allowed');
      } else if (dbErr.code === '23503') {
        mapped = new ApiError(409, 'FOREIGN_KEY_VIOLATION', 'Referenced record does not exist or is in use');
      }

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

  private async assertProcessAccess(manager: EntityManager, actor: SessionIdentity, procesoId: string): Promise<void> {
    if (['SUPERADMIN', 'ADMIN'].includes(actor.user.rol_codigo)) return;

    if (actor.user.rol_codigo === 'UNIVERSIDAD') {
      const userUni = await manager.query(
        'SELECT universidad_id FROM preparacion.usuario_universidad WHERE usuario_id = $1',
        [actor.user.id],
      );
      if (!userUni[0]) throw notFound();

      const participation = await manager.query(
        'SELECT id FROM preparacion.proceso_universidad WHERE proceso_id = $1 AND universidad_id = $2 AND habilitada = true',
        [procesoId, userUni[0].universidad_id],
      );
      if (!participation[0]) throw notFound();
      return;
    }

    if (actor.user.rol_codigo === 'EXPERTO') {
      const expertAssignment = await manager.query(
        'SELECT id FROM preparacion.proceso_experto WHERE proceso_id = $1 AND usuario_id = $2 AND habilitado = true',
        [procesoId, actor.user.id],
      );
      if (!expertAssignment[0]) throw notFound();
      return;
    }

    throw forbidden();
  }

  list(token: string, requestId: string, limit: number, cursor?: string, anio?: number, estado?: string) {
    return this.execute(token, undefined, 'processes.list', requestId, async (manager, actor) => {
      let rows: any[] = [];

      if (['SUPERADMIN', 'ADMIN'].includes(actor.user.rol_codigo)) {
        rows = await manager.query(
          'SELECT * FROM preparacion.proceso_examen ' +
            'WHERE ($1::uuid IS NULL OR id > $1) AND ($2::integer IS NULL OR anio = $2) AND ($3::text IS NULL OR estado = $3) ' +
            'AND RIGHT(nombre, LENGTH($4::text)) <> $4::text ORDER BY id LIMIT $5',
          [cursor ?? null, anio ?? null, estado ?? null, archivedProcessSuffix, limit + 1],
        );
      } else if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        const userUni = await manager.query(
          'SELECT universidad_id FROM preparacion.usuario_universidad WHERE usuario_id = $1',
          [actor.user.id],
        );
        if (!userUni[0]) {
          return { data: { items: [], nextCursor: null } };
        }
        rows = await manager.query(
          'SELECT p.* FROM preparacion.proceso_examen p ' +
            'JOIN preparacion.proceso_universidad pu ON pu.proceso_id = p.id ' +
            'WHERE pu.universidad_id = $1 AND pu.habilitada = true ' +
            'AND ($2::uuid IS NULL OR p.id > $2) AND ($3::integer IS NULL OR p.anio = $3) AND ($4::text IS NULL OR p.estado = $4) ' +
            'AND RIGHT(p.nombre, LENGTH($5::text)) <> $5::text ORDER BY p.id LIMIT $6',
          [userUni[0].universidad_id, cursor ?? null, anio ?? null, estado ?? null, archivedProcessSuffix, limit + 1],
        );
      } else if (actor.user.rol_codigo === 'EXPERTO') {
        rows = await manager.query(
          'SELECT p.* FROM preparacion.proceso_examen p ' +
            'JOIN preparacion.proceso_experto pe ON pe.proceso_id = p.id ' +
            'WHERE pe.usuario_id = $1 AND pe.habilitado = true ' +
            'AND ($2::uuid IS NULL OR p.id > $2) AND ($3::integer IS NULL OR p.anio = $3) AND ($4::text IS NULL OR p.estado = $4) ' +
            'AND RIGHT(p.nombre, LENGTH($5::text)) <> $5::text ORDER BY p.id LIMIT $6',
          [actor.user.id, cursor ?? null, anio ?? null, estado ?? null, archivedProcessSuffix, limit + 1],
        );
      } else {
        throw forbidden();
      }

      const items = rows.slice(0, limit).map(processDto);
      return {
        data: {
          items,
          nextCursor: rows.length > limit ? items[items.length - 1].id : null,
        },
      };
    });
  }

  get(token: string, requestId: string, id: string) {
    return this.execute(token, id, 'processes.read', requestId, async (manager, actor) => {
      await this.assertProcessAccess(manager, actor, id);

      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [id]);
      if (!rows[0]) throw notFound();

      const activeOverrides = await manager.query(
        'SELECT * FROM preparacion.override_etapa WHERE proceso_id = $1 AND revocado_at IS NULL ORDER BY desde DESC LIMIT 1',
        [id],
      );

      const detail = computeProcessDetail(rows[0], activeOverrides[0] ?? null, this.clock.now());
      return { data: detail, resourceId: id };
    });
  }

  create(token: string, requestId: string, input: { nombre: string; anio: number }) {
    return this.execute(token, undefined, 'processes.create', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const nombre = input.nombre.trim();
      const anio = input.anio;
      if (!nombre || nombre.length > 255 || nombre.endsWith(archivedProcessSuffix)) throw new ApiError(400, 'INVALID_INPUT', 'Invalid process name');
      if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) throw new ApiError(400, 'INVALID_INPUT', 'Invalid process year');

      const id = randomUUID();
      const now = this.clock.now();
      const rows = await manager.query(
        'INSERT INTO preparacion.proceso_examen(id, nombre, anio, estado, zona_horaria, created_at, updated_at, row_version) ' +
          'VALUES($1, $2, $3, $4, $5, $6, $6, 1) RETURNING *',
        [id, nombre, anio, 'BORRADOR', 'America/Lima', now],
      );
      return { data: processDto(extractRow(rows)), resourceId: id };
    });
  }

  archive(token: string, requestId: string, id: string, expectedRevision: string) {
    return this.execute(token, id, 'processes.archive', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'SUPERADMIN') throw forbidden();
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];
      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      if (current.nombre.endsWith(archivedProcessSuffix)) throw new ApiError(409, 'PROCESS_ARCHIVED', 'Process already archived');
      if (current.nombre.length + archivedProcessSuffix.length > 255) {
        throw new ApiError(409, 'PROCESS_NAME_TOO_LONG', 'Process name is too long to archive');
      }
      const updated = await manager.query(
        'UPDATE preparacion.proceso_examen SET nombre = $1, row_version = $2, updated_at = $3 WHERE id = $4 RETURNING *',
        [current.nombre + archivedProcessSuffix, String(BigInt(current.row_version) + BigInt(1)), this.clock.now(), id],
      );
      return { data: processDto(extractRow(updated)), resourceId: id };
    });
  }

  patchMetadata(token: string, requestId: string, id: string, input: { nombre?: string; anio?: number }, expectedRevision: string) {
    return this.execute(token, id, 'processes.metadata.update', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];

      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      if (current.nombre.endsWith(archivedProcessSuffix) && input.nombre !== undefined) {
        throw new ApiError(409, 'PROCESS_ARCHIVED', 'Archived process name cannot be changed');
      }
      if (['CERRADO', 'GENERADO'].includes(current.estado)) throw new ApiError(409, 'PROCESS_CLOSED', 'Closed process metadata is read-only');

      if (input.anio !== undefined && current.estado !== 'BORRADOR' && input.anio !== current.anio) {
        throw new ApiError(409, 'CONFIG_FROZEN', 'Process year cannot be changed after draft');
      }

      const newNombre = input.nombre !== undefined ? input.nombre.trim() : current.nombre;
      const newAnio = input.anio !== undefined ? input.anio : current.anio;
      if (!newNombre || newNombre.length > 255 || (input.nombre !== undefined && newNombre.endsWith(archivedProcessSuffix))) {
        throw new ApiError(400, 'INVALID_INPUT', 'Invalid process name');
      }
      if (!Number.isInteger(newAnio) || newAnio < 2000 || newAnio > 2100) throw new ApiError(400, 'INVALID_INPUT', 'Invalid process year');

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      const now = this.clock.now();

      const updatedRows = await manager.query(
        'UPDATE preparacion.proceso_examen SET nombre = $1, anio = $2, row_version = $3, updated_at = $4 WHERE id = $5 RETURNING *',
        [newNombre, newAnio, nextRevision, now, id],
      );
      return { data: processDto(extractRow(updatedRows)), resourceId: id };
    });
  }

  putConfiguration(
    token: string,
    requestId: string,
    id: string,
    input: { totalPreguntas: number; numeroAlternativas: number; modo: 'A' | 'B'; zonaHoraria?: string },
    expectedRevision: string,
  ) {
    return this.execute(token, id, 'processes.configuration.update', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];

      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      if (current.estado !== 'BORRADOR') throw new ApiError(409, 'CONFIG_FROZEN', 'Structural configuration is frozen for this process');

      const { totalPreguntas, numeroAlternativas, modo, zonaHoraria = 'America/Lima' } = input;
      if (!Number.isInteger(totalPreguntas) || totalPreguntas <= 0) {
        throw new ApiError(400, 'INVALID_INPUT', 'Total questions must be positive integer');
      }
      if (!Number.isInteger(numeroAlternativas) || numeroAlternativas < 2 || numeroAlternativas > 10) {
        throw new ApiError(400, 'INVALID_INPUT', 'Number of alternatives must be between 2 and 10');
      }
      if (!['A', 'B'].includes(modo)) {
        throw new ApiError(400, 'INVALID_INPUT', 'Mode must be A or B');
      }

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      const now = this.clock.now();

      const updatedRows = await manager.query(
        'UPDATE preparacion.proceso_examen SET total_preguntas = $1, numero_alternativas = $2, modo = $3, zona_horaria = $4, row_version = $5, updated_at = $6 WHERE id = $7 RETURNING *',
        [totalPreguntas, numeroAlternativas, modo, zonaHoraria, nextRevision, now, id],
      );
      return { data: processDto(extractRow(updatedRows)), resourceId: id };
    });
  }

  putSchedule(
    token: string,
    requestId: string,
    id: string,
    input: { recepcionInicio: string; recepcionFin: string },
    expectedRevision: string,
  ) {
    return this.execute(token, id, 'processes.schedule.update', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];

      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      if (['CERRADO', 'GENERADO'].includes(current.estado)) throw new ApiError(409, 'PROCESS_CLOSED', 'Closed process schedule is read-only');

      const rStart = new Date(input.recepcionInicio);
      const rEnd = new Date(input.recepcionFin);
      if (isNaN(rStart.getTime()) || isNaN(rEnd.getTime())) {
        throw new ApiError(400, 'INVALID_INPUT', 'Invalid date format');
      }
      const sStart = new Date(rEnd);
      const sEnd = new Date(rEnd);
      const selectionEndDay = sEnd.getUTCDate();
      sEnd.setUTCDate(1);
      sEnd.setUTCMonth(sEnd.getUTCMonth() + 1);
      const lastDayOfMonth = new Date(Date.UTC(sEnd.getUTCFullYear(), sEnd.getUTCMonth() + 1, 0)).getUTCDate();
      sEnd.setUTCDate(Math.min(selectionEndDay, lastDayOfMonth));
      if (!(rStart < rEnd && rEnd <= sStart && sStart < sEnd)) {
        throw new ApiError(422, 'INVALID_SCHEDULE', 'Invalid schedule sequence: reception start < reception end');
      }

      if (['SELECCION_EXPERTOS', 'REVISION_EXAMEN'].includes(current.estado)) {
        // Cannot alter past reception dates
        if (current.recepcion_inicio && current.recepcion_inicio.getTime() !== rStart.getTime()) {
          throw new ApiError(422, 'INVALID_SCHEDULE', 'Cannot alter reception start date after stage has passed');
        }
      }

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      const now = this.clock.now();

      const updatedRows = await manager.query(
        'UPDATE preparacion.proceso_examen SET recepcion_inicio = $1, recepcion_fin = $2, seleccion_inicio = $3, seleccion_fin = $4, row_version = $5, updated_at = $6 WHERE id = $7 RETURNING *',
        [rStart, rEnd, sStart, sEnd, nextRevision, now, id],
      );
      return { data: processDto(extractRow(updatedRows)), resourceId: id };
    });
  }

  getCategories(token: string, requestId: string, id: string) {
    return this.execute(token, id, 'processes.categories.read', requestId, async (manager, actor) => {
      await this.assertProcessAccess(manager, actor, id);
      const rows = await manager.query(
        'SELECT * FROM preparacion.proceso_categoria WHERE proceso_id = $1 ORDER BY orden ASC',
        [id],
      );
      const items: ProcessCategoryConfigDto[] = rows.map(mapProcessCategoryConfig);
      return { data: { items }, resourceId: id };
    });
  }

  putCategories(
    token: string,
    requestId: string,
    id: string,
    categories: Array<{
      categoriaId: string;
      aportePorUniversidad: number;
      cuotaExamen: number;
      orden: number;
      comun?: boolean;
      habilitada?: boolean;
    }>,
    expectedRevision: string,
  ) {
    return this.execute(token, id, 'processes.categories.update', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];

      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      if (current.estado !== 'BORRADOR') throw new ApiError(409, 'CONFIG_FROZEN', 'Structural configuration is frozen for this process');

      if (!Array.isArray(categories) || categories.length === 0) {
        throw new ApiError(400, 'INVALID_INPUT', 'Categories list must not be empty');
      }

      // Check duplicates
      const seenCat = new Set<string>();
      const seenOrder = new Set<number>();
      for (const item of categories) {
        if (!item.categoriaId || typeof item.categoriaId !== 'string') {
          throw new ApiError(400, 'INVALID_INPUT', 'Valid categoriaId is required');
        }
        if (!Number.isInteger(item.aportePorUniversidad) || item.aportePorUniversidad <= 0) {
          throw new ApiError(400, 'INVALID_INPUT', 'aportePorUniversidad must be positive integer');
        }
        if (!Number.isInteger(item.cuotaExamen) || item.cuotaExamen <= 0) {
          throw new ApiError(400, 'INVALID_INPUT', 'cuotaExamen must be positive integer');
        }
        if (!Number.isInteger(item.orden) || item.orden <= 0) {
          throw new ApiError(400, 'INVALID_INPUT', 'orden must be positive integer');
        }
        if (seenCat.has(item.categoriaId)) throw new ApiError(400, 'INVALID_INPUT', 'Duplicate categoriaId in process categories');
        if (seenOrder.has(item.orden)) throw new ApiError(400, 'INVALID_INPUT', 'Duplicate order in process categories');
        seenCat.add(item.categoriaId);
        seenOrder.add(item.orden);
      }

      // Verify all categories exist and are enabled in catalog
      const catIds = Array.from(seenCat);
      const catalogRows = await manager.query(
        'SELECT id, codigo, nombre, habilitada FROM preparacion.categoria_pregunta WHERE id = ANY($1::uuid[])',
        [catIds],
      );
      if (catalogRows.length !== catIds.length) {
        throw new ApiError(422, 'CATEGORY_NOT_FOUND', 'One or more categories do not exist in catalog');
      }
      const catMap = new Map<string, { codigo: string; nombre: string; habilitada: boolean }>();
      for (const r of catalogRows) {
        if (!r.habilitada) throw new ApiError(422, 'CATEGORY_DISABLED', `Category ${r.codigo} is disabled in catalog`);
        catMap.set(r.id, { codigo: r.codigo, nombre: r.nombre, habilitada: r.habilitada });
      }

      // Replace categories
      await manager.query('DELETE FROM preparacion.proceso_categoria WHERE proceso_id = $1', [id]);

      const now = this.clock.now();
      for (const item of categories) {
        const catInfo = catMap.get(item.categoriaId)!;
        await manager.query(
          'INSERT INTO preparacion.proceso_categoria(id, proceso_id, categoria_id, codigo_snapshot, nombre_snapshot, aporte_por_universidad, cuota_examen, orden, comun, habilitada, created_at, updated_at) ' +
            'VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11)',
          [
            randomUUID(),
            id,
            item.categoriaId,
            catInfo.codigo,
            catInfo.nombre,
            item.aportePorUniversidad,
            item.cuotaExamen,
            item.orden,
            item.comun ?? false,
            item.habilitada ?? true,
            now,
          ],
        );
      }

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      await manager.query('UPDATE preparacion.proceso_examen SET row_version = $1, updated_at = $2 WHERE id = $3', [
        nextRevision,
        now,
        id,
      ]);

      const updatedList = await manager.query('SELECT * FROM preparacion.proceso_categoria WHERE proceso_id = $1 ORDER BY orden ASC', [
        id,
      ]);
      const resultItems: ProcessCategoryConfigDto[] = updatedList.map(mapProcessCategoryConfig);

      return { data: { items: resultItems, revision: nextRevision }, resourceId: id };
    });
  }

  getUniversities(token: string, requestId: string, id: string, conBanco = false) {
    return this.execute(token, id, 'processes.universities.read', requestId, async (manager, actor) => {
      await this.assertProcessAccess(manager, actor, id);
      const rows = await manager.query(
        `SELECT pu.* FROM preparacion.proceso_universidad pu
         WHERE pu.proceso_id = $1
           AND ($2::boolean = false OR (pu.habilitada = true AND EXISTS (
             SELECT 1 FROM preparacion.proceso_universidad_categoria puc
             JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
             JOIN preparacion.pregunta_version pv ON pv.lote_id = li.id AND pv.proceso_categoria_id = puc.proceso_categoria_id
             JOIN preparacion.proceso_categoria pc ON pc.id = puc.proceso_categoria_id AND pc.habilitada = true
             WHERE puc.proceso_universidad_id = pu.id AND puc.habilitada = true
           )))
         ORDER BY pu.nombre_snapshot ASC`,
        [id, conBanco],
      );
      const items: ProcessUniversityConfigDto[] = rows.map(mapProcessUniversityConfig);
      return { data: { items }, resourceId: id };
    });
  }

  putUniversities(token: string, requestId: string, id: string, universidadIds: string[], expectedRevision: string) {
    return this.execute(token, id, 'processes.universities.update', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];

      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      if (current.estado !== 'BORRADOR') throw new ApiError(409, 'CONFIG_FROZEN', 'Structural configuration is frozen for this process');

      if (!Array.isArray(universidadIds) || universidadIds.length === 0) {
        throw new ApiError(400, 'INVALID_INPUT', 'Universities list must not be empty');
      }

      const uniqueIds = Array.from(new Set(universidadIds));
      const uniRows = await manager.query(
        'SELECT id, codigo, nombre, habilitada FROM preparacion.universidad WHERE id = ANY($1::uuid[])',
        [uniqueIds],
      );
      if (uniRows.length !== uniqueIds.length) {
        throw new ApiError(422, 'UNIVERSITY_NOT_FOUND', 'One or more universities do not exist in catalog');
      }
      for (const u of uniRows) {
        if (!u.habilitada) throw new ApiError(422, 'UNIVERSITY_DISABLED', `University ${u.codigo} is disabled in catalog`);
      }

      // Replace universities
      await manager.query('DELETE FROM preparacion.proceso_universidad WHERE proceso_id = $1', [id]);

      const now = this.clock.now();
      for (const u of uniRows) {
        await manager.query(
          'INSERT INTO preparacion.proceso_universidad(id, proceso_id, universidad_id, codigo_snapshot, nombre_snapshot, habilitada, created_at, updated_at, row_version) ' +
            'VALUES($1, $2, $3, $4, $5, true, $6, $6, 1)',
          [randomUUID(), id, u.id, u.codigo, u.nombre, now],
        );
      }

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      await manager.query('UPDATE preparacion.proceso_examen SET row_version = $1, updated_at = $2 WHERE id = $3', [
        nextRevision,
        now,
        id,
      ]);

      const updatedList = await manager.query(
        'SELECT * FROM preparacion.proceso_universidad WHERE proceso_id = $1 ORDER BY nombre_snapshot ASC',
        [id],
      );
      const items: ProcessUniversityConfigDto[] = updatedList.map(mapProcessUniversityConfig);

      return { data: { items, revision: nextRevision }, resourceId: id };
    });
  }

  transition(token: string, requestId: string, id: string, input: { destino: string; motivo?: string; forzar?: boolean }, expectedRevision: string) {
    return this.execute(token, id, 'processes.transition', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];

      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');

      const destino = input.destino;
      const estadoActual = current.estado;
      const forzar = input.forzar === true;
      if (forzar && (estadoActual !== 'RECEPCION_PREGUNTAS' || destino !== 'SELECCION_EXPERTOS')) {
        throw new ApiError(400, 'INVALID_TRANSITION', 'Forced transition is only allowed from reception to committee selection');
      }

      const now = this.clock.now();
      const { newConfigFrozenAt, newSeleccionStartedAt } = forzar
        ? { newConfigFrozenAt: current.config_frozen_at, newSeleccionStartedAt: current.seleccion_started_at ?? now }
        : await validateTransitionPreconditions(manager, current, destino, now);

      // Revoke any active overrides from previous stage
      await manager.query(
        'UPDATE preparacion.override_etapa SET revocado_at = $1 WHERE proceso_id = $2 AND revocado_at IS NULL',
        [now, id],
      );

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));

      // Update process
      await manager.query(
        'UPDATE preparacion.proceso_examen SET estado = $1, config_frozen_at = $2, seleccion_started_at = $3, row_version = $4, updated_at = $5 WHERE id = $6',
        [destino, newConfigFrozenAt, newSeleccionStartedAt, nextRevision, now, id],
      );

      // Record transition history
      await manager.query(
        'INSERT INTO preparacion.transicion_proceso(id, proceso_id, desde, hasta, origen, actor_id, ocurrida_at, revision) ' +
          'VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        [randomUUID(), id, estadoActual, destino, 'MANUAL', actor.user.id, now, nextRevision],
      );

      const [updatedRow] = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [id]);
      const detail = computeProcessDetail(updatedRow, null, now);
      return { data: detail, resourceId: id };
    });
  }

  async ensureProcessUniversityCategories(manager: EntityManager, procesoId: string): Promise<void> {
    return ensureProcessUniversityCategories(manager, procesoId);
  }

  createStageOverride(
    token: string,
    requestId: string,
    id: string,
    input: { etapa: 'RECEPCION' | 'SELECCION'; accion: 'ABRIR' | 'CERRAR'; motivo: string },
    expectedRevision: string,
  ) {
    return this.execute(token, id, 'processes.stage_override.create', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) throw notFound();
      const current = rows[0];

      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');

      const { etapa, accion, motivo } = input;
      if (!['RECEPCION', 'SELECCION'].includes(etapa)) throw new ApiError(400, 'INVALID_INPUT', 'Invalid stage');
      if (!['ABRIR', 'CERRAR'].includes(accion)) throw new ApiError(400, 'INVALID_INPUT', 'Invalid action');
      if (!motivo || typeof motivo !== 'string' || !motivo.trim() || motivo.length > 500) {
        throw new ApiError(400, 'INVALID_INPUT', 'Reason is required (1-500 characters)');
      }

      if (etapa === 'RECEPCION' && !['BORRADOR', 'RECEPCION_PREGUNTAS'].includes(current.estado)) {
        throw new ApiError(409, 'STAGE_NOT_ACTIVE', 'Cannot override reception stage after it has concluded');
      }
      if (etapa === 'SELECCION' && !['RECEPCION_PREGUNTAS', 'SELECCION_EXPERTOS'].includes(current.estado)) {
        throw new ApiError(409, 'STAGE_NOT_ACTIVE', 'Cannot override selection stage outside reception or selection');
      }

      const now = this.clock.now();

      // Revoke any previous active override for this stage
      await manager.query(
        'UPDATE preparacion.override_etapa SET revocado_at = $1 WHERE proceso_id = $2 AND etapa = $3 AND revocado_at IS NULL',
        [now, id, etapa],
      );

      // Insert new override
      const overrideId = randomUUID();
      await manager.query(
        'INSERT INTO preparacion.override_etapa(id, proceso_id, etapa, accion, motivo, actor_id, desde, revocado_at) ' +
          'VALUES($1, $2, $3, $4, $5, $6, $7, NULL)',
        [overrideId, id, etapa, accion, motivo.trim(), actor.user.id, now],
      );

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      await manager.query('UPDATE preparacion.proceso_examen SET row_version = $1, updated_at = $2 WHERE id = $3', [
        nextRevision,
        now,
        id,
      ]);

      const [updatedRow] = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [id]);
      const [newOverride] = await manager.query('SELECT * FROM preparacion.override_etapa WHERE id = $1', [overrideId]);
      const detail = computeProcessDetail(updatedRow, newOverride, now);
      return { data: detail, resourceId: id };
    });
  }

  revokeStageOverride(token: string, requestId: string, procesoId: string, overrideId: string, expectedRevision: string) {
    return this.execute(token, procesoId, 'processes.stage_override.revoke', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [procesoId]);
      if (!rows[0]) throw notFound();
      const current = rows[0];

      if (String(current.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');

      const overrideRows = await manager.query(
        'SELECT * FROM preparacion.override_etapa WHERE id = $1 AND proceso_id = $2 AND revocado_at IS NULL',
        [overrideId, procesoId],
      );
      if (!overrideRows[0]) throw notFound();

      const now = this.clock.now();
      await manager.query('UPDATE preparacion.override_etapa SET revocado_at = $1 WHERE id = $2', [now, overrideId]);

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      await manager.query('UPDATE preparacion.proceso_examen SET row_version = $1, updated_at = $2 WHERE id = $3', [
        nextRevision,
        now,
        procesoId,
      ]);

      const [updatedRow] = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [procesoId]);
      const detail = computeProcessDetail(updatedRow, null, now);
      return { data: detail, resourceId: procesoId };
    });
  }

  getProcessContent(token: string, requestId: string, procesoId: string, tipo: string) {
    return this.execute(token, procesoId, 'processes.contents.read', requestId, async (manager, actor) => {
      const proc = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [procesoId]);
      if (!proc[0]) throw notFound();

      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        const uRes = await manager.query(
          'SELECT 1 FROM preparacion.proceso_universidad pu ' +
          'JOIN preparacion.usuario_universidad uu ON uu.universidad_id = pu.universidad_id ' +
          'WHERE uu.usuario_id = $1 AND pu.proceso_id = $2 AND pu.habilitada = true',
          [actor.user.id, procesoId],
        );
        if (!uRes[0]) throw notFound();
      } else if (actor.user.rol_codigo !== 'SUPERADMIN' && actor.user.rol_codigo !== 'ADMIN' && actor.user.rol_codigo !== 'EXPERTO') {
        throw new ApiError(403, 'FORBIDDEN', 'Insufficient permissions');
      }

      const rows = await manager.query(
        'SELECT pc.id, pc.proceso_id, pc.tipo, pc.vigente_desde, pc.vigente_hasta, ' +
        'cv.id AS version_id, cv.numero, cv.texto, cv.texto_digest, cv.publicada_at, ' +
        'cf.id AS contenido_id ' +
        'FROM preparacion.proceso_contenido pc ' +
        'JOIN preparacion.contenido_version cv ON cv.id = pc.contenido_version_id ' +
        'JOIN preparacion.contenido_funcional cf ON cf.id = cv.contenido_id ' +
        'WHERE pc.proceso_id = $1 AND pc.tipo = $2 AND pc.vigente_hasta IS NULL',
        [procesoId, tipo],
      );
      if (!rows[0]) {
        throw new ApiError(404, 'CONTENT_NOT_BOUND', `No active ${tipo} content bound to this process`);
      }
      const r = rows[0];
      const data: ProcessContentDto = {
        id: r.id,
        procesoId: r.proceso_id,
        tipo: r.tipo,
        contenidoId: r.contenido_id,
        versionId: r.version_id,
        numero: Number(r.numero),
        texto: r.texto,
        textoDigest: (r.texto_digest as Buffer).toString('hex'),
        publicadaAt: new Date(r.publicada_at).toISOString(),
        vigenteDesde: new Date(r.vigente_desde).toISOString(),
        vigenteHasta: r.vigente_hasta ? new Date(r.vigente_hasta).toISOString() : null,
      };
      return { data, resourceId: procesoId };
    });
  }

  bindProcessContent(token: string, requestId: string, procesoId: string, tipo: string, versionId: string, expectedRevision: string) {
    return this.execute(token, procesoId, 'processes.contents.bind', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [procesoId]);
      if (!rows[0]) throw notFound();
      const current = rows[0];

      if (String(current.row_version) !== expectedRevision) {
        throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      }

      if (tipo === 'DECLARACION' && current.estado !== 'BORRADOR') {
        throw new ApiError(409, 'STAGE_FROZEN', 'Declaration content can only be bound during BORRADOR');
      }

      const vRows = await manager.query(
        'SELECT cv.*, cf.tipo AS cf_tipo, cf.habilitado AS cf_habilitado ' +
        'FROM preparacion.contenido_version cv ' +
        'JOIN preparacion.contenido_funcional cf ON cf.id = cv.contenido_id ' +
        'WHERE cv.id = $1',
        [versionId],
      );
      if (!vRows[0]) {
        throw new ApiError(404, 'VERSION_NOT_FOUND', 'Content version not found');
      }
      const ver = vRows[0];
      if (ver.cf_tipo !== tipo) {
        throw new ApiError(422, 'TYPE_MISMATCH', `Content version type (${ver.cf_tipo}) does not match requested type (${tipo})`);
      }
      if (!ver.cf_habilitado) {
        throw new ApiError(422, 'CONTENT_DISABLED', 'Content is disabled');
      }

      const now = this.clock.now();

      await manager.query(
        'UPDATE preparacion.proceso_contenido SET vigente_hasta = $1 WHERE proceso_id = $2 AND tipo = $3 AND vigente_hasta IS NULL',
        [now, procesoId, tipo],
      );

      const bindingId = randomUUID();
      await manager.query(
        'INSERT INTO preparacion.proceso_contenido (id, proceso_id, contenido_version_id, tipo, vigente_desde, vigente_hasta, created_at) ' +
        'VALUES ($1, $2, $3, $4, $5, NULL, $5)',
        [bindingId, procesoId, versionId, tipo, now],
      );

      const nextRevision = String(BigInt(current.row_version) + BigInt(1));
      await manager.query('UPDATE preparacion.proceso_examen SET row_version = $1, updated_at = $2 WHERE id = $3', [
        nextRevision,
        now,
        procesoId,
      ]);

      const data: ProcessContentDto = {
        id: bindingId,
        procesoId,
        tipo,
        contenidoId: ver.contenido_id,
        versionId: ver.id,
        numero: Number(ver.numero),
        texto: ver.texto,
        textoDigest: (ver.texto_digest as Buffer).toString('hex'),
        publicadaAt: new Date(ver.publicada_at).toISOString(),
        vigenteDesde: now.toISOString(),
        vigenteHasta: null,
        revision: nextRevision,
      };

      return { data, resourceId: procesoId };
    });
  }

  getMyUniversityResponsible(token: string, requestId: string, procesoId: string) {
    return this.execute(token, procesoId, 'processes.responsible.read', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Only university users can access their university responsible');
      }

      const uniMembership = await manager.query(
        'SELECT pu.id AS proceso_universidad_id, pu.universidad_id ' +
        'FROM preparacion.usuario_universidad uu ' +
        'JOIN preparacion.proceso_universidad pu ON pu.universidad_id = uu.universidad_id AND pu.proceso_id = $2 AND pu.habilitada = true ' +
        'WHERE uu.usuario_id = $1',
        [actor.user.id, procesoId],
      );
      if (!uniMembership[0]) throw notFound();

      const procesoUniId = uniMembership[0].proceso_universidad_id;
      const respRows = await manager.query(
        'SELECT * FROM preparacion.designacion_responsable WHERE proceso_universidad_id = $1 AND finalizado_at IS NULL',
        [procesoUniId],
      );

      if (!respRows[0]) {
        return { data: null, resourceId: procesoId };
      }

      const dr = respRows[0];
      const data: ResponsibleDesignationDto = {
        id: dr.id,
        procesoUniversidadId: dr.proceso_universidad_id,
        usuarioId: dr.usuario_id,
        designadoPor: dr.designado_por,
        dniSnapshot: dr.dni_snapshot,
        nombresSnapshot: dr.nombres_snapshot,
        cargoSnapshot: dr.cargo_snapshot ?? null,
        telefonoSnapshot: dr.telefono_snapshot ?? null,
        correoSnapshot: dr.correo_snapshot ?? null,
        designadoAt: new Date(dr.designado_at).toISOString(),
        finalizadoAt: null,
        esTitularActual: dr.usuario_id === actor.user.id,
      };

      return { data, resourceId: dr.id };
    });
  }

  designateMyUniversityResponsible(
    token: string,
    requestId: string,
    procesoId: string,
    input: { usuarioId: string; cargo?: string; telefono?: string; correo?: string },
  ) {
    return this.execute(token, procesoId, 'processes.responsible.designate', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Only university users can designate responsible');
      }

      const uniMembership = await manager.query(
        'SELECT pu.id AS proceso_universidad_id, pu.universidad_id, pe.estado, pu.row_version AS pu_version, pe.row_version AS pe_version ' +
        'FROM preparacion.usuario_universidad uu ' +
        'JOIN preparacion.proceso_universidad pu ON pu.universidad_id = uu.universidad_id AND pu.proceso_id = $2 AND pu.habilitada = true ' +
        'JOIN preparacion.proceso_examen pe ON pe.id = pu.proceso_id ' +
        'WHERE uu.usuario_id = $1',
        [actor.user.id, procesoId],
      );
      if (!uniMembership[0]) throw notFound();

      const { proceso_universidad_id: procesoUniId, universidad_id: callerUniId, estado: procesoEstado } = uniMembership[0];

      if (procesoEstado !== 'BORRADOR' && procesoEstado !== 'RECEPCION_PREGUNTAS') {
        throw new ApiError(409, 'STAGE_CLOSED', 'Responsible designations are only permitted before SELECCION_EXPERTOS');
      }

      const targetRows = await manager.query(
        'SELECT u.id, u.dni, u.nombres, u.apellidos, u.cargo, u.telefono, u.correo_institucional, u.habilitado, u.rol_codigo, uu.universidad_id ' +
        'FROM preparacion.usuario_aplicacion u ' +
        'JOIN preparacion.usuario_universidad uu ON uu.usuario_id = u.id ' +
        'WHERE u.id = $1',
        [input.usuarioId],
      );

      if (!targetRows[0] || targetRows[0].rol_codigo !== 'UNIVERSIDAD' || targetRows[0].universidad_id !== callerUniId) {
        throw new ApiError(422, 'TARGET_NOT_ELIGIBLE', 'Target user must be a member with role UNIVERSIDAD of the same university');
      }

      const target = targetRows[0];
      if (!target.habilitado) {
        throw new ApiError(422, 'TARGET_DISABLED', 'Target user is disabled');
      }

      const now = this.clock.now();

      await manager.query(
        'UPDATE preparacion.designacion_responsable SET finalizado_at = $1 WHERE proceso_universidad_id = $2 AND finalizado_at IS NULL',
        [now, procesoUniId],
      );

      const dniSnapshot = target.dni;
      const nombresSnapshot = `${target.nombres} ${target.apellidos}`.trim();
      const cargoSnapshot = input.cargo !== undefined && input.cargo.trim() ? input.cargo.trim() : (target.cargo ?? null);
      const telefonoSnapshot = input.telefono !== undefined && input.telefono.trim() ? input.telefono.trim() : (target.telefono ?? null);
      const correoSnapshot = input.correo !== undefined && input.correo.trim() ? input.correo.trim() : (target.correo_institucional ?? null);

      const designationId = randomUUID();
      await manager.query(
        'INSERT INTO preparacion.designacion_responsable (' +
        'id, proceso_universidad_id, usuario_id, designado_por, dni_snapshot, nombres_snapshot, cargo_snapshot, telefono_snapshot, correo_snapshot, designado_at, finalizado_at, created_at) ' +
        'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NULL, $10)',
        [designationId, procesoUniId, target.id, actor.user.id, dniSnapshot, nombresSnapshot, cargoSnapshot, telefonoSnapshot, correoSnapshot, now],
      );


      const data: ResponsibleDesignationDto = {
        id: designationId,
        procesoUniversidadId: procesoUniId,
        usuarioId: target.id,
        designadoPor: actor.user.id,
        dniSnapshot,
        nombresSnapshot,
        cargoSnapshot,
        telefonoSnapshot,
        correoSnapshot,
        designadoAt: now.toISOString(),
        finalizadoAt: null,
        esTitularActual: target.id === actor.user.id,
      };

      return { data, resourceId: designationId };
    });
  }

  acceptDeclaration(
    token: string,
    requestId: string,
    procesoId: string,
    input: { versionId: string; digest: string; acepto: boolean },
  ) {
    return this.execute(token, procesoId, 'processes.declaration.accept', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Only university responsible can accept declaration');
      }

      if (input.acepto !== true) {
        throw new ApiError(400, 'ACCEPTANCE_REQUIRED', 'Must explicitly accept the declaration (acepto: true)');
      }

      const rows = await manager.query(
        'SELECT pu.id AS proceso_universidad_id, pe.estado, dr.id AS designacion_id, dr.usuario_id AS responsable_usuario_id ' +
        'FROM preparacion.usuario_universidad uu ' +
        'JOIN preparacion.proceso_universidad pu ON pu.universidad_id = uu.universidad_id AND pu.proceso_id = $2 AND pu.habilitada = true ' +
        'JOIN preparacion.proceso_examen pe ON pe.id = pu.proceso_id ' +
        'LEFT JOIN preparacion.designacion_responsable dr ON dr.proceso_universidad_id = pu.id AND dr.finalizado_at IS NULL ' +
        'WHERE uu.usuario_id = $1',
        [actor.user.id, procesoId],
      );
      if (!rows[0]) throw notFound();

      const info = rows[0];
      if (info.estado !== 'RECEPCION_PREGUNTAS') {
        throw new ApiError(409, 'STAGE_NOT_ACTIVE', 'Declaration acceptance is only permitted during RECEPCION_PREGUNTAS');
      }

      if (!info.designacion_id) {
        throw new ApiError(409, 'NO_RESPONSIBLE_DESIGNATED', 'No responsible designated for your university in this process');
      }

      if (info.responsable_usuario_id !== actor.user.id) {
        throw new ApiError(403, 'RESPONSIBLE_REQUIRED', 'Only the currently active official responsible can accept the declaration');
      }

      const boundRows = await manager.query(
        'SELECT pc.contenido_version_id, cv.texto_digest ' +
        'FROM preparacion.proceso_contenido pc ' +
        'JOIN preparacion.contenido_version cv ON cv.id = pc.contenido_version_id ' +
        'WHERE pc.proceso_id = $1 AND pc.tipo = $2 AND pc.vigente_hasta IS NULL',
        [procesoId, 'DECLARACION'],
      );
      if (!boundRows[0]) {
        throw new ApiError(409, 'DECLARATION_NOT_BOUND', 'No declaration content is currently bound to this process');
      }

      const bound = boundRows[0];
      if (bound.contenido_version_id !== input.versionId) {
        throw new ApiError(409, 'VERSION_MISMATCH', 'Accepted version does not match currently bound process declaration');
      }

      const expectedDigestHex = (bound.texto_digest as Buffer).toString('hex').toLowerCase();
      if (input.digest.toLowerCase() !== expectedDigestHex) {
        throw new ApiError(422, 'DIGEST_MISMATCH', 'Provided text digest does not match content version digest');
      }

      const prevAcc = await manager.query(
        'SELECT * FROM preparacion.aceptacion_declaracion WHERE designacion_id = $1 AND contenido_version_id = $2',
        [info.designacion_id, input.versionId],
      );
      if (prevAcc[0]) {
        throw new ApiError(409, 'ALREADY_ACCEPTED', 'Declaration has already been accepted for this designation');
      }

      const now = this.clock.now();
      const acceptanceId = randomUUID();

      await manager.query(
        'INSERT INTO preparacion.aceptacion_declaracion (id, designacion_id, proceso_id, usuario_id, contenido_version_id, texto_digest, aceptada_at, request_id) ' +
        'VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
        [acceptanceId, info.designacion_id, procesoId, actor.user.id, input.versionId, bound.texto_digest, now, requestId],
      );

      const data: DeclarationAcceptanceDto = {
        id: acceptanceId,
        designacionId: info.designacion_id,
        procesoId,
        usuarioId: actor.user.id,
        contenidoVersionId: input.versionId,
        textoDigest: expectedDigestHex,
        aceptadaAt: now.toISOString(),
        requestId,
      };

      return { data, resourceId: acceptanceId };
    });
  }

  getUniversityCompliance(token: string, requestId: string, procesoId: string, universidadId: string) {
    return this.execute(token, procesoId, 'processes.compliance.read', requestId, async (manager, actor) => {
      return buildUniversityComplianceDto(manager, procesoId, universidadId, actor);
    });
  }

  generateProcessTemplate(token: string, requestId: string, procesoId: string, categoriaId?: string) {
    return this.execute(token, procesoId, 'processes.template.download', requestId, async (manager, actor) => {
      await this.assertProcessAccess(manager, actor, procesoId);
      return buildProcessTemplate(manager, procesoId, actor, categoriaId);
    });
  }

  uploadQuestionBatch(
    token: string,
    requestId: string,
    procesoId: string,
    file: { originalname?: string; size: number; buffer: Buffer },
    idempotencyKey?: string,
    categoriaIdParam?: string,
  ) {
    return this.execute(token, procesoId, 'processes.uploads.create', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Only university users can upload question files');
      }

      if (!file || !file.buffer || !Buffer.isBuffer(file.buffer)) {
        throw new ApiError(400, 'INVALID_FILE', 'No file uploaded');
      }
      if (file.buffer.length === 0) {
        throw new ApiError(400, 'INVALID_FILE', 'Uploaded file is empty');
      }
      if (file.buffer.length > 5 * 1024 * 1024) {
        throw new ApiError(413, 'FILE_TOO_LARGE', 'El tamaño del archivo excede el límite permitido de 5 MB');
      }

      const originalName = (file.originalname || 'preguntas.xlsx').slice(0, 255);
      const sha256Buffer = crypto.createHash('sha256').update(new Uint8Array(file.buffer)).digest();
      const sha256Hex = sha256Buffer.toString('hex');
      const now = this.clock.now();

      let idemIdentity: CommandIdentity | null = null;
      if (idempotencyKey) {
        const fingerprint = crypto
          .createHash('sha256')
          .update(procesoId)
          .update(categoriaIdParam || '')
          .update(new Uint8Array(sha256Buffer))
          .digest('hex');
        idemIdentity = {
          actorId: actor.user.id,
          operation: 'POST /processes/:id/my-university/uploads',
          key: idempotencyKey,
          fingerprint,
        };
        const claim = await this.idempotencyStore.claim(idemIdentity, manager);
        if (claim.status === 'REPLAY') {
          return {
            data: claim.responsePayload,
            resourceId: claim.resourceId || undefined,
          };
        }
        if (claim.status === 'CONFLICT') {
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'La clave de idempotencia ya fue utilizada previamente con un archivo o parámetros diferentes',
          );
        }
        if (claim.status === 'IN_PROGRESS') {
          throw new ApiError(
            409,
            'OPERATION_IN_PROGRESS',
            'Existe una operación en curso con la misma clave de idempotencia',
          );
        }
      }

      // Retrieve university membership and process
      const uniRows = await manager.query(
        'SELECT pu.id AS proceso_universidad_id, pu.universidad_id, pu.habilitada, ' +
        '       pe.id AS proceso_id, pe.nombre AS proceso_nombre, pe.anio, pe.estado, pe.modo, ' +
        '       pe.numero_alternativas, pe.total_preguntas ' +
        'FROM preparacion.usuario_universidad uu ' +
        'JOIN preparacion.proceso_universidad pu ON pu.universidad_id = uu.universidad_id AND pu.proceso_id = $2 ' +
        'JOIN preparacion.proceso_examen pe ON pe.id = pu.proceso_id ' +
        'WHERE uu.usuario_id = $1',
        [actor.user.id, procesoId],
      );
      if (!uniRows || uniRows.length === 0) {
        throw notFound();
      }

      const uniInfo = uniRows[0];

      // Lock proceso_universidad
      const lockedPuRows = await manager.query(
        'SELECT id, universidad_id, habilitada FROM preparacion.proceso_universidad WHERE id = $1 FOR UPDATE',
        [uniInfo.proceso_universidad_id],
      );
      const pu = lockedPuRows[0];

      // Validate preconditions (titular responsible, sworn declaration, open reception window)
      await this.questionsService.validatePreconditions(manager, {
        procesoId,
        universidadId: pu.universidad_id,
        usuarioId: actor.user.id,
        now,
      });

      // Load active categories
      const catRows = await manager.query(
        'SELECT pc.id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot, ' +
        '       pc.orden, pc.aporte_por_universidad AS "aportePorUniversidad", pc.cuota_examen AS "cuotaExamen" ' +
        'FROM preparacion.proceso_categoria pc ' +
        'WHERE pc.proceso_id = $1 AND pc.habilitada = true ' +
        'ORDER BY pc.orden ASC, pc.codigo_snapshot ASC',
        [procesoId],
      );

      if (catRows.length === 0) {
        throw new ApiError(409, 'NO_ACTIVE_CATEGORIES', 'El proceso no cuenta con categorías activas');
      }

      // Security check on XLSX buffer (throws ApiError on any violation)
      validateXlsxSecurity(file.buffer);

      // Parse in memory
      let parsed: any;
      try {
        parsed = parseWorkbookInMemory(file.buffer);
      } catch (err: any) {
        if (err instanceof ApiError) throw err;
        throw new ApiError(400, 'MALFORMED_XLSX', err.message || 'Error al procesar el archivo Excel');
      }

      // Resolve category
      let targetCat: any = null;
      if (categoriaIdParam) {
        targetCat = catRows.find(
          (c: any) => c.id === categoriaIdParam || c.categoria_id === categoriaIdParam || c.codigo_snapshot.toUpperCase() === categoriaIdParam.toUpperCase(),
        );
      } else if (catRows.length === 1) {
        targetCat = catRows[0];
      }

      if (!targetCat && parsed.sheetName) {
        targetCat = catRows.find(
          (c: any) => c.codigo_snapshot.toUpperCase() === parsed.sheetName.trim().toUpperCase() ||
                      c.nombre_snapshot.toUpperCase() === parsed.sheetName.trim().toUpperCase(),
        );
      }

      if (!targetCat) {
        throw new ApiError(400, 'CATEGORY_REQUIRED', 'Debe especificar la categoría para la carga del archivo');
      }

      const procesoCategoriaId = targetCat.id;

      // Lock / retrieve proceso_universidad_categoria
      let pucRows = await manager.query(
        'SELECT id, proceso_universidad_id, proceso_categoria_id, lote_vigente_id, estado, habilitada ' +
        'FROM preparacion.proceso_universidad_categoria ' +
        'WHERE proceso_universidad_id = $1 AND proceso_categoria_id = $2 FOR UPDATE',
        [pu.id, procesoCategoriaId],
      );

      if (!pucRows || pucRows.length === 0) {
        const newPucId = randomUUID();
        await manager.query(
          'INSERT INTO preparacion.proceso_universidad_categoria (' +
          '  id, proceso_id, universidad_id, proceso_universidad_id, proceso_categoria_id, estado, habilitada, row_version, created_at, updated_at' +
          ') VALUES ($1, $2, $3, $4, $5, $6, $7, 1, $8, $8)',
          [newPucId, procesoId, pu.universidad_id, pu.id, procesoCategoriaId, 'PENDIENTE', true, now],
        );
        pucRows = await manager.query(
          'SELECT id, proceso_universidad_id, proceso_categoria_id, lote_vigente_id, estado, habilitada ' +
          'FROM preparacion.proceso_universidad_categoria ' +
          'WHERE id = $1 FOR UPDATE',
          [newPucId],
        );
      }

      const puc = pucRows[0];
      if (!puc.habilitada) {
        throw new ApiError(403, 'CATEGORY_DISABLED', 'Esta categoría se encuentra deshabilitada para esta universidad');
      }

      // Check whether initial upload or replacement
      let solicitudAprobada: { id: string; lote_anterior_id: string } | null = null;
      if (puc.lote_vigente_id) {
        const solRows = await manager.query(
          'SELECT id, lote_anterior_id, estado FROM preparacion.solicitud_correccion ' +
          "WHERE proceso_universidad_id = $1 AND proceso_categoria_id = $2 AND estado = 'APROBADA' FOR UPDATE",
          [pu.id, procesoCategoriaId],
        );
        if (!solRows || solRows.length === 0) {
          throw new ApiError(
            409,
            'BATCH_ALREADY_EXISTS',
            'Ya existe un lote oficial cargado para esta categoría. Se requiere una solicitud de corrección aprobada para realizar un reemplazo.',
          );
        }
        solicitudAprobada = solRows[0];
        if (solicitudAprobada && solicitudAprobada.lote_anterior_id !== puc.lote_vigente_id) {
          throw new ApiError(
            409,
            'CORRECTION_LOTE_MISMATCH',
            'El lote vigente actual de la categoría no coincide con el lote autorizado en la solicitud de corrección.',
          );
        }
      }

      // Calculate lote version for this category
      const verRows = await manager.query(
        'SELECT COALESCE(MAX(numero_version), 0) + 1 AS next_ver ' +
        'FROM preparacion.lote_importacion ' +
        'WHERE proceso_universidad_id = $1 AND proceso_categoria_id = $2',
        [pu.id, procesoCategoriaId],
      );
      const batchVersion = parseInt(verRows[0].next_ver, 10);

      // Validate question batch
      const validation = validateQuestionBatch({
        parsed,
        proceso: {
          id: procesoId,
          modo: uniInfo.modo,
          numeroAlternativas: uniInfo.numero_alternativas,
        },
        categoria: {
          id: targetCat.categoria_id,
          codigo: targetCat.codigo_snapshot,
          nombre: targetCat.nombre_snapshot,
          orden: targetCat.orden,
          aportePorUniversidad: targetCat.aportePorUniversidad,
          cuotaExamen: targetCat.cuotaExamen,
        },
        loteVersion: batchVersion,
      });

      if (!validation.valid) {
        throw new ApiError(422, 'VALIDATION_FAILED', 'El archivo contiene errores de validación', {
          errores: validation.errors,
        });
      }

      // Persist batch atomically
      const cryptoSvc = this.cryptoService ?? new CryptoService(new FailClosedKeyProvider());
      const persistResult = await this.questionsService.persistQuestionBatch(
        manager,
        cryptoSvc,
        {
          procesoId,
          universidadId: pu.universidad_id,
          usuarioId: actor.user.id,
          procesoCategoriaId,
          archivoNombreOriginal: originalName,
          archivoSizeBytes: file.buffer.length,
          archivoSha256: sha256Buffer,
          preguntas: validation.data,
          now,
          loteAnteriorId: solicitudAprobada ? solicitudAprobada.lote_anterior_id : undefined,
          solicitudId: solicitudAprobada ? solicitudAprobada.id : undefined,
        },
      );

      // If replacement, consume approved request
      if (solicitudAprobada) {
        await manager.query(
          'UPDATE preparacion.solicitud_correccion ' +
          "SET estado = 'CONSUMIDA', nuevo_lote_id = $1, consumida_at = $2, " +
          '    updated_at = $2, row_version = row_version + 1 ' +
          'WHERE id = $3',
          [persistResult.loteId, now, solicitudAprobada.id],
        );
      }

      const responsePayload = {
        loteId: persistResult.loteId,
        numeroVersion: persistResult.numeroVersion,
        conteoPreguntas: persistResult.conteoPreguntas,
        procesoCategoriaId,
        categoriaId: targetCat.categoria_id,
        categoriaCodigo: targetCat.codigo_snapshot,
        archivoNombreOriginal: originalName,
        archivoSizeBytes: file.buffer.length,
        archivoSha256Hex: sha256Hex,
        esReemplazo: Boolean(solicitudAprobada),
        createdAt: now.toISOString(),
      };

      if (idemIdentity) {
        await this.idempotencyStore.complete(
          idemIdentity,
          persistResult.loteId,
          201,
          responsePayload,
          manager,
        );
      }

      return {
        data: responsePayload,
        resourceId: persistResult.loteId,
      };
    });
  }


  declareEmptyCategory(
    token: string,
    requestId: string,
    procesoId: string,
    idempotencyKey?: string,
    categoriaIdParam?: string,
  ) {
    return this.execute(token, procesoId, 'processes.uploads.declare_empty', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'UNIVERSIDAD') {
        throw forbidden();
      }

      const now = this.clock.now();

      // Retrieve university membership and process
      const uniRows = await manager.query(
        'SELECT pu.id AS proceso_universidad_id, pu.universidad_id, pu.habilitada, ' +
        '       pe.id AS proceso_id, pe.nombre AS proceso_nombre, pe.estado ' +
        'FROM preparacion.usuario_universidad uu ' +
        'JOIN preparacion.proceso_universidad pu ON pu.universidad_id = uu.universidad_id AND pu.proceso_id = $2 ' +
        'JOIN preparacion.proceso_examen pe ON pe.id = pu.proceso_id ' +
        'WHERE uu.usuario_id = $1',
        [actor.user.id, procesoId],
      );
      if (!uniRows || uniRows.length === 0) {
        throw notFound();
      }

      const uniInfo = uniRows[0];
      const lockedPuRows = await manager.query(
        'SELECT id, universidad_id, habilitada FROM preparacion.proceso_universidad WHERE id = $1 FOR UPDATE',
        [uniInfo.proceso_universidad_id],
      );
      const pu = lockedPuRows[0];

      // Validate preconditions (titular responsible, sworn declaration, open reception window)
      await this.questionsService.validatePreconditions(manager, {
        procesoId,
        universidadId: pu.universidad_id,
        usuarioId: actor.user.id,
        now,
      });

      // Load active categories
      const catRows = await manager.query(
        'SELECT pc.id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot, ' +
        '       pc.orden, pc.aporte_por_universidad AS "aportePorUniversidad", pc.cuota_examen AS "cuotaExamen" ' +
        'FROM preparacion.proceso_categoria pc ' +
        'WHERE pc.proceso_id = $1 AND pc.habilitada = true ' +
        'ORDER BY pc.orden ASC, pc.codigo_snapshot ASC',
        [procesoId],
      );

      if (catRows.length === 0) {
        throw new ApiError(409, 'NO_ACTIVE_CATEGORIES', 'El proceso no cuenta con categorías activas');
      }

      let targetCat: any = null;
      if (categoriaIdParam) {
        targetCat = catRows.find(
          (c: any) => c.id === categoriaIdParam || c.categoria_id === categoriaIdParam || c.codigo_snapshot.toUpperCase() === categoriaIdParam.toUpperCase(),
        );
      } else if (catRows.length === 1) {
        targetCat = catRows[0];
      }

      if (!targetCat) {
        throw new ApiError(400, 'CATEGORY_REQUIRED', 'Debe especificar la categoría a declarar sin preguntas');
      }

      const procesoCategoriaId = targetCat.id;

      // Lock / retrieve proceso_universidad_categoria
      let pucRows = await manager.query(
        'SELECT id, proceso_universidad_id, proceso_categoria_id, lote_vigente_id, estado, habilitada ' +
        'FROM preparacion.proceso_universidad_categoria ' +
        'WHERE proceso_universidad_id = $1 AND proceso_categoria_id = $2 FOR UPDATE',
        [pu.id, procesoCategoriaId],
      );

      if (!pucRows || pucRows.length === 0) {
        const newPucId = randomUUID();
        await manager.query(
          'INSERT INTO preparacion.proceso_universidad_categoria (' +
          '  id, proceso_id, universidad_id, proceso_universidad_id, proceso_categoria_id, estado, habilitada, row_version, created_at, updated_at' +
          ') VALUES ($1, $2, $3, $4, $5, $6, $7, 1, $8, $8)',
          [newPucId, procesoId, pu.universidad_id, pu.id, procesoCategoriaId, 'PENDIENTE', true, now],
        );
        pucRows = await manager.query(
          'SELECT id, proceso_universidad_id, proceso_categoria_id, lote_vigente_id, estado, habilitada ' +
          'FROM preparacion.proceso_universidad_categoria ' +
          'WHERE id = $1 FOR UPDATE',
          [newPucId],
        );
      }

      const puc = pucRows[0];
      if (!puc.habilitada) {
        throw new ApiError(403, 'CATEGORY_DISABLED', 'Esta categoría se encuentra deshabilitada para esta universidad');
      }

      let solicitudAprobada: { id: string; lote_anterior_id: string } | null = null;
      if (puc.lote_vigente_id) {
        const solRows = await manager.query(
          'SELECT id, lote_anterior_id, estado FROM preparacion.solicitud_correccion ' +
          "WHERE proceso_universidad_id = $1 AND proceso_categoria_id = $2 AND estado = 'APROBADA' FOR UPDATE",
          [pu.id, procesoCategoriaId],
        );
        if (!solRows || solRows.length === 0) {
          throw new ApiError(
            409,
            'BATCH_ALREADY_EXISTS',
            'Ya existe un lote oficial o declaración registrada para esta categoría. Se requiere una solicitud de corrección aprobada para realizar un cambio.',
          );
        }
        solicitudAprobada = solRows[0];
        if (solicitudAprobada && solicitudAprobada.lote_anterior_id !== puc.lote_vigente_id) {
          throw new ApiError(
            409,
            'CORRECTION_LOTE_MISMATCH',
            'El lote vigente actual de la categoría no coincide con el lote autorizado en la solicitud de corrección.',
          );
        }
      }

      // Next batch version
      const verRows = await manager.query(
        'SELECT COALESCE(MAX(numero_version), 0) + 1 AS next_ver ' +
        'FROM preparacion.lote_importacion ' +
        'WHERE proceso_universidad_id = $1 AND proceso_categoria_id = $2',
        [pu.id, procesoCategoriaId],
      );
      const batchVersion = parseInt(verRows[0].next_ver, 10);

      // Active titular responsible and acceptance
      const respRow = await manager.query(
        'SELECT dr.id as designacion_id, ad.id as aceptacion_id ' +
        'FROM preparacion.designacion_responsable dr ' +
        'JOIN preparacion.aceptacion_declaracion ad ON ad.designacion_id = dr.id ' +
        'WHERE dr.proceso_universidad_id = $1 AND dr.finalizado_at IS NULL ORDER BY dr.designado_at DESC LIMIT 1',
        [pu.id],
      );
      if (!respRow || respRow.length === 0) {
        throw new ApiError(409, 'RESPONSIBLE_REQUIRED', 'No se encontró una designación vigente de responsable');
      }

      const rawDigestInput = `DECLARACION_SIN_PREGUNTAS_${pu.id}_${procesoCategoriaId}_v${batchVersion}_${now.toISOString()}`;
      const sha256Buffer = crypto.createHash('sha256').update(rawDigestInput).digest();
      const sha256Hex = sha256Buffer.toString('hex');
      const loteId = randomUUID();

      await manager.query(
        'INSERT INTO preparacion.lote_importacion (' +
        '  id, proceso_universidad_id, proceso_categoria_id, proceso_id, universidad_id, ' +
        '  designacion_id, aceptacion_id, numero_version, estado, recibido_at, aceptado_at, ' +
        '  conteo_preguntas, archivo_nombre_original, archivo_size_bytes, archivo_sha256, lote_anterior_id, cargado_por' +
        ') VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)',
        [
          loteId,
          pu.id,
          procesoCategoriaId,
          procesoId,
          pu.universidad_id,
          respRow[0].designacion_id,
          respRow[0].aceptacion_id,
          batchVersion,
          'ACEPTADO',
          now,
          now,
          0,
          'DECLARACION_SIN_PREGUNTAS',
          '0',
          sha256Buffer,
          solicitudAprobada ? solicitudAprobada.lote_anterior_id : null,
          actor.user.id,
        ],
      );

      // Update active batch pointer on proceso_universidad_categoria
      await manager.query(
        'UPDATE preparacion.proceso_universidad_categoria ' +
        "SET lote_vigente_id = $1, estado = 'CARGADO', updated_at = $2, row_version = row_version + 1 " +
        'WHERE id = $3',
        [loteId, now, puc.id],
      );

      if (solicitudAprobada) {
        await manager.query(
          'UPDATE preparacion.solicitud_correccion ' +
          "SET estado = 'CONSUMIDA', nuevo_lote_id = $1, consumida_at = $2, " +
          '    updated_at = $2, row_version = row_version + 1 ' +
          'WHERE id = $3',
          [loteId, now, solicitudAprobada.id],
        );
      }

      const responsePayload = {
        loteId,
        numeroVersion: batchVersion,
        conteoPreguntas: 0,
        procesoCategoriaId,
        categoriaId: targetCat.categoria_id,
        categoriaCodigo: targetCat.codigo_snapshot,
        archivoNombreOriginal: 'DECLARACION_SIN_PREGUNTAS',
        archivoSizeBytes: 0,
        archivoSha256Hex: sha256Hex,
        esReemplazo: Boolean(solicitudAprobada),
        esDeclaracionSinPreguntas: true,
        createdAt: now.toISOString(),
      };

      return {
        data: responsePayload,
        resourceId: loteId,
      };
    });
  }

  listProcessUploads(
    token: string,
    requestId: string,
    procesoId: string,
    queryUniId?: string,
    queryCategoriaId?: string,
  ) {
    return this.execute(token, procesoId, 'processes.uploads.list', requestId, async (manager, actor) => {
      let targetUniId: string | undefined;

      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        const uniRows = await manager.query(
          'SELECT universidad_id FROM preparacion.usuario_universidad WHERE usuario_id = $1',
          [actor.user.id],
        );
        if (!uniRows || uniRows.length === 0) throw notFound();
        targetUniId = uniRows[0].universidad_id;
      } else if (['SUPERADMIN', 'ADMIN'].includes(actor.user.rol_codigo)) {
        targetUniId = queryUniId;
      } else {
        throw forbidden();
      }

      let sql =
        'SELECT li.id, li.proceso_id, li.universidad_id, u.codigo AS universidad_codigo, u.nombre AS universidad_nombre, ' +
        '       li.proceso_categoria_id, pc.categoria_id, pc.codigo_snapshot AS categoria_codigo, pc.nombre_snapshot AS categoria_nombre, ' +
        '       li.numero_version, li.estado, li.recibido_at, li.aceptado_at, li.conteo_preguntas, ' +
        '       li.archivo_nombre_original, li.archivo_size_bytes, li.archivo_sha256, ' +
        '       li.lote_anterior_id, li.solicitud_id, li.created_at, ' +
        '       (puc.lote_vigente_id = li.id) AS es_vigente ' +
        'FROM preparacion.lote_importacion li ' +
        'JOIN preparacion.universidad u ON u.id = li.universidad_id ' +
        'JOIN preparacion.proceso_universidad pu ON pu.id = li.proceso_universidad_id ' +
        'LEFT JOIN preparacion.proceso_categoria pc ON pc.id = li.proceso_categoria_id ' +
        'LEFT JOIN preparacion.proceso_universidad_categoria puc ON puc.proceso_universidad_id = pu.id AND puc.proceso_categoria_id = li.proceso_categoria_id ' +
        'WHERE li.proceso_id = $1 ';
      const params: any[] = [procesoId];

      if (targetUniId) {
        params.push(targetUniId);
        sql += `AND li.universidad_id = $${params.length} `;
      }

      if (queryCategoriaId) {
        params.push(queryCategoriaId);
        sql += `AND (li.proceso_categoria_id = $${params.length} OR pc.categoria_id = $${params.length}) `;
      }

      sql += 'ORDER BY li.numero_version DESC NULLS LAST, li.recibido_at DESC';

      const rows = await manager.query(sql, params);

      const items: UploadBatchDto[] = rows.map(mapUploadBatch);

      return {
        data: items,
        resourceId: procesoId,
      };
    });
  }

  getProcessUploadDetail(
    token: string,
    requestId: string,
    procesoId: string,
    loteId: string,
  ) {
    return this.execute(token, loteId, 'processes.uploads.read', requestId, async (manager, actor) => {
      const rows = await manager.query(
        'SELECT li.id, li.proceso_id, li.universidad_id, u.codigo AS universidad_codigo, u.nombre AS universidad_nombre, ' +
        '       li.proceso_categoria_id, pc.categoria_id, pc.codigo_snapshot AS categoria_codigo, pc.nombre_snapshot AS categoria_nombre, ' +
        '       li.numero_version, li.estado, li.recibido_at, li.aceptado_at, li.conteo_preguntas, ' +
        '       li.archivo_nombre_original, li.archivo_size_bytes, li.archivo_sha256, ' +
        '       li.lote_anterior_id, li.solicitud_id, li.resumen_errores, li.created_at, ' +
        '       (puc.lote_vigente_id = li.id) AS es_vigente ' +
        'FROM preparacion.lote_importacion li ' +
        'JOIN preparacion.universidad u ON u.id = li.universidad_id ' +
        'JOIN preparacion.proceso_universidad pu ON pu.id = li.proceso_universidad_id ' +
        'LEFT JOIN preparacion.proceso_categoria pc ON pc.id = li.proceso_categoria_id ' +
        'LEFT JOIN preparacion.proceso_universidad_categoria puc ON puc.proceso_universidad_id = pu.id AND puc.proceso_categoria_id = li.proceso_categoria_id ' +
        'WHERE li.id = $1 AND li.proceso_id = $2',
        [loteId, procesoId],
      );

      if (!rows || rows.length === 0) throw notFound();
      const r = rows[0];

      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        const uniRows = await manager.query(
          'SELECT universidad_id FROM preparacion.usuario_universidad WHERE usuario_id = $1',
          [actor.user.id],
        );
        if (!uniRows || uniRows.length === 0 || uniRows[0].universidad_id !== r.universidad_id) {
          throw forbidden();
        }
      } else if (!['SUPERADMIN', 'ADMIN'].includes(actor.user.rol_codigo)) {
        throw forbidden();
      }

      const dto = mapUploadBatchDetail(r);

      return {
        data: dto,
        resourceId: r.id,
      };
    });
  }

  createCorrectionRequest(
    token: string,
    requestId: string,
    procesoId: string,
    input: { motivo: string; procesoCategoriaId?: string; categoriaId?: string },
    idempotencyKey?: string,
  ) {
    return this.execute(token, procesoId, 'processes.corrections.request', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'UNIVERSIDAD') {
        throw new ApiError(403, 'FORBIDDEN', 'Only university users can request corrections');
      }

      if (!input || typeof input.motivo !== 'string' || !input.motivo.trim()) {
        throw new ApiError(400, 'INVALID_INPUT', 'El motivo de la solicitud de corrección es obligatorio');
      }
      const motivo = input.motivo.trim();
      if (motivo.length > 1000) {
        throw new ApiError(400, 'INVALID_INPUT', 'El motivo no puede exceder los 1000 caracteres');
      }

      const catInput = input.procesoCategoriaId || input.categoriaId;

      let idemIdentity: CommandIdentity | null = null;
      if (idempotencyKey) {
        const fingerprint = crypto
          .createHash('sha256')
          .update(procesoId)
          .update(catInput || '')
          .update(motivo)
          .digest('hex');
        idemIdentity = {
          actorId: actor.user.id,
          operation: 'POST /processes/:id/my-university/correction-requests',
          key: idempotencyKey,
          fingerprint,
        };
        const claim = await this.idempotencyStore.claim(idemIdentity, manager);
        if (claim.status === 'REPLAY') {
          return {
            data: claim.responsePayload,
            resourceId: claim.resourceId || undefined,
          };
        }
        if (claim.status === 'CONFLICT') {
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'La clave de idempotencia ya fue utilizada previamente con un motivo o parámetros diferentes',
          );
        }
        if (claim.status === 'IN_PROGRESS') {
          throw new ApiError(
            409,
            'OPERATION_IN_PROGRESS',
            'Existe una operación en curso con la misma clave de idempotencia',
          );
        }
      }

      const uniRows = await manager.query(
        'SELECT pu.id AS proceso_universidad_id, pu.universidad_id, pu.habilitada, ' +
        '       pe.id AS proceso_id, pe.estado, pe.modo ' +
        'FROM preparacion.usuario_universidad uu ' +
        'JOIN preparacion.proceso_universidad pu ON pu.universidad_id = uu.universidad_id AND pu.proceso_id = $2 ' +
        'JOIN preparacion.proceso_examen pe ON pe.id = pu.proceso_id ' +
        'WHERE uu.usuario_id = $1',
        [actor.user.id, procesoId],
      );
      if (!uniRows || uniRows.length === 0) throw notFound();

      const uniInfo = uniRows[0];

      if (uniInfo.estado !== 'RECEPCION_PREGUNTAS') {
        throw new ApiError(
          409,
          'STAGE_CLOSED',
          'Las solicitudes de corrección solo están permitidas durante la etapa de recepción de preguntas',
        );
      }

      // Must be designated titular responsible
      const desRows = await manager.query(
        'SELECT id, usuario_id FROM preparacion.designacion_responsable ' +
        'WHERE proceso_universidad_id = $1 AND finalizado_at IS NULL',
        [uniInfo.proceso_universidad_id],
      );
      if (!desRows || desRows.length === 0 || desRows[0].usuario_id !== actor.user.id) {
        throw new ApiError(403, 'RESPONSIBLE_REQUIRED', 'Solo el responsable titular activo puede solicitar corrección');
      }

      // Lock proceso_universidad
      const puLocked = await manager.query(
        'SELECT id FROM preparacion.proceso_universidad WHERE id = $1 FOR UPDATE',
        [uniInfo.proceso_universidad_id],
      );
      const pu = puLocked[0];

      // Load active categories
      const catRows = await manager.query(
        'SELECT pc.id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot ' +
        'FROM preparacion.proceso_categoria pc ' +
        'WHERE pc.proceso_id = $1 AND pc.habilitada = true',
        [procesoId],
      );

      let targetCat: any = null;
      if (catInput) {
        targetCat = catRows.find(
          (c: any) => c.id === catInput || c.categoria_id === catInput || c.codigo_snapshot.toUpperCase() === catInput.toUpperCase(),
        );
      } else if (catRows.length === 1) {
        targetCat = catRows[0];
      }

      if (!targetCat) {
        throw new ApiError(400, 'CATEGORY_REQUIRED', 'Debe especificar la categoría para la solicitud de corrección');
      }

      const procesoCategoriaId = targetCat.id;

      // Lock proceso_universidad_categoria
      const pucRows = await manager.query(
        'SELECT id, lote_vigente_id, estado FROM preparacion.proceso_universidad_categoria ' +
        'WHERE proceso_universidad_id = $1 AND proceso_categoria_id = $2 FOR UPDATE',
        [pu.id, procesoCategoriaId],
      );

      if (!pucRows || pucRows.length === 0 || !pucRows[0].lote_vigente_id) {
        throw new ApiError(409, 'NO_BATCH_TO_CORRECT', 'No existe un lote oficial previo para esta categoría para solicitar corrección');
      }
      const puc = pucRows[0];

      // Check no active request exists for this category
      const existingReq = await manager.query(
        'SELECT id FROM preparacion.solicitud_correccion ' +
        "WHERE proceso_universidad_id = $1 AND proceso_categoria_id = $2 AND estado IN ('PENDIENTE', 'APROBADA')",
        [pu.id, procesoCategoriaId],
      );
      if (existingReq && existingReq.length > 0) {
        throw new ApiError(
          409,
          'ACTIVE_CORRECTION_REQUEST_EXISTS',
          'Ya existe una solicitud de corrección pendiente o aprobada para esta categoría',
        );
      }

      const now = this.clock.now();
      const solId = randomUUID();

      await manager.query(
        'INSERT INTO preparacion.solicitud_correccion ( ' +
        '  id, proceso_universidad_id, proceso_id, universidad_id, proceso_categoria_id, ' +
        '  lote_anterior_id, solicitante_id, motivo, estado, ' +
        '  created_at, updated_at, row_version ' +
        ') VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1)',
        [
          solId,
          pu.id,
          procesoId,
          uniInfo.universidad_id,
          procesoCategoriaId,
          puc.lote_vigente_id,
          actor.user.id,
          motivo,
          'PENDIENTE',
          now,
          now,
        ],
      );

      const dto: CorrectionRequestDto = {
        id: solId,
        procesoId,
        universidadId: uniInfo.universidad_id,
        procesoCategoriaId,
        categoriaId: targetCat.categoria_id,
        categoriaCodigo: targetCat.codigo_snapshot,
        categoriaNombre: targetCat.nombre_snapshot,
        loteAnteriorId: puc.lote_vigente_id,
        solicitanteId: actor.user.id,
        motivo,
        estado: 'PENDIENTE',
        resueltoPor: null,
        resueltoAt: null,
        respuestaMotivo: null,
        nuevoLoteId: null,
        consumidaAt: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        revision: '1',
      };

      if (idemIdentity) {
        await this.idempotencyStore.complete(
          idemIdentity,
          solId,
          201,
          dto,
          manager,
        );
      }

      return {
        data: dto,
        resourceId: solId,
      };
    });
  }

  listCorrectionRequests(
    token: string,
    requestId: string,
    procesoId: string,
    queryUniId?: string,
    queryEstado?: string,
  ) {
    return this.execute(token, procesoId, 'processes.corrections.list', requestId, async (manager, actor) => {
      let targetUniId: string | undefined;

      if (actor.user.rol_codigo === 'UNIVERSIDAD') {
        const uniRows = await manager.query(
          'SELECT universidad_id FROM preparacion.usuario_universidad WHERE usuario_id = $1',
          [actor.user.id],
        );
        if (!uniRows || uniRows.length === 0) throw notFound();
        targetUniId = uniRows[0].universidad_id;
      } else if (['SUPERADMIN', 'ADMIN'].includes(actor.user.rol_codigo)) {
        targetUniId = queryUniId;
      } else {
        throw forbidden();
      }

      let sql =
        'SELECT sc.id, sc.proceso_id, sc.universidad_id, sc.proceso_universidad_id, sc.proceso_categoria_id, sc.lote_anterior_id, sc.solicitante_id, ' +
        '       sc.motivo, sc.estado, sc.resuelto_por, sc.resuelto_at, sc.respuesta_motivo, ' +
        '       sc.nuevo_lote_id, sc.consumida_at, sc.created_at, sc.updated_at, sc.row_version, ' +
        '       u.codigo AS universidad_codigo, u.nombre AS universidad_nombre, ' +
        "       us.dni AS solicitante_dni, (us.nombres || ' ' || us.apellidos) AS solicitante_nombre, " +
        "       CASE WHEN ur.id IS NOT NULL THEN (ur.nombres || ' ' || ur.apellidos) ELSE NULL END AS resuelto_por_nombre, " +
        '       pc.categoria_id, pc.codigo_snapshot AS categoria_codigo, pc.nombre_snapshot AS categoria_nombre ' +
        'FROM preparacion.solicitud_correccion sc ' +
        'JOIN preparacion.universidad u ON u.id = sc.universidad_id ' +
        'JOIN preparacion.usuario_aplicacion us ON us.id = sc.solicitante_id ' +
        'LEFT JOIN preparacion.usuario_aplicacion ur ON ur.id = sc.resuelto_por ' +
        'LEFT JOIN preparacion.proceso_categoria pc ON pc.id = sc.proceso_categoria_id ' +
        'WHERE sc.proceso_id = $1 ';
      const params: any[] = [procesoId];

      if (targetUniId) {
        params.push(targetUniId);
        sql += `AND sc.universidad_id = $${params.length} `;
      }

      if (queryEstado) {
        params.push(queryEstado);
        sql += `AND sc.estado = $${params.length} `;
      }

      sql += 'ORDER BY sc.created_at DESC';

      const rows = await manager.query(sql, params);

      const items: CorrectionRequestDto[] = rows.map(mapCorrectionRequest);

      return {
        data: items,
        resourceId: procesoId,
      };
    });
  }

  resolveCorrectionRequest(
    token: string,
    requestId: string,
    procesoId: string,
    reqId: string,
    input: { decision: 'APROBAR' | 'RECHAZAR'; respuestaMotivo?: string },
    idempotencyKey?: string,
  ) {
    return this.execute(token, reqId, 'processes.corrections.resolve', requestId, async (manager, actor) => {
      this.managerOnly(actor);

      if (!input || !['APROBAR', 'RECHAZAR'].includes(input.decision)) {
        throw new ApiError(400, 'INVALID_INPUT', "Decision must be 'APROBAR' or 'RECHAZAR'");
      }

      let idemIdentity: CommandIdentity | null = null;
      if (idempotencyKey) {
        const fingerprint = crypto
          .createHash('sha256')
          .update(procesoId)
          .update(reqId)
          .update(input.decision)
          .update(input.respuestaMotivo?.trim() || '')
          .digest('hex');
        idemIdentity = {
          actorId: actor.user.id,
          operation: 'POST /processes/:id/correction-requests/:reqId/resolution',
          key: idempotencyKey,
          fingerprint,
        };
        const claim = await this.idempotencyStore.claim(idemIdentity, manager);
        if (claim.status === 'REPLAY') {
          return {
            data: claim.responsePayload,
            resourceId: claim.resourceId || undefined,
          };
        }
        if (claim.status === 'CONFLICT') {
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'La clave de idempotencia ya fue utilizada previamente con una decisión o parámetros diferentes',
          );
        }
        if (claim.status === 'IN_PROGRESS') {
          throw new ApiError(
            409,
            'OPERATION_IN_PROGRESS',
            'Existe una operación en curso con la misma clave de idempotencia',
          );
        }
      }

      const procRows = await manager.query('SELECT estado FROM preparacion.proceso_examen WHERE id = $1', [procesoId]);
      if (!procRows || procRows.length === 0) throw notFound();
      if (procRows[0].estado !== 'RECEPCION_PREGUNTAS') {
        throw new ApiError(
          409,
          'STAGE_CLOSED',
          'Las resoluciones de corrección solo están permitidas durante la etapa de recepción de preguntas',
        );
      }

      const solRows = await manager.query(
        'SELECT sc.id, sc.proceso_id, sc.universidad_id, sc.proceso_universidad_id, sc.proceso_categoria_id, sc.lote_anterior_id, ' +
        '       sc.solicitante_id, sc.motivo, sc.estado, sc.row_version, puc.lote_vigente_id ' +
        'FROM preparacion.solicitud_correccion sc ' +
        'LEFT JOIN preparacion.proceso_universidad_categoria puc ' +
        '  ON puc.proceso_universidad_id = sc.proceso_universidad_id AND puc.proceso_categoria_id = sc.proceso_categoria_id ' +
        'WHERE sc.id = $1 AND sc.proceso_id = $2 FOR UPDATE OF sc',
        [reqId, procesoId],
      );
      if (!solRows || solRows.length === 0) throw notFound();

      const sol = solRows[0];
      if (sol.estado !== 'PENDIENTE') {
        throw new ApiError(409, 'REQUEST_ALREADY_RESOLVED', 'La solicitud de corrección ya fue resuelta anteriormente');
      }

      if (sol.lote_anterior_id !== sol.lote_vigente_id) {
        throw new ApiError(
          409,
          'LOTE_NO_LONGER_ACTIVE',
          'El lote anterior no coincide con el lote vigente actual de la universidad',
        );
      }

      const now = this.clock.now();
      const nuevoEstado = input.decision === 'APROBAR' ? 'APROBADA' : 'RECHAZADA';
      const respuestaMotivo = input.respuestaMotivo?.trim() || null;

      await manager.query(
        'UPDATE preparacion.solicitud_correccion ' +
        'SET estado = $1, resuelto_por = $2, resuelto_at = $3, respuesta_motivo = $4, ' +
        '    updated_at = $3, row_version = row_version + 1 ' +
        'WHERE id = $5',
        [nuevoEstado, actor.user.id, now, respuestaMotivo, reqId],
      );

      const dto: CorrectionRequestDto = {
        id: sol.id,
        procesoId: sol.proceso_id,
        universidadId: sol.universidad_id,
        procesoCategoriaId: sol.proceso_categoria_id || undefined,
        loteAnteriorId: sol.lote_anterior_id,
        solicitanteId: sol.solicitante_id,
        motivo: sol.motivo,
        estado: nuevoEstado,
        resueltoPor: actor.user.id,
        resueltoAt: now.toISOString(),
        respuestaMotivo,
        nuevoLoteId: null,
        consumidaAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: now.toISOString(),
        revision: String(Number(sol.row_version) + 1),
      };

      if (idemIdentity) {
        await this.idempotencyStore.complete(
          idemIdentity,
          reqId,
          200,
          dto,
          manager,
        );
      }

      return {
        data: dto,
        resourceId: reqId,
      };
    });

  }

  async getDashboard(token: string, processId: string, ifNoneMatch?: string) {
    const actor = await this.auth.resolve(token);
    if (actor.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    return this.dashboardService.getProcessDashboard(actor, processId, ifNoneMatch);
  }

  async getDashboardUniversities(token: string, processId: string) {
    const actor = await this.auth.resolve(token);
    if (actor.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    return this.dashboardService.getProcessDashboardUniversities(actor, processId);
  }

  async getDashboardCategories(token: string, processId: string) {
    const actor = await this.auth.resolve(token);
    if (actor.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    return this.dashboardService.getProcessDashboardCategories(actor, processId);
  }

  async getDashboardMatrix(token: string, processId: string) {
    const actor = await this.auth.resolve(token);
    if (actor.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    return this.dashboardService.getProcessDashboardMatrix(actor, processId);
  }

  async getDashboardActivity(token: string, processId: string, limit?: number) {
    const actor = await this.auth.resolve(token);
    if (actor.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    return this.dashboardService.getProcessDashboardActivity(actor, processId, limit);
  }

  async getMyProgress(token: string, processId: string) {
    const actor = await this.auth.resolve(token);
    if (actor.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    return this.dashboardService.getMyUniversityProgress(actor, processId);
  }

  async listQuestionBank(
    token: string,
    processId: string,
    query: QuestionBankQuery,
    requestId: string,
  ): Promise<QuestionBankListResult> {
    return this.questionBankService.listQuestions(token, processId, query, requestId);
  }

  async getQuestionBankDetail(
    token: string,
    processId: string,
    questionId: string,
    requestId: string,
  ): Promise<BankQuestionDto> {
    return this.questionBankService.getQuestionById(token, processId, questionId, requestId);
  }

  listAssignedExperts(token: string, processId: string, requestId: string) {
    return this.execute(token, processId, 'processes.experts.list', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const proc = await manager.query('SELECT id FROM preparacion.proceso_examen WHERE id = $1', [processId]);
      if (!proc[0]) throw notFound();

      const expertRows = await manager.query(
        `SELECT pe.id, pe.proceso_id, pe.usuario_id, pe.habilitado, pe.created_at, pe.updated_at, pe.row_version,
                u.dni, u.nombres, u.apellidos
         FROM preparacion.proceso_experto pe
         JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
         WHERE pe.proceso_id = $1
         ORDER BY u.apellidos ASC, u.nombres ASC`,
        [processId],
      );

      const catRows = await manager.query(
        `SELECT ec.proceso_experto_id, ec.proceso_categoria_id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot, pc.orden, ec.habilitado
         FROM preparacion.experto_categoria ec
         JOIN preparacion.proceso_categoria pc ON pc.id = ec.proceso_categoria_id
         WHERE ec.proceso_id = $1
         ORDER BY pc.orden ASC`,
        [processId],
      );

      const catMap = new Map<string, ProcessExpertCategoryDto[]>();
      for (const c of catRows) {
        if (!catMap.has(c.proceso_experto_id)) {
          catMap.set(c.proceso_experto_id, []);
        }
        catMap.get(c.proceso_experto_id)!.push({
          procesoCategoriaId: c.proceso_categoria_id,
          categoriaId: c.categoria_id,
          codigo: c.codigo_snapshot,
          nombre: c.nombre_snapshot,
          orden: Number(c.orden),
          habilitado: c.habilitado,
        });
      }

      const items: ProcessExpertDto[] = expertRows.map((e: any) => ({
        id: e.id,
        procesoId: e.proceso_id,
        usuarioId: e.usuario_id,
        dni: e.dni,
        nombres: e.nombres,
        apellidos: e.apellidos,
        habilitado: e.habilitado,
        categorias: catMap.get(e.id) || [],
        createdAt: new Date(e.created_at).toISOString(),
        updatedAt: new Date(e.updated_at).toISOString(),
        revision: String(e.row_version),
      }));

      return { data: { items }, resourceId: processId };
    });
  }

  listAvailableExperts(token: string, processId: string, requestId: string) {
    return this.execute(token, processId, 'processes.available_experts.list', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const proc = await manager.query('SELECT id FROM preparacion.proceso_examen WHERE id = $1', [processId]);
      if (!proc[0]) throw notFound();

      const rows = await manager.query(
        `SELECT u.id, u.dni, u.nombres, u.apellidos, u.correo_institucional, u.telefono, u.habilitado,
                EXISTS(SELECT 1 FROM preparacion.proceso_experto pe WHERE pe.proceso_id = $1 AND pe.usuario_id = u.id AND pe.habilitado = true) AS already_assigned
         FROM preparacion.usuario_aplicacion u
         WHERE u.rol_codigo = 'EXPERTO' AND u.habilitado = true
         ORDER BY u.apellidos ASC, u.nombres ASC`,
        [processId],
      );

      const items: AvailableExpertDto[] = rows.map((u: any) => ({
        id: u.id,
        dni: u.dni,
        nombres: u.nombres,
        apellidos: u.apellidos,
        correoInstitucional: u.correo_institucional ?? null,
        telefono: u.telefono ?? null,
        habilitado: u.habilitado,
        alreadyAssigned: Boolean(u.already_assigned),
      }));

      return { data: { items }, resourceId: processId };
    });
  }

  assignExpert(
    token: string,
    processId: string,
    input: { usuarioId: string; categoriaIds?: string[]; procesoCategoriaIds?: string[] },
    requestId: string,
  ) {
    return this.execute(token, processId, 'processes.experts.assign', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const procRows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [processId]);
      if (!procRows[0]) throw notFound();
      const currentProc = procRows[0];
      if (['CERRADO', 'GENERADO'].includes(currentProc.estado)) {
        throw new ApiError(409, 'PROCESS_CLOSED', 'Process is closed');
      }

      const { usuarioId } = input;
      if (!usuarioId || typeof usuarioId !== 'string') {
        throw new ApiError(400, 'INVALID_INPUT', 'usuarioId is required');
      }

      const userRows = await manager.query(
        'SELECT id, dni, nombres, apellidos, rol_codigo, habilitado FROM preparacion.usuario_aplicacion WHERE id = $1',
        [usuarioId],
      );
      if (!userRows[0]) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
      const targetUser = userRows[0];
      if (targetUser.rol_codigo !== 'EXPERTO') {
        throw new ApiError(422, 'INVALID_ROLE', 'Only users with role EXPERTO can be assigned as experts');
      }
      if (!targetUser.habilitado) {
        throw new ApiError(422, 'EXPERT_DISABLED', 'User account is disabled');
      }

      // Check if already assigned
      const existing = await manager.query(
        'SELECT id,habilitado,created_at,row_version FROM preparacion.proceso_experto WHERE proceso_id = $1 AND usuario_id = $2 FOR UPDATE',
        [processId, usuarioId],
      );
      if (existing[0]?.habilitado) {
        throw new ApiError(409, 'EXPERT_ALREADY_ASSIGNED', 'Expert is already assigned to this process');
      }

      const rawCatIds = input.procesoCategoriaIds || input.categoriaIds || [];
      const now = this.clock.now();
      const procesoExpertoId = existing[0]?.id ?? randomUUID();
      const expertRevision = existing[0] ? String(BigInt(existing[0].row_version) + BigInt(1)) : '1';
      if (existing[0]) {
        await manager.query(
          'UPDATE preparacion.experto_categoria SET habilitado=false,row_version=row_version+1,updated_at=$1 ' +
          'WHERE proceso_experto_id=$2 AND habilitado=true', [now, procesoExpertoId]);
        await manager.query(
          'UPDATE preparacion.proceso_experto SET habilitado=true,row_version=$1,updated_at=$2 WHERE id=$3',
          [expertRevision, now, procesoExpertoId]);
      } else {
        await manager.query(
          `INSERT INTO preparacion.proceso_experto(id, proceso_id, usuario_id, habilitado, created_at, updated_at, row_version)
           VALUES($1, $2, $3, true, $4, $4, 1)`,
          [procesoExpertoId, processId, usuarioId, now]);
      }

      const assignedCategories: ProcessExpertCategoryDto[] = [];
      if (Array.isArray(rawCatIds) && rawCatIds.length > 0) {
        const uniqueCatIds = Array.from(new Set(rawCatIds));
        const activeProcCats = await manager.query(
          `SELECT pc.id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot, pc.orden, pc.habilitada
           FROM preparacion.proceso_categoria pc
           WHERE pc.proceso_id = $1 AND (pc.id = ANY($2::uuid[]) OR pc.categoria_id = ANY($2::uuid[]))`,
          [processId, uniqueCatIds],
        );

        if (activeProcCats.length !== uniqueCatIds.length) {
          throw new ApiError(422, 'CATEGORY_NOT_FOUND', 'One or more categories not found in process');
        }

        for (const pc of activeProcCats) {
          if (!pc.habilitada) {
            throw new ApiError(422, 'CATEGORY_DISABLED', `Category ${pc.codigo_snapshot} is disabled`);
          }
          const expCatId = randomUUID();
          await manager.query(
            `INSERT INTO preparacion.experto_categoria(id, proceso_id, proceso_experto_id, proceso_categoria_id, habilitado, created_at, updated_at, row_version)
             VALUES($1, $2, $3, $4, true, $5, $5, 1)
             ON CONFLICT (proceso_experto_id, proceso_categoria_id) DO UPDATE
             SET habilitado=true,row_version=preparacion.experto_categoria.row_version+1,updated_at=EXCLUDED.updated_at`,
            [expCatId, processId, procesoExpertoId, pc.id, now],
          );
          assignedCategories.push({
            procesoCategoriaId: pc.id,
            categoriaId: pc.categoria_id,
            codigo: pc.codigo_snapshot,
            nombre: pc.nombre_snapshot,
            orden: Number(pc.orden),
            habilitado: true,
          });
        }
      }

      assignedCategories.sort((a, b) => a.orden - b.orden);

      const nextProcRev = String(BigInt(currentProc.row_version) + BigInt(1));
      await manager.query(
        'UPDATE preparacion.proceso_examen SET row_version = $1, updated_at = $2 WHERE id = $3',
        [nextProcRev, now, processId],
      );

      const resultDto: ProcessExpertDto = {
        id: procesoExpertoId,
        procesoId: processId,
        usuarioId,
        dni: targetUser.dni,
        nombres: targetUser.nombres,
        apellidos: targetUser.apellidos,
        habilitado: true,
        categorias: assignedCategories,
        createdAt: existing[0] ? new Date(existing[0].created_at).toISOString() : now.toISOString(),
        updatedAt: now.toISOString(),
        revision: expertRevision,
      };

      return { data: resultDto, resourceId: procesoExpertoId };
    });
  }

  replaceExpert(token: string, processId: string, expertId: string, replacementUserId: string,
    expectedRevision: string, requestId: string) {
    return this.execute(token, expertId, 'processes.experts.replace', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const processes = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id=$1 FOR UPDATE', [processId]);
      if (!processes[0]) throw notFound();
      if (!['BORRADOR', 'RECEPCION_PREGUNTAS'].includes(processes[0].estado)) {
        throw new ApiError(409, 'STAGE_NOT_ACTIVE', 'El cambio de miembro solo se permite antes de iniciar la selección');
      }
      const selections = await manager.query('SELECT id FROM preparacion.seleccion_pregunta WHERE proceso_id=$1 LIMIT 1', [processId]);
      if (selections.length) throw new ApiError(409, 'SELECTION_ALREADY_STARTED', 'Ya existen selecciones en este proceso');

      const previousRows = await manager.query(
        'SELECT * FROM preparacion.proceso_experto WHERE id=$1 AND proceso_id=$2 FOR UPDATE', [expertId, processId]);
      const previous = previousRows[0];
      if (!previous) throw new ApiError(404, 'EXPERT_NOT_FOUND', 'Miembro del Comité no encontrado');
      if (String(previous.row_version) !== expectedRevision) throw new ApiError(412, 'REVISION_MISMATCH', 'La asignación cambió; actualice la lista');
      if (!previous.habilitado) throw new ApiError(409, 'EXPERT_DISABLED', 'El miembro ya está deshabilitado');
      if (previous.usuario_id === replacementUserId) throw new ApiError(400, 'INVALID_INPUT', 'Seleccione otro miembro del Comité');

      const users = await manager.query(
        'SELECT id,dni,nombres,apellidos FROM preparacion.usuario_aplicacion WHERE id=$1 AND rol_codigo=$2 AND habilitado=true',
        [replacementUserId, 'EXPERTO']);
      if (!users[0]) throw new ApiError(422, 'EXPERT_UNAVAILABLE', 'El sustituto debe ser un usuario experto habilitado');

      const existingRows = await manager.query(
        'SELECT * FROM preparacion.proceso_experto WHERE proceso_id=$1 AND usuario_id=$2 FOR UPDATE',
        [processId, replacementUserId]);
      const existing = existingRows[0];
      if (existing?.habilitado) throw new ApiError(409, 'EXPERT_ALREADY_ASSIGNED', 'El sustituto ya está asignado al proceso');

      const categories = await manager.query(
        'SELECT proceso_categoria_id FROM preparacion.experto_categoria WHERE proceso_experto_id=$1 AND habilitado=true',
        [expertId]);
      const now = this.clock.now();
      const replacementId = existing?.id ?? randomUUID();
      const replacementRevision = existing ? String(BigInt(existing.row_version) + BigInt(1)) : '1';
      if (existing) {
        await manager.query(
          'UPDATE preparacion.experto_categoria SET habilitado=false,row_version=row_version+1,updated_at=$1 ' +
          'WHERE proceso_experto_id=$2 AND habilitado=true', [now, replacementId]);
        await manager.query(
          'UPDATE preparacion.proceso_experto SET habilitado=true,row_version=$1,updated_at=$2 WHERE id=$3',
          [replacementRevision, now, replacementId]);
      } else {
        await manager.query(
          'INSERT INTO preparacion.proceso_experto(id,proceso_id,usuario_id,habilitado,created_at,updated_at,row_version) ' +
          'VALUES($1,$2,$3,true,$4,$4,1)', [replacementId, processId, replacementUserId, now]);
      }
      for (const category of categories) {
        await manager.query(
          'INSERT INTO preparacion.experto_categoria(id,proceso_id,proceso_experto_id,proceso_categoria_id,habilitado,created_at,updated_at,row_version) ' +
          'VALUES($1,$2,$3,$4,true,$5,$5,1) ON CONFLICT (proceso_experto_id,proceso_categoria_id) DO UPDATE ' +
          'SET habilitado=true,row_version=preparacion.experto_categoria.row_version+1,updated_at=EXCLUDED.updated_at',
          [randomUUID(), processId, replacementId, category.proceso_categoria_id, now]);
      }
      await manager.query(
        'UPDATE preparacion.proceso_experto SET habilitado=false,row_version=row_version+1,updated_at=$1 WHERE id=$2',
        [now, expertId]);
      await manager.query(
        'UPDATE preparacion.proceso_examen SET row_version=row_version+1,updated_at=$1 WHERE id=$2', [now, processId]);
      return { data: { anteriorId: expertId, reemplazoId: replacementId, usuarioId: replacementUserId,
        categoriasAsignadas: categories.length, revision: replacementRevision }, resourceId: expertId };
    });
  }

  updateExpertEnabled(
    token: string,
    processId: string,
    expertId: string,
    input: { habilitado: boolean; motivo?: string },
    expectedRevision: string,
    requestId: string,
  ) {
    const action = input.habilitado ? 'processes.experts.enabled' : 'processes.experts.disabled';
    return this.execute(token, expertId, action, requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const procRows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR SHARE', [processId]);
      if (!procRows[0]) throw notFound();
      if (['CERRADO', 'GENERADO'].includes(procRows[0].estado)) {
        throw new ApiError(409, 'PROCESS_CLOSED', 'Process is closed');
      }

      // Enforce global lock hierarchy: lock assigned categories in deterministic order FOR SHARE before pe
      await manager.query(
        `SELECT pc.id
         FROM preparacion.experto_categoria ec
         JOIN preparacion.proceso_categoria pc ON pc.id = ec.proceso_categoria_id
         WHERE ec.proceso_experto_id = $1
         ORDER BY pc.id ASC
         FOR SHARE`,
        [expertId],
      );

      const expertRows = await manager.query(
        `SELECT pe.*, u.dni, u.nombres, u.apellidos
         FROM preparacion.proceso_experto pe
         JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
         WHERE pe.id = $1 AND pe.proceso_id = $2 FOR UPDATE OF pe`,
        [expertId, processId],
      );
      if (!expertRows[0]) throw new ApiError(404, 'EXPERT_NOT_FOUND', 'Expert assignment not found');
      const currentExp = expertRows[0];

      if (String(currentExp.row_version) !== expectedRevision) {
        throw new ApiError(412, 'REVISION_MISMATCH', 'Expert revision is stale');
      }

      const now = this.clock.now();
      const nextExpRev = String(BigInt(currentExp.row_version) + BigInt(1));

      await manager.query(
        'UPDATE preparacion.proceso_experto SET habilitado = $1, row_version = $2, updated_at = $3 WHERE id = $4',
        [Boolean(input.habilitado), nextExpRev, now, expertId],
      );

      const catRows = await manager.query(
        `SELECT ec.proceso_experto_id, ec.proceso_categoria_id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot, pc.orden, ec.habilitado
         FROM preparacion.experto_categoria ec
         JOIN preparacion.proceso_categoria pc ON pc.id = ec.proceso_categoria_id
         WHERE ec.proceso_experto_id = $1
         ORDER BY pc.orden ASC`,
        [expertId],
      );

      const resultDto: ProcessExpertDto = {
        id: expertId,
        procesoId: processId,
        usuarioId: currentExp.usuario_id,
        dni: currentExp.dni,
        nombres: currentExp.nombres,
        apellidos: currentExp.apellidos,
        habilitado: Boolean(input.habilitado),
        categorias: catRows.map((c: any) => ({
          procesoCategoriaId: c.proceso_categoria_id,
          categoriaId: c.categoria_id,
          codigo: c.codigo_snapshot,
          nombre: c.nombre_snapshot,
          orden: Number(c.orden),
          habilitado: c.habilitado,
        })),
        createdAt: new Date(currentExp.created_at).toISOString(),
        updatedAt: now.toISOString(),
        revision: nextExpRev,
      };

      return { data: resultDto, resourceId: expertId };
    });
  }

  unassignExpert(token: string, processId: string, expertId: string, requestId: string) {
    return this.execute(token, expertId, 'processes.experts.remove', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const procRows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE', [processId]);
      if (!procRows[0]) throw notFound();
      const proc = procRows[0];

      if (['SELECCION_EXPERTOS', 'REVISION_EXAMEN', 'CERRADO', 'GENERADO'].includes(proc.estado)) {
        throw new ApiError(
          409,
          'STAGE_NOT_ACTIVE',
          'No se puede eliminar la asignación de un miembro del Comité una vez iniciada la selección; deshabilite al miembro en su lugar',
        );
      }

      const expertRows = await manager.query(
        'SELECT id FROM preparacion.proceso_experto WHERE id = $1 AND proceso_id = $2 FOR UPDATE',
        [expertId, processId],
      );
      if (!expertRows[0]) throw new ApiError(404, 'EXPERT_NOT_FOUND', 'Expert assignment not found');

      await manager.query('DELETE FROM preparacion.experto_categoria WHERE proceso_experto_id = $1', [expertId]);
      await manager.query('DELETE FROM preparacion.proceso_experto WHERE id = $1', [expertId]);

      const now = this.clock.now();
      const nextProcRev = String(BigInt(proc.row_version) + BigInt(1));
      await manager.query(
        'UPDATE preparacion.proceso_examen SET row_version = $1, updated_at = $2 WHERE id = $3',
        [nextProcRev, now, processId],
      );

      return { data: { message: 'Expert removed successfully', revision: nextProcRev }, resourceId: expertId };
    });
  }

  updateExpertCategories(
    token: string,
    processId: string,
    expertId: string,
    input: { categoriaIds?: string[]; procesoCategoriaIds?: string[] },
    requestId: string,
  ) {
    return this.execute(token, expertId, 'processes.experts.categories', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const procRows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR SHARE', [processId]);
      if (!procRows[0]) throw notFound();
      if (['CERRADO', 'GENERADO'].includes(procRows[0].estado)) {
        throw new ApiError(409, 'PROCESS_CLOSED', 'Process is closed');
      }

      // Step 2. Verify expert assignment exists
      const expertCheckRows = await manager.query(
        `SELECT pe.id, pe.proceso_id, pe.usuario_id, pe.habilitado, pe.created_at, pe.row_version,
                u.dni, u.nombres, u.apellidos
         FROM preparacion.proceso_experto pe
         JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
         WHERE pe.id = $1 AND pe.proceso_id = $2`,
        [expertId, processId],
      );
      if (!expertCheckRows[0]) throw new ApiError(404, 'EXPERT_NOT_FOUND', 'Expert assignment not found');

      // Step 3. Determine all affected categories (currently assigned + newly requested)
      const existingCats = await manager.query(
        'SELECT proceso_categoria_id FROM preparacion.experto_categoria WHERE proceso_experto_id = $1',
        [expertId],
      );
      const existingProcCatIds: string[] = existingCats.map((c: any) => c.proceso_categoria_id);
      const rawCatIds = input.procesoCategoriaIds || input.categoriaIds || [];
      const uniqueCatIds = Array.from(new Set(rawCatIds));
      const allAffectedCatIds = Array.from(new Set([...existingProcCatIds, ...uniqueCatIds]));

      // Step 4. Enforce global lock hierarchy: lock all affected proceso_categoria rows in deterministic sorted order FOR SHARE
      if (allAffectedCatIds.length > 0) {
        await manager.query(
          `SELECT pc.id
           FROM preparacion.proceso_categoria pc
           WHERE pc.proceso_id = $1 AND (pc.id = ANY($2::uuid[]) OR pc.categoria_id = ANY($2::uuid[]))
           ORDER BY pc.id ASC
           FOR SHARE`,
          [processId, allAffectedCatIds],
        );
      }

      // Step 5. Validate new categories
      let activeProcCats: any[] = [];
      if (uniqueCatIds.length > 0) {
        activeProcCats = await manager.query(
          `SELECT pc.id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot, pc.orden, pc.habilitada
           FROM preparacion.proceso_categoria pc
           WHERE pc.proceso_id = $1 AND (pc.id = ANY($2::uuid[]) OR pc.categoria_id = ANY($2::uuid[]))
           ORDER BY pc.orden ASC`,
          [processId, uniqueCatIds],
        );

        if (activeProcCats.length !== uniqueCatIds.length) {
          throw new ApiError(422, 'CATEGORY_NOT_FOUND', 'One or more categories not found in process');
        }

        for (const pc of activeProcCats) {
          if (!pc.habilitada) {
            throw new ApiError(422, 'CATEGORY_DISABLED', `Category ${pc.codigo_snapshot} is disabled`);
          }
        }
      }

      // Step 6. Enforce global lock hierarchy: lock proceso_experto FOR UPDATE only AFTER acquiring proceso_categoria locks
      const expertRows = await manager.query(
        `SELECT pe.*, u.dni, u.nombres, u.apellidos
         FROM preparacion.proceso_experto pe
         JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
         WHERE pe.id = $1 AND pe.proceso_id = $2 FOR UPDATE OF pe`,
        [expertId, processId],
      );
      if (!expertRows[0]) throw new ApiError(404, 'EXPERT_NOT_FOUND', 'Expert assignment not found');
      const currentExp = expertRows[0];

      // Replace categories
      await manager.query('DELETE FROM preparacion.experto_categoria WHERE proceso_experto_id = $1', [expertId]);

      const now = this.clock.now();
      const assignedCategories: ProcessExpertCategoryDto[] = [];
      for (const pc of activeProcCats) {
        const expCatId = randomUUID();
        await manager.query(
          `INSERT INTO preparacion.experto_categoria(id, proceso_id, proceso_experto_id, proceso_categoria_id, habilitado, created_at, updated_at, row_version)
           VALUES($1, $2, $3, $4, true, $5, $5, 1)`,
          [expCatId, processId, expertId, pc.id, now],
        );
        assignedCategories.push({
          procesoCategoriaId: pc.id,
          categoriaId: pc.categoria_id,
          codigo: pc.codigo_snapshot,
          nombre: pc.nombre_snapshot,
          orden: Number(pc.orden),
          habilitado: true,
        });
      }

      assignedCategories.sort((a, b) => a.orden - b.orden);

      const nextExpRev = String(BigInt(currentExp.row_version) + BigInt(1));
      await manager.query(
        'UPDATE preparacion.proceso_experto SET row_version = $1, updated_at = $2 WHERE id = $3',
        [nextExpRev, now, expertId],
      );

      const resultDto: ProcessExpertDto = {
        id: expertId,
        procesoId: processId,
        usuarioId: currentExp.usuario_id,
        dni: currentExp.dni,
        nombres: currentExp.nombres,
        apellidos: currentExp.apellidos,
        habilitado: currentExp.habilitado,
        categorias: assignedCategories,
        createdAt: new Date(currentExp.created_at).toISOString(),
        updatedAt: now.toISOString(),
        revision: nextExpRev,
      };

      return { data: resultDto, resourceId: expertId };
    });
  }

  getSelectionConfig(token: string, processId: string, requestId: string) {
    return this.execute(token, processId, 'processes.selection_config.read', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const procRows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [processId]);
      if (!procRows[0]) throw notFound();
      const proc = procRows[0];

      const cats = await manager.query(
        `SELECT pc.id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot, pc.orden,
                pc.cuota_examen, pc.aporte_por_universidad, pc.comun, pc.habilitada
         FROM preparacion.proceso_categoria pc
         WHERE pc.proceso_id = $1
         ORDER BY pc.orden ASC`,
        [processId],
      );

      // Experts per category
      const expertAssignments = await manager.query(
        `SELECT ec.proceso_categoria_id, pe.id AS proceso_experto_id, pe.usuario_id, pe.habilitado AS experto_habilitado,
                u.nombres, u.apellidos, u.habilitado AS usuario_habilitado
         FROM preparacion.experto_categoria ec
         JOIN preparacion.proceso_experto pe ON pe.id = ec.proceso_experto_id
         JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
         WHERE ec.proceso_id = $1 AND ec.habilitado = true AND pe.habilitado = true AND u.habilitado = true
         ORDER BY u.apellidos ASC, u.nombres ASC`,
        [processId],
      );

      const expertsByCategory = new Map<string, Array<{ procesoExpertoId: string; usuarioId: string; nombres: string; apellidos: string; habilitado: boolean }>>();
      for (const ea of expertAssignments) {
        if (!expertsByCategory.has(ea.proceso_categoria_id)) {
          expertsByCategory.set(ea.proceso_categoria_id, []);
        }
        expertsByCategory.get(ea.proceso_categoria_id)!.push({
          procesoExpertoId: ea.proceso_experto_id,
          usuarioId: ea.usuario_id,
          nombres: ea.nombres,
          apellidos: ea.apellidos,
          habilitado: ea.experto_habilitado,
        });
      }

      // Bank count per category
      const bankCounts = await manager.query(
        `SELECT pv.proceso_categoria_id, COUNT(pv.id)::int AS cnt
         FROM preparacion.proceso_universidad_categoria puc
         INNER JOIN preparacion.proceso_universidad pu
           ON pu.id = puc.proceso_universidad_id AND pu.habilitada = true
         INNER JOIN preparacion.lote_importacion li 
           ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         INNER JOIN preparacion.pregunta_version pv 
           ON pv.lote_id = li.id
         WHERE pu.proceso_id = $1 AND puc.habilitada = true
         GROUP BY pv.proceso_categoria_id`,
        [processId],
      );
      const bankMap = new Map<string, number>();
      for (const b of bankCounts) {
        bankMap.set(b.proceso_categoria_id, Number(b.cnt));
      }

      const blockingReasons: string[] = [];

      // Check Mode B
      if (proc.modo === 'B') {
        blockingReasons.push('Modo B no está habilitado operacionalmente hasta Fase 9');
      }

      // Check missing uploads (informational; does not block transition if global bank coverage is met)
      const missingUploads = await manager.query(
        `SELECT DISTINCT pu.codigo_snapshot
         FROM preparacion.proceso_universidad pu
         CROSS JOIN preparacion.proceso_categoria pc
         LEFT JOIN preparacion.proceso_universidad_categoria puc
           ON puc.proceso_universidad_id = pu.id AND puc.proceso_categoria_id = pc.id AND puc.habilitada = true
         WHERE pu.proceso_id = $1 AND pu.habilitada = true
           AND pc.proceso_id = $1 AND pc.habilitada = true
           AND (puc.lote_vigente_id IS NULL OR puc.id IS NULL)`,
        [processId],
      );

      // Check missing DJ acceptances by active titular representative
      const missingAcceptances = await manager.query(
        'SELECT pu.codigo_snapshot ' +
          'FROM preparacion.proceso_universidad pu ' +
          'JOIN preparacion.proceso_contenido pc ' +
          '  ON pc.proceso_id = pu.proceso_id AND pc.tipo = \'DECLARACION\' AND pc.vigente_hasta IS NULL ' +
          'LEFT JOIN preparacion.designacion_responsable dr ' +
          '  ON dr.proceso_universidad_id = pu.id AND dr.finalizado_at IS NULL ' +
          'LEFT JOIN preparacion.aceptacion_declaracion ad ' +
          '  ON ad.designacion_id = dr.id AND ad.contenido_version_id = pc.contenido_version_id ' +
          'WHERE pu.proceso_id = $1 AND pu.habilitada = true ' +
          '  AND (dr.id IS NULL OR ad.id IS NULL)',
        [processId],
      );
      if (missingAcceptances.length > 0) {
        blockingReasons.push(
          `Universidades sin aceptación de Declaración Jurada por el titular vigente: ${missingAcceptances.map((m: any) => m.codigo_snapshot).join(', ')}`,
        );
      }

      // Check corrections
      const correctionsCount = await manager.query(
        `SELECT count(*)::int AS cnt FROM preparacion.solicitud_correccion
         WHERE proceso_id = $1 AND estado IN ('PENDIENTE', 'APROBADA')`,
        [processId],
      );
      if ((correctionsCount[0]?.cnt ?? 0) > 0) {
        blockingReasons.push('Existen solicitudes de corrección pendientes o aprobadas sin consumir');
      }

      const categoryItems: SelectionCategoryConfigDto[] = cats.map((cat: any) => {
        const catExperts = expertsByCategory.get(cat.id) || [];
        const bankCnt = bankMap.get(cat.id) || 0;
        const cuotaCubierta = bankCnt >= Number(cat.cuota_examen);
        const expertosCubiertos = catExperts.length >= 1;

        if (cat.habilitada) {
          if (!expertosCubiertos) {
            blockingReasons.push(`Categoría ${cat.codigo_snapshot} no tiene miembros asignados habilitados`);
          }
          if (!cuotaCubierta) {
            blockingReasons.push(`Categoría ${cat.codigo_snapshot} tiene preguntas insuficientes en el banco (${bankCnt} de ${cat.cuota_examen} requeridas)`);
          }
        }

        return {
          procesoCategoriaId: cat.id,
          categoriaId: cat.categoria_id,
          codigo: cat.codigo_snapshot,
          nombre: cat.nombre_snapshot,
          orden: Number(cat.orden),
          cuotaExamen: Number(cat.cuota_examen),
          aportePorUniversidad: Number(cat.aporte_por_universidad),
          comun: cat.comun,
          habilitada: cat.habilitada,
          preguntasBancoVigente: bankCnt,
          expertosAsignados: catExperts.length,
          expertos: catExperts,
          cuotaCubierta,
          expertosCubiertos,
        };
      });

      const msgUploads = missingUploads.length === 0
        ? 'Todas las universidades participantes tienen lote vigente aceptado'
        : `Faltan cargas de preguntas oficiales en: ${missingUploads.map((m: any) => m.codigo_snapshot).join(', ')}`;

      const msgAcceptances = missingAcceptances.length === 0
        ? 'Declaración Jurada aceptada por los titulares vigentes de todas las universidades'
        : `Falta aceptación de Declaración Jurada por el titular vigente en: ${missingAcceptances.map((m: any) => m.codigo_snapshot).join(', ')}`;

      const msgCorrections = (correctionsCount[0]?.cnt ?? 0) === 0
        ? 'Sin solicitudes de corrección pendientes ni reemplazos por consumir'
        : `${correctionsCount[0]?.cnt ?? 0} solicitud(es) de corrección pendiente(s) o aprobada(s) sin consumir`;

      const msgBank = categoryItems.filter((c) => c.habilitada).every((c) => c.cuotaCubierta)
        ? 'Banco de preguntas suficiente para cubrir la cuota en todas las categorías'
        : 'Preguntas insuficientes en el banco para una o más categorías';

      const msgExperts = categoryItems.filter((c) => c.habilitada).every((c) => c.expertosCubiertos) && categoryItems.length > 0
        ? 'Miembros asignados y habilitados con cobertura de todas las categorías'
        : 'Una o más categorías no cuentan con miembros asignados';

      const checks: ProcessReadinessCheckDto[] = [
        {
          code: 'UNIVERSIDADES_CARGA_VIGENTE',
          label: 'Cargas Oficiales de Preguntas',
          completed: missingUploads.length === 0,
          required: true,
          message: msgUploads,
          actionTarget: 'UNIVERSITIES',
          detail: msgUploads,
        },
        {
          code: 'ACEPTACION_DECLARACION_JURADA',
          label: 'Aceptación de Declaración Jurada',
          completed: missingAcceptances.length === 0,
          required: true,
          message: msgAcceptances,
          actionTarget: 'UNIVERSITIES',
          detail: msgAcceptances,
        },
        {
          code: 'SOLICITUDES_CORRECCION',
          label: 'Solicitudes de Corrección Resueltas',
          completed: (correctionsCount[0]?.cnt ?? 0) === 0,
          required: true,
          message: msgCorrections,
          actionTarget: 'CORRECTIONS',
          detail: msgCorrections,
        },
        {
          code: 'BANCO_SUFICIENTE',
          label: 'Cobertura de Cuota en Banco',
          completed: categoryItems.filter((c) => c.habilitada).every((c) => c.cuotaCubierta),
          required: true,
          message: msgBank,
          actionTarget: 'CATEGORIES',
          detail: msgBank,
        },
        {
          code: 'EXPERTOS_ASIGNADOS',
          label: 'Asignación de Miembros a Categorías',
          completed: categoryItems.filter((c) => c.habilitada).every((c) => c.expertosCubiertos) && categoryItems.length > 0,
          required: true,
          message: msgExperts,
          actionTarget: 'EXPERTS',
          detail: msgExperts,
        },
      ];

      const result: ProcessSelectionConfigDto = {
        procesoId: processId,
        estado: proc.estado,
        totalPreguntas: Number(proc.total_preguntas ?? 0),
        readyForSelection: blockingReasons.length === 0,
        blockingReasons,
        checks,
        categorias: categoryItems,
      };

      return { data: result, resourceId: processId };
    });
  }

  private evaluateReceptionReadiness(
    manager: EntityManager,
    processId: string,
    procInput?: any,
  ): Promise<ProcessReadinessDto> {
    return evaluateReceptionReadiness(manager, processId, procInput);
  }

  getProcessPreparationReadiness(token: string, requestId: string, processId: string) {
    return this.execute(token, processId, 'processes.readiness.read', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [processId]);
      if (!rows[0]) throw notFound();
      const result = await this.evaluateReceptionReadiness(manager, processId, rows[0]);
      return { data: result, resourceId: processId };
    });
  }

  getProcessSelectionReadiness(token: string, requestId: string, processId: string) {
    return this.execute(token, processId, 'processes.selection_readiness.read', requestId, async (manager, actor) => {
      this.managerOnly(actor);
      const result = await evaluateSelectionReadiness(manager, processId, undefined, this.clock.now());
      return { data: result, resourceId: processId };
    });
  }

  private assertSelectionOperativelyActive(manager: EntityManager, processId: string, proc: any): Promise<void> {
    return assertSelectionOperativelyActive(manager, processId, proc, this.clock.now());
  }

  private computeIndividualQuota(
    cuotaExamen: number,
    expertList: Array<{ id: string; avanzadoGeneralesAt: Date | null; createdAt: Date }>,
    expertId: string,
    esComun: boolean,
  ): { cuotaIndividual: number; esCompartida: boolean; bloqueada: boolean; totalExpertosAsignados: number; posicionLlegada: number | null } {
    const N = expertList.length;
    if (!esComun || N <= 1) {
      return {
        cuotaIndividual: cuotaExamen,
        esCompartida: false,
        bloqueada: false,
        totalExpertosAsignados: N,
        posicionLlegada: null,
      };
    }

    const myExp = expertList.find(e => e.id === expertId);
    if (!myExp || !myExp.avanzadoGeneralesAt) {
      return {
        cuotaIndividual: 0,
        esCompartida: true,
        bloqueada: true,
        totalExpertosAsignados: N,
        posicionLlegada: null,
      };
    }

    // Sort advanced experts by arrival time in generals
    const sortedAdvanced = [...expertList]
      .filter(e => e.avanzadoGeneralesAt !== null)
      .sort((a, b) => a.avanzadoGeneralesAt!.getTime() - b.avanzadoGeneralesAt!.getTime() || a.createdAt.getTime() - b.createdAt.getTime());

    const myPos = sortedAdvanced.findIndex(e => e.id === expertId);
    const posicionLlegada = myPos >= 0 ? myPos + 1 : null;

    const q = Math.floor(cuotaExamen / N);
    const r = cuotaExamen % N;
    let cuotaIndividual = q;
    if (myPos >= 0 && myPos < r) {
      cuotaIndividual = q + 1;
    }

    return {
      cuotaIndividual,
      esCompartida: true,
      bloqueada: false,
      totalExpertosAsignados: N,
      posicionLlegada,
    };
  }

  async advanceExpertToGeneral(
    token: string,
    processId: string,
    requestId: string,
    idempotencyKey?: string,
  ) {
    return this.execute(token, processId, 'processes.experts.advance_general', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'EXPERTO') {
        throw forbidden();
      }

      const procRows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR SHARE', [processId]);
      if (!procRows[0]) throw notFound();
      const proc = procRows[0];
      await this.assertSelectionOperativelyActive(manager, processId, proc);

      const expRows = await manager.query(
        `SELECT pe.*, u.habilitado AS user_hab
         FROM preparacion.proceso_experto pe
         JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
         WHERE pe.proceso_id = $1 AND pe.usuario_id = $2 FOR UPDATE`,
        [processId, actor.user.id],
      );
      if (!expRows[0] || !expRows[0].habilitado || !expRows[0].user_hab) {
        throw new ApiError(403, 'FORBIDDEN', 'Expert is not assigned or is disabled in this process');
      }
      const pe = expRows[0];

      let yaAvanzadoAt: string | null = pe.avanzado_generales_at ? new Date(pe.avanzado_generales_at).toISOString() : null;
      if (!yaAvanzadoAt) {
        const advCheck = await manager.query(
          `SELECT completed_at, created_at FROM preparacion.registro_idempotencia 
           WHERE actor_id = $1 AND operation = 'processes.experts.advance_general' AND resource_id = $2 AND estado = 'COMPLETED'`,
          [actor.user.id, pe.id],
        );
        if (advCheck[0]) {
          yaAvanzadoAt = new Date(advCheck[0].completed_at || advCheck[0].created_at).toISOString();
        }
      }

      if (yaAvanzadoAt) {
        return {
          data: {
            avanzadoGeneralesAt: yaAvanzadoAt,
            yaAvanzado: true,
          },
          resourceId: pe.id,
        };
      }

      // Verify that all specific (non-comun) categories assigned to this expert have all required questions confirmed
      const specificCats = await manager.query(
        `SELECT pc.id, pc.cuota_examen, pc.nombre_snapshot
         FROM preparacion.experto_categoria ec
         JOIN preparacion.proceso_categoria pc ON pc.id = ec.proceso_categoria_id
         WHERE ec.proceso_experto_id = $1 AND ec.habilitado = true AND pc.habilitada = true AND pc.comun = false`,
        [pe.id],
      );

      for (const sc of specificCats) {
        const confCount = await manager.query(
          `SELECT count(*)::int as cnt
           FROM preparacion.seleccion_pregunta
           WHERE proceso_id = $1 AND proceso_categoria_id = $2 AND proceso_experto_id = $3 AND estado = 'CONFIRMADA'`,
          [processId, sc.id, pe.id],
        );
        const confirmed = Number(confCount[0]?.cnt || 0);
        const required = Number(sc.cuota_examen);
        if (confirmed < required) {
          throw new ApiError(
            409,
            'SPECIFIC_QUOTA_INCOMPLETE',
            `Debe confirmar todas las preguntas de su especialidad específica (${sc.nombre_snapshot}: ${confirmed}/${required}) antes de avanzar a preguntas generales.`,
          );
        }
      }

      const now = this.clock.now();
      await manager.query(
        'UPDATE preparacion.proceso_experto SET updated_at = $1, row_version = row_version + 1 WHERE id = $2',
        [now, pe.id],
      );

      const expiresAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      await manager.query(
        `INSERT INTO preparacion.registro_idempotencia (
           id, actor_id, operation, idempotency_key, fingerprint, estado, resource_id,
           created_at, completed_at, expires_at
         ) VALUES ($1, $2, 'processes.experts.advance_general', $3, $4, 'COMPLETED', $5, $6, $6, $7)
         ON CONFLICT (actor_id, operation, idempotency_key) DO UPDATE SET completed_at = EXCLUDED.completed_at`,
        [crypto.randomUUID(), actor.user.id, `${processId}:${pe.id}`, processId, pe.id, now, expiresAt],
      );

      return {
        data: {
          avanzadoGeneralesAt: now.toISOString(),
          yaAvanzado: false,
        },
        resourceId: pe.id,
      };
    });
  }

  getMyAssignments(token: string, processId: string, requestId: string) {
    return this.execute(token, processId, 'processes.my_assignments.read', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'EXPERTO') {
        throw forbidden();
      }

      const procRows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [processId]);
      if (!procRows[0]) throw notFound();
      const proc = procRows[0];

      const expertAssignment = await manager.query(
        'SELECT * FROM preparacion.proceso_experto WHERE proceso_id = $1 AND usuario_id = $2',
        [processId, actor.user.id],
      );
      if (!expertAssignment[0]) {
        throw new ApiError(404, 'ASSIGNMENT_NOT_FOUND', 'Expert is not assigned to this process');
      }
      const pe = expertAssignment[0];

      const catRows = await manager.query(
        `SELECT ec.id AS experto_categoria_id, ec.proceso_categoria_id,
                pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot, pc.orden, pc.cuota_examen, pc.comun
         FROM preparacion.experto_categoria ec
         JOIN preparacion.proceso_categoria pc ON pc.id = ec.proceso_categoria_id
         WHERE ec.proceso_experto_id = $1 AND ec.habilitado = true AND pc.habilitada = true
         ORDER BY CASE WHEN pc.comun THEN 1 ELSE 0 END ASC, pc.orden ASC`,
        [pe.id],
      );

      // Bank counts, assigned experts, and personal selection counts for assigned categories
      const procCatIds = catRows.map((c: any) => c.proceso_categoria_id);
      const bankMap = new Map<string, number>();
      const catExpertsMap = new Map<string, Array<{ id: string; avanzadoGeneralesAt: Date | null; createdAt: Date }>>();
      const mySelMap = new Map<string, { confirmadas: number; reservadas: number }>();

      if (procCatIds.length > 0) {
        const [bankCounts, assignedExperts, selCounts] = await Promise.all([
          manager.query(
            `SELECT pv.proceso_categoria_id, COUNT(pv.id)::int AS cnt
             FROM preparacion.proceso_universidad_categoria puc
             INNER JOIN preparacion.proceso_universidad pu
               ON pu.id = puc.proceso_universidad_id AND pu.habilitada = true
             INNER JOIN preparacion.lote_importacion li 
               ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
             INNER JOIN preparacion.pregunta_version pv 
               ON pv.lote_id = li.id
             WHERE pu.proceso_id = $1 AND puc.habilitada = true
               AND pv.proceso_categoria_id = ANY($2::uuid[])
             GROUP BY pv.proceso_categoria_id`,
            [processId, procCatIds],
          ),
          manager.query(
            `SELECT ec.proceso_categoria_id, ec.proceso_experto_id
             FROM preparacion.experto_categoria ec
             JOIN preparacion.proceso_experto pe ON pe.id = ec.proceso_experto_id
             JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
             WHERE ec.proceso_categoria_id = ANY($1::uuid[])
               AND ec.habilitado = true
               AND pe.habilitado = true
               AND u.habilitado = true
             ORDER BY ec.proceso_categoria_id, pe.created_at ASC, pe.id ASC`,
            [procCatIds],
          ),
          manager.query(
            `SELECT proceso_categoria_id, estado, count(*)::int AS cnt
             FROM preparacion.seleccion_pregunta
             WHERE proceso_id = $1
               AND proceso_experto_id = $2
               AND proceso_categoria_id = ANY($3::uuid[])
               AND estado IN ('RESERVADA', 'CONFIRMADA')
             GROUP BY proceso_categoria_id, estado`,
            [processId, pe.id, procCatIds],
          ),
        ]);

        for (const b of bankCounts) {
          bankMap.set(b.proceso_categoria_id, Number(b.cnt));
        }

        const allAdvMap = new Map<string, Date>();
        const advRows = await manager.query(
          `SELECT resource_id AS id, COALESCE(completed_at, created_at) AS at 
           FROM preparacion.registro_idempotencia 
           WHERE operation = 'processes.experts.advance_general' AND fingerprint = $1 AND estado = 'COMPLETED'`,
          [processId],
        );
        for (const r of advRows) {
          allAdvMap.set(r.id, new Date(r.at));
        }

        for (const exp of assignedExperts) {
          let list = catExpertsMap.get(exp.proceso_categoria_id);
          if (!list) {
            list = [];
            catExpertsMap.set(exp.proceso_categoria_id, list);
          }
          list.push({
            id: exp.proceso_experto_id,
            avanzadoGeneralesAt: exp.avanzado_generales_at ? new Date(exp.avanzado_generales_at) : (allAdvMap.get(exp.proceso_experto_id) || null),
            createdAt: new Date(exp.created_at),
          });
        }

        for (const s of selCounts) {
          let entry = mySelMap.get(s.proceso_categoria_id);
          if (!entry) {
            entry = { confirmadas: 0, reservadas: 0 };
            mySelMap.set(s.proceso_categoria_id, entry);
          }
          if (s.estado === 'CONFIRMADA') entry.confirmadas += Number(s.cnt);
          if (s.estado === 'RESERVADA') entry.reservadas += Number(s.cnt);
        }
      }

      const activeOverride = await manager.query(
        'SELECT * FROM preparacion.override_etapa WHERE proceso_id = $1 AND revocado_at IS NULL ORDER BY desde DESC LIMIT 1',
        [processId],
      );
      const detail = computeProcessDetail(proc, activeOverride[0] ?? null, this.clock.now());

      let todasEspecificasConfirmadas = true;
      for (const c of catRows) {
        if (!c.comun) {
          const myStats = mySelMap.get(c.proceso_categoria_id) || { confirmadas: 0, reservadas: 0 };
          if (myStats.confirmadas < Number(c.cuota_examen)) {
            todasEspecificasConfirmadas = false;
          }
        }
      }

      let avanzadoGeneralesAt = pe.avanzado_generales_at ? new Date(pe.avanzado_generales_at).toISOString() : null;
      if (!avanzadoGeneralesAt) {
        const advCheck = await manager.query(
          `SELECT completed_at, created_at FROM preparacion.registro_idempotencia 
           WHERE actor_id = $1 AND operation = 'processes.experts.advance_general' AND resource_id = $2 AND estado = 'COMPLETED'`,
          [actor.user.id, pe.id],
        );
        if (advCheck[0]) {
          avanzadoGeneralesAt = new Date(advCheck[0].completed_at || advCheck[0].created_at).toISOString();
        }
      }
      const faseActual: 'ESPECIFICA' | 'GENERAL' = avanzadoGeneralesAt ? 'GENERAL' : 'ESPECIFICA';
      const puedeAvanzarGenerales = !avanzadoGeneralesAt && todasEspecificasConfirmadas;

      let posicionLlegada: number | null = null;
      if (avanzadoGeneralesAt) {
        const allAdvRows = await manager.query(
          `SELECT resource_id AS id, COALESCE(completed_at, created_at) AS at 
           FROM preparacion.registro_idempotencia 
           WHERE operation = 'processes.experts.advance_general' AND fingerprint = $1 AND estado = 'COMPLETED'
           ORDER BY COALESCE(completed_at, created_at) ASC, created_at ASC`,
          [processId],
        );
        const posIdx = allAdvRows.findIndex((r: any) => r.id === pe.id);
        posicionLlegada = posIdx >= 0 ? posIdx + 1 : 1;
      }

      const result: ExpertMyAssignmentsDto = {
        procesoExpertoId: pe.id,
        procesoId: processId,
        procesoNombre: proc.nombre,
        procesoEstado: proc.estado,
        etapaAbierta: detail.etapaAbierta,
        habilitado: pe.habilitado && actor.user.habilitado,
        faseActual,
        avanzadoGeneralesAt,
        posicionLlegada,
        puedeAvanzarGenerales,
        categorias: catRows.map((c: any) => {
          const expertList = catExpertsMap.get(c.proceso_categoria_id) || [];
          const esComun = Boolean(c.comun);
          const { cuotaIndividual, esCompartida, bloqueada, totalExpertosAsignados } = this.computeIndividualQuota(
            Number(c.cuota_examen),
            expertList,
            pe.id,
            esComun,
          );
          const myStats = mySelMap.get(c.proceso_categoria_id) || { confirmadas: 0, reservadas: 0 };
          const misConfirmadas = myStats.confirmadas;
          const misReservadas = myStats.reservadas;
          const misSeleccionadas = misConfirmadas + misReservadas;

          return {
            procesoCategoriaId: c.proceso_categoria_id,
            categoriaId: c.categoria_id,
            codigo: c.codigo_snapshot,
            nombre: c.nombre_snapshot,
            orden: Number(c.orden),
            cuotaExamen: Number(c.cuota_examen),
            preguntasDisponibles: bankMap.get(c.proceso_categoria_id) || 0,
            cuotaIndividual,
            misConfirmadas,
            misReservadas,
            misSeleccionadas,
            esCompartida,
            comun: esComun,
            bloqueada,
            totalExpertosAsignados,
          };
        }),
      };

      return { data: result, resourceId: processId };
    });
  }

  async reserveQuestion(
    token: string,
    processId: string,
    questionId: string,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<ProcessQuestionSelectionDto> {
    return this.execute(token, processId, 'processes.questions.reserve', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'EXPERTO') {
        throw forbidden();
      }

      let idemIdentity: CommandIdentity | null = null;
      if (idempotencyKey) {
        const fingerprint = crypto
          .createHash('sha256')
          .update(processId)
          .update(questionId)
          .digest('hex');
        idemIdentity = {
          actorId: actor.user.id,
          operation: 'POST /processes/:id/questions/:questionId/reserve',
          key: idempotencyKey,
          fingerprint,
        };
        const claim = await this.idempotencyStore.claim(idemIdentity, manager);
        if (claim.status === 'REPLAY') {
          return {
            data: claim.responsePayload,
            resourceId: claim.resourceId || undefined,
          };
        }
        if (claim.status === 'CONFLICT') {
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'La clave de idempotencia ya fue utilizada previamente con parámetros diferentes',
          );
        }
        if (claim.status === 'IN_PROGRESS') {
          throw new ApiError(
            409,
            'OPERATION_IN_PROGRESS',
            'Existe una operación en curso con la misma clave de idempotencia',
          );
        }
      }

      // 1. Lock process FOR SHARE to verify stage
      const procRows = await manager.query(
        'SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR SHARE',
        [processId],
      );
      if (!procRows[0]) throw notFound();
      const proc = procRows[0];

      await this.assertSelectionOperativelyActive(manager, processId, proc);

      // 2. Validate expert assignment and habilitado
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
      const expertAssignmentId = expRows[0].id;

      // 3. Question must exist in the active bank
      const qRows = await manager.query(
        `SELECT p.id AS pregunta_id,
                pv.id AS pregunta_version_id,
                pv.categoria_id,
                pv.proceso_categoria_id,
                pc.cuota_examen,
                pc.habilitada AS cat_hab
         FROM preparacion.pregunta p
         JOIN preparacion.pregunta_version pv ON pv.pregunta_id = p.id
         JOIN preparacion.lote_importacion li ON li.id = pv.lote_id
         JOIN preparacion.proceso_universidad_categoria puc 
           ON puc.lote_vigente_id = li.id AND puc.proceso_categoria_id = pv.proceso_categoria_id AND puc.habilitada = true
         JOIN preparacion.proceso_universidad pu ON pu.id = puc.proceso_universidad_id AND pu.proceso_id = $1 AND pu.habilitada = true
         JOIN preparacion.proceso_categoria pc ON pc.id = pv.proceso_categoria_id
         WHERE p.id = $2 AND pu.proceso_id = $1 AND li.estado = 'ACEPTADO'
         ORDER BY pv.numero_version DESC LIMIT 1`,
        [processId, questionId],
      );
      if (!qRows[0]) {
        throw new ApiError(404, 'NOT_FOUND', 'Question not found in active bank');
      }
      const question = qRows[0];

      // 4. Lock hierarchy: lock category FOR UPDATE to serialize capacity evaluation
      const catLock = await manager.query(
        'SELECT id, cuota_examen FROM preparacion.proceso_categoria WHERE id = $1 FOR UPDATE',
        [question.proceso_categoria_id],
      );
      if (!catLock[0]) throw notFound();
      const cuotaExamen = Number(catLock[0].cuota_examen);

      // 5. Lock hierarchy: explicitly lock expert assignment FOR KEY SHARE to maintain top-down lock hierarchy
      await manager.query(
        'SELECT id FROM preparacion.proceso_experto WHERE id = $1 FOR KEY SHARE',
        [expertAssignmentId],
      );

      // 6. Validate expert is assigned and enabled for this category (evaluated after locks are acquired)
      const ecRows = await manager.query(
        `SELECT ec.id, ec.habilitado 
         FROM preparacion.experto_categoria ec 
         WHERE ec.proceso_experto_id = $1 AND ec.proceso_categoria_id = $2 AND ec.habilitado = true`,
        [expertAssignmentId, question.proceso_categoria_id],
      );
      if (!ecRows[0]) {
        throw new ApiError(403, 'FORBIDDEN', 'Expert is not authorized for this question category');
      }

      // 6. Check question active selection FOR UPDATE
      const selRows = await manager.query(
        `SELECT id, estado, proceso_experto_id, reservada_at, confirmada_at, liberada_at 
         FROM preparacion.seleccion_pregunta 
         WHERE proceso_id = $1 AND pregunta_id = $2 AND estado IN ('RESERVADA', 'CONFIRMADA') 
         FOR UPDATE`,
        [processId, questionId],
      );
      if (selRows[0]) {
        const existing = selRows[0];
        if (existing.estado === 'RESERVADA') {
          if (existing.proceso_experto_id === expertAssignmentId) {
            const dto: ProcessQuestionSelectionDto = {
              seleccionId: existing.id,
              procesoId: processId,
              preguntaId: questionId,
              preguntaVersionId: question.pregunta_version_id,
              categoriaId: question.categoria_id,
              procesoCategoriaId: question.proceso_categoria_id,
              estado: 'RESERVADA',
              reservadaAt: new Date(existing.reservada_at).toISOString(),
            };
            if (idemIdentity) {
              await this.idempotencyStore.complete(idemIdentity, existing.id, 200, dto, manager);
            }
            return { data: dto, resourceId: existing.id };
          } else {
            throw new ApiError(409, 'QUESTION_ALREADY_RESERVED', 'Question is already reserved by another expert');
          }
        } else if (existing.estado === 'CONFIRMADA') {
          throw new ApiError(409, 'QUESTION_ALREADY_CONFIRMED', 'Question is already confirmed');
        }
      }

      // 6a. Check category comun and stage locking
      const catInfoRows = await manager.query(
        'SELECT pc.comun, pc.cuota_examen FROM preparacion.proceso_categoria pc WHERE pc.id = $1',
        [question.proceso_categoria_id],
      );
      const isComun = Boolean(catInfoRows[0]?.comun);
      let isAdvToGenerals = Boolean(expRows[0]?.avanzado_generales_at);
      if (!isAdvToGenerals) {
        const advCheck = await manager.query(
          `SELECT completed_at, created_at FROM preparacion.registro_idempotencia 
           WHERE actor_id = $1 AND operation = 'processes.experts.advance_general' AND resource_id = $2 AND estado = 'COMPLETED'`,
          [actor.user.id, expertAssignmentId],
        );
        if (advCheck[0]) isAdvToGenerals = true;
      }
      if (isComun && !isAdvToGenerals) {
        throw new ApiError(
          409,
          'STAGE_LOCKED',
          'Debe completar sus especialidades específicas y avanzar a preguntas generales para poder seleccionar en esta categoría',
        );
      }

      // 6b. Check expert individual quota (CONFIRMED + RESERVED < cuotaIndividual)
      const expCatRows = await manager.query(
        `SELECT pe.*
         FROM preparacion.experto_categoria ec
         JOIN preparacion.proceso_experto pe ON pe.id = ec.proceso_experto_id
         JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
         WHERE ec.proceso_categoria_id = $1
           AND ec.habilitado = true
           AND pe.habilitado = true
           AND u.habilitado = true
         ORDER BY pe.created_at ASC, pe.id ASC`,
        [question.proceso_categoria_id],
      );
      const advRowsReserve = await manager.query(
        `SELECT resource_id AS id, COALESCE(completed_at, created_at) AS at 
         FROM preparacion.registro_idempotencia 
         WHERE operation = 'processes.experts.advance_general' AND fingerprint = $1 AND estado = 'COMPLETED'`,
        [processId],
      );
      const advMapReserve = new Map<string, Date>();
      for (const r of advRowsReserve) {
        advMapReserve.set(r.id, new Date(r.at));
      }

      const catExperts = expCatRows.map((r: any) => ({
        id: r.id,
        avanzadoGeneralesAt: r.avanzado_generales_at 
          ? new Date(r.avanzado_generales_at) 
          : (advMapReserve.get(r.id) || null),
        createdAt: new Date(r.created_at),
      })).sort((a: any, b: any) => {
        if (a.avanzadoGeneralesAt && b.avanzadoGeneralesAt) {
          return a.avanzadoGeneralesAt.getTime() - b.avanzadoGeneralesAt.getTime();
        }
        if (a.avanzadoGeneralesAt) return -1;
        if (b.avanzadoGeneralesAt) return 1;
        return a.createdAt.getTime() - b.createdAt.getTime();
      });
      const { cuotaIndividual, bloqueada } = this.computeIndividualQuota(cuotaExamen, catExperts, expertAssignmentId, isComun);
      if (bloqueada) {
        throw new ApiError(
          409,
          'STAGE_LOCKED',
          'Esta categoría general se encuentra bloqueada hasta que avance a preguntas generales',
        );
      }

      const myActiveRows = await manager.query(
        `SELECT count(*)::int AS cnt
         FROM preparacion.seleccion_pregunta
         WHERE proceso_id = $1
           AND proceso_categoria_id = $2
           AND proceso_experto_id = $3
           AND estado IN ('RESERVADA', 'CONFIRMADA')`,
        [processId, question.proceso_categoria_id, expertAssignmentId],
      );
      const myActiveCount = Number(myActiveRows[0]?.cnt || 0);
      if (myActiveCount >= cuotaIndividual) {
        throw new ApiError(
          409,
          'INDIVIDUAL_QUOTA_EXCEEDED',
          `Ha alcanzado la cantidad requerida de ${cuotaIndividual} preguntas asignadas para esta especialidad.`,
        );
      }

      // 7. Check category shared quota (CONFIRMED + RESERVED < cuotaExamen)
      const countSelRows = await manager.query(
        `SELECT estado, count(*)::int AS cnt 
         FROM preparacion.seleccion_pregunta 
         WHERE proceso_id = $1 AND proceso_categoria_id = $2 AND estado IN ('RESERVADA', 'CONFIRMADA') 
         GROUP BY estado`,
        [processId, question.proceso_categoria_id],
      );
      let confirmedCount = 0;
      let reservedCount = 0;
      for (const r of countSelRows) {
        if (r.estado === 'CONFIRMADA') confirmedCount += Number(r.cnt);
        if (r.estado === 'RESERVADA') reservedCount += Number(r.cnt);
      }
      if (confirmedCount + reservedCount >= cuotaExamen) {
        throw new ApiError(409, 'CATEGORY_QUOTA_EXCEEDED', 'Category selection quota has already been reached');
      }

      // 8. Insert reservation
      const seleccionId = randomUUID();
      const now = this.clock.now();
      try {
        await manager.query(
          `INSERT INTO preparacion.seleccion_pregunta (
             id, proceso_id, pregunta_id, pregunta_version_id, proceso_categoria_id, proceso_experto_id, estado, reservada_at, row_version
           ) VALUES ($1, $2, $3, $4, $5, $6, 'RESERVADA', $7, 1)`,
          [
            seleccionId,
            processId,
            questionId,
            question.pregunta_version_id,
            question.proceso_categoria_id,
            expertAssignmentId,
            now,
          ],
        );
      } catch (err: any) {
        if (err.code === '23505') {
          throw new ApiError(409, 'QUESTION_ALREADY_RESERVED', 'Question is already reserved by another expert');
        }
        throw err;
      }

      const dto: ProcessQuestionSelectionDto = {
        seleccionId,
        procesoId: processId,
        preguntaId: questionId,
        preguntaVersionId: question.pregunta_version_id,
        categoriaId: question.categoria_id,
        procesoCategoriaId: question.proceso_categoria_id,
        estado: 'RESERVADA',
        reservadaAt: now.toISOString(),
      };

      if (idemIdentity) {
        await this.idempotencyStore.complete(idemIdentity, seleccionId, 201, dto, manager);
      }

      return { data: dto, resourceId: seleccionId };
    });
  }

  async releaseReservation(
    token: string,
    processId: string,
    questionId: string,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<ProcessQuestionSelectionDto> {
    return this.execute(token, processId, 'processes.questions.release', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'EXPERTO') {
        throw forbidden();
      }

      let idemIdentity: CommandIdentity | null = null;
      if (idempotencyKey) {
        const fingerprint = crypto
          .createHash('sha256')
          .update(processId)
          .update(questionId)
          .digest('hex');
        idemIdentity = {
          actorId: actor.user.id,
          operation: 'POST /processes/:id/questions/:questionId/release',
          key: idempotencyKey,
          fingerprint,
        };
        const claim = await this.idempotencyStore.claim(idemIdentity, manager);
        if (claim.status === 'REPLAY') {
          return {
            data: claim.responsePayload,
            resourceId: claim.resourceId || undefined,
          };
        }
        if (claim.status === 'CONFLICT') {
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'La clave de idempotencia ya fue utilizada previamente con parámetros diferentes',
          );
        }
        if (claim.status === 'IN_PROGRESS') {
          throw new ApiError(
            409,
            'OPERATION_IN_PROGRESS',
            'Existe una operación en curso con la misma clave de idempotencia',
          );
        }
      }

      // 1. Lock process FOR SHARE
      const procRows = await manager.query(
        'SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR SHARE',
        [processId],
      );
      if (!procRows[0]) throw notFound();
      const proc = procRows[0];

      await this.assertSelectionOperativelyActive(manager, processId, proc);

      // 2. Validate expert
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
      const expertAssignmentId = expRows[0].id;

      // 3. Resolve category associated with the active question selection
      const metaRows = await manager.query(
        `SELECT proceso_categoria_id 
         FROM preparacion.seleccion_pregunta 
         WHERE proceso_id = $1 AND pregunta_id = $2 AND estado IN ('RESERVADA', 'CONFIRMADA')`,
        [processId, questionId],
      );
      if (!metaRows[0]) {
        throw new ApiError(404, 'NOT_FOUND', 'Active reservation not found');
      }
      const procesoCategoriaId = metaRows[0].proceso_categoria_id;

      // 4. Lock hierarchy: lock proceso_categoria FOR UPDATE before seleccion_pregunta
      const catLock = await manager.query(
        'SELECT id, cuota_examen FROM preparacion.proceso_categoria WHERE id = $1 FOR UPDATE',
        [procesoCategoriaId],
      );
      if (!catLock[0]) throw notFound();

      // 4b. Lock hierarchy: explicitly lock expert assignment FOR KEY SHARE to maintain top-down lock hierarchy
      await manager.query(
        'SELECT id FROM preparacion.proceso_experto WHERE id = $1 FOR KEY SHARE',
        [expertAssignmentId],
      );

      // 5. Lock seleccion_pregunta FOR UPDATE
      const selRows = await manager.query(
        `SELECT id, estado, proceso_experto_id, pregunta_version_id, proceso_categoria_id, reservada_at 
         FROM preparacion.seleccion_pregunta 
         WHERE proceso_id = $1 AND pregunta_id = $2 AND estado IN ('RESERVADA', 'CONFIRMADA') 
         FOR UPDATE`,
        [processId, questionId],
      );
      if (!selRows[0]) {
        throw new ApiError(404, 'NOT_FOUND', 'Active reservation not found');
      }
      const sel = selRows[0];
      if (sel.estado === 'CONFIRMADA') {
        throw new ApiError(409, 'QUESTION_ALREADY_CONFIRMED', 'Cannot release a confirmed question');
      }
      if (sel.proceso_experto_id !== expertAssignmentId) {
        throw new ApiError(403, 'FORBIDDEN', 'Cannot release a reservation owned by another expert');
      }

      // 6. Update to LIBERADA
      const now = this.clock.now();
      await manager.query(
        `UPDATE preparacion.seleccion_pregunta 
         SET estado = 'LIBERADA', liberada_at = $1 
         WHERE id = $2`,
        [now, sel.id],
      );

      const catRows = await manager.query(
        'SELECT categoria_id FROM preparacion.proceso_categoria WHERE id = $1',
        [sel.proceso_categoria_id],
      );

      const dto: ProcessQuestionSelectionDto = {
        seleccionId: sel.id,
        procesoId: processId,
        preguntaId: questionId,
        preguntaVersionId: sel.pregunta_version_id,
        categoriaId: catRows[0]?.categoria_id || '',
        procesoCategoriaId: sel.proceso_categoria_id,
        estado: 'AVAILABLE',
        reservadaAt: new Date(sel.reservada_at).toISOString(),
        liberadaAt: now.toISOString(),
      };

      if (idemIdentity) {
        await this.idempotencyStore.complete(idemIdentity, sel.id, 200, dto, manager);
      }

      return { data: dto, resourceId: sel.id };
    });
  }

  async confirmReservation(
    token: string,
    processId: string,
    questionId: string,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<ProcessQuestionSelectionDto> {
    return this.execute(token, processId, 'processes.questions.confirm', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'EXPERTO') {
        throw forbidden();
      }

      let idemIdentity: CommandIdentity | null = null;
      if (idempotencyKey) {
        const fingerprint = crypto
          .createHash('sha256')
          .update(processId)
          .update(questionId)
          .digest('hex');
        idemIdentity = {
          actorId: actor.user.id,
          operation: 'POST /processes/:id/questions/:questionId/confirm',
          key: idempotencyKey,
          fingerprint,
        };
        const claim = await this.idempotencyStore.claim(idemIdentity, manager);
        if (claim.status === 'REPLAY') {
          return {
            data: claim.responsePayload,
            resourceId: claim.resourceId || undefined,
          };
        }
        if (claim.status === 'CONFLICT') {
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'La clave de idempotencia ya fue utilizada previamente con parámetros diferentes',
          );
        }
        if (claim.status === 'IN_PROGRESS') {
          throw new ApiError(
            409,
            'OPERATION_IN_PROGRESS',
            'Existe una operación en curso con la misma clave de idempotencia',
          );
        }
      }

      // 1. Lock process FOR SHARE
      const procRows = await manager.query(
        'SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR SHARE',
        [processId],
      );
      if (!procRows[0]) throw notFound();
      const proc = procRows[0];

      await this.assertSelectionOperativelyActive(manager, processId, proc);

      // 2. Validate expert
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
      const expertAssignmentId = expRows[0].id;

      // 3. Resolve category associated with the active question selection
      const metaRows = await manager.query(
        `SELECT proceso_categoria_id 
         FROM preparacion.seleccion_pregunta 
         WHERE proceso_id = $1 AND pregunta_id = $2 AND estado IN ('RESERVADA', 'CONFIRMADA')`,
        [processId, questionId],
      );
      if (!metaRows[0]) {
        throw new ApiError(404, 'NOT_FOUND', 'Active reservation not found');
      }
      const procesoCategoriaId = metaRows[0].proceso_categoria_id;

      // 4. Lock hierarchy: lock proceso_categoria FOR UPDATE before seleccion_pregunta
      const catLock = await manager.query(
        'SELECT id, cuota_examen FROM preparacion.proceso_categoria WHERE id = $1 FOR UPDATE',
        [procesoCategoriaId],
      );
      if (!catLock[0]) throw notFound();
      const cuotaExamen = Number(catLock[0].cuota_examen);

      // 4b. Lock hierarchy: explicitly lock expert assignment FOR KEY SHARE to maintain top-down lock hierarchy
      await manager.query(
        'SELECT id FROM preparacion.proceso_experto WHERE id = $1 FOR KEY SHARE',
        [expertAssignmentId],
      );

      // 5. Lock seleccion_pregunta FOR UPDATE
      const selRows = await manager.query(
        `SELECT id, estado, proceso_experto_id, pregunta_version_id, proceso_categoria_id, reservada_at, confirmada_at 
         FROM preparacion.seleccion_pregunta 
         WHERE proceso_id = $1 AND pregunta_id = $2 AND estado IN ('RESERVADA', 'CONFIRMADA') 
         FOR UPDATE`,
        [processId, questionId],
      );
      if (!selRows[0]) {
        throw new ApiError(404, 'NOT_FOUND', 'Active reservation not found');
      }
      const sel = selRows[0];

      if (sel.estado === 'CONFIRMADA') {
        if (sel.proceso_experto_id === expertAssignmentId) {
          const catRows = await manager.query(
            'SELECT categoria_id FROM preparacion.proceso_categoria WHERE id = $1',
            [sel.proceso_categoria_id],
          );
          const dto: ProcessQuestionSelectionDto = {
            seleccionId: sel.id,
            procesoId: processId,
            preguntaId: questionId,
            preguntaVersionId: sel.pregunta_version_id,
            categoriaId: catRows[0]?.categoria_id || '',
            procesoCategoriaId: sel.proceso_categoria_id,
            estado: 'CONFIRMADA',
            reservadaAt: new Date(sel.reservada_at).toISOString(),
            confirmadaAt: sel.confirmada_at ? new Date(sel.confirmada_at).toISOString() : null,
          };
          if (idemIdentity) {
            await this.idempotencyStore.complete(idemIdentity, sel.id, 200, dto, manager);
          }
          return { data: dto, resourceId: sel.id };
        } else {
          throw new ApiError(409, 'QUESTION_ALREADY_CONFIRMED', 'Question is already confirmed by another expert');
        }
      }

      if (sel.proceso_experto_id !== expertAssignmentId) {
        throw new ApiError(403, 'FORBIDDEN', 'Cannot confirm a reservation owned by another expert');
      }

      // Check current confirmed count
      const confRes = await manager.query(
        `SELECT count(*)::int AS cnt 
         FROM preparacion.seleccion_pregunta 
         WHERE proceso_id = $1 AND proceso_categoria_id = $2 AND estado = 'CONFIRMADA'`,
        [processId, sel.proceso_categoria_id],
      );
      const currentConfirmed = Number(confRes[0]?.cnt ?? 0);
      if (currentConfirmed >= cuotaExamen) {
        throw new ApiError(409, 'CATEGORY_QUOTA_EXCEEDED', 'Category confirmed quota has already been reached');
      }

      // 6. Update to CONFIRMADA
      const now = this.clock.now();
      await manager.query(
        `UPDATE preparacion.seleccion_pregunta 
         SET estado = 'CONFIRMADA', confirmada_at = $1 
         WHERE id = $2`,
        [now, sel.id],
      );

      const catRows = await manager.query(
        'SELECT categoria_id FROM preparacion.proceso_categoria WHERE id = $1',
        [sel.proceso_categoria_id],
      );

      const dto: ProcessQuestionSelectionDto = {
        seleccionId: sel.id,
        procesoId: processId,
        preguntaId: questionId,
        preguntaVersionId: sel.pregunta_version_id,
        categoriaId: catRows[0]?.categoria_id || '',
        procesoCategoriaId: sel.proceso_categoria_id,
        estado: 'CONFIRMADA',
        reservadaAt: new Date(sel.reservada_at).toISOString(),
        confirmadaAt: now.toISOString(),
      };

      if (idemIdentity) {
        await this.idempotencyStore.complete(idemIdentity, sel.id, 200, dto, manager);
      }

      return { data: dto, resourceId: sel.id };
    });
  }

  async getSelectionProgress(
    token: string,
    processId: string,
    requestId: string,
  ): Promise<SelectionProgressDto> {
    return this.execute(token, processId, 'processes.selection_progress.read', requestId, async (manager, actor) => {
      if (
        actor.user.rol_codigo !== 'ADMIN' &&
        actor.user.rol_codigo !== 'SUPERADMIN' &&
        actor.user.rol_codigo !== 'EXPERTO'
      ) {
        throw forbidden();
      }

      const procRows = await manager.query(
        'SELECT * FROM preparacion.proceso_examen WHERE id = $1',
        [processId],
      );
      if (!procRows[0]) throw notFound();
      const proc = procRows[0];

      const catRows = await manager.query(
        `SELECT pc.id AS proceso_categoria_id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot,
                pc.orden, pc.cuota_examen
         FROM preparacion.proceso_categoria pc
         WHERE pc.proceso_id = $1 AND pc.habilitada = true
         ORDER BY pc.orden ASC`,
        [processId],
      );

      // Bank totals per category
      const bankCounts = await manager.query(
        `SELECT pv.proceso_categoria_id, COUNT(pv.id)::int AS cnt
         FROM preparacion.proceso_universidad_categoria puc
         INNER JOIN preparacion.proceso_universidad pu 
           ON pu.id = puc.proceso_universidad_id AND pu.habilitada = true
         INNER JOIN preparacion.lote_importacion li 
           ON li.id = puc.lote_vigente_id AND li.estado = 'ACEPTADO'
         INNER JOIN preparacion.pregunta_version pv 
           ON pv.lote_id = li.id
         WHERE pu.proceso_id = $1 AND puc.habilitada = true
         GROUP BY pv.proceso_categoria_id`,
        [processId],
      );
      const bankMap = new Map<string, number>();
      for (const b of bankCounts) {
        bankMap.set(b.proceso_categoria_id, Number(b.cnt));
      }

      // Selection counts per category
      const selCounts = await manager.query(
        `SELECT proceso_categoria_id, estado, COUNT(*)::int AS cnt
         FROM preparacion.seleccion_pregunta
         WHERE proceso_id = $1 AND estado IN ('RESERVADA', 'CONFIRMADA')
         GROUP BY proceso_categoria_id, estado`,
        [processId],
      );
      const confMap = new Map<string, number>();
      const resMap = new Map<string, number>();
      for (const s of selCounts) {
        if (s.estado === 'CONFIRMADA') confMap.set(s.proceso_categoria_id, Number(s.cnt));
        if (s.estado === 'RESERVADA') resMap.set(s.proceso_categoria_id, Number(s.cnt));
      }

      const result = buildSelectionProgressDto(processId, proc, catRows, bankCounts, selCounts);
      return { data: result, resourceId: processId };
    });
  }

  async getMySelection(
    token: string,
    processId: string,
    requestId: string,
  ): Promise<MySelectionDto> {
    return this.execute(token, processId, 'processes.my_selection.read', requestId, async (manager, actor) => {
      if (actor.user.rol_codigo !== 'EXPERTO') {
        throw forbidden();
      }

      const procRows = await manager.query(
        'SELECT id FROM preparacion.proceso_examen WHERE id = $1',
        [processId],
      );
      if (!procRows[0]) throw notFound();

      const expRows = await manager.query(
        `SELECT pe.id, pe.habilitado, u.habilitado AS user_hab 
         FROM preparacion.proceso_experto pe 
         JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id 
         WHERE pe.proceso_id = $1 AND pe.usuario_id = $2`,
        [processId, actor.user.id],
      );
      if (!expRows[0] || !expRows[0].habilitado || !expRows[0].user_hab) {
        throw new ApiError(403, 'FORBIDDEN', 'Expert is not assigned or is disabled in this process');
      }
      const expertAssignmentId = expRows[0].id;

      const rows = await manager.query(
        `SELECT sp.id AS seleccion_id,
                sp.pregunta_id,
                sp.pregunta_version_id,
                sp.proceso_categoria_id,
                sp.estado,
                sp.reservada_at,
                sp.confirmada_at,
                p.codigo_original,
                c.id AS categoria_id,
                c.codigo AS categoria_codigo,
                c.nombre AS categoria_nombre
         FROM preparacion.seleccion_pregunta sp
         JOIN preparacion.pregunta p ON p.id = sp.pregunta_id
         JOIN preparacion.proceso_categoria pc ON pc.id = sp.proceso_categoria_id
         JOIN preparacion.categoria_pregunta c ON c.id = pc.categoria_id
         WHERE sp.proceso_id = $1
           AND sp.proceso_experto_id = $2
           AND sp.estado IN ('RESERVADA', 'CONFIRMADA')
         ORDER BY sp.reservada_at ASC`,
        [processId, expertAssignmentId],
      );

      const result = buildMySelectionDto(processId, expertAssignmentId, rows);
      return { data: result, resourceId: processId };
    });
  }

  async getReviewSummary(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<{ data: ReviewSummaryDto; resourceId: string }> {
    const data = await this.examReviewService.getReviewSummary(token, processId, requestId);
    return { data, resourceId: processId };
  }

  async listReviewQuestions(
    token: string | undefined,
    processId: string,
    query: ReviewQuestionsQuery,
    requestId: string,
  ): Promise<{ data: ReviewQuestionItemDto[]; resourceId: string }> {
    const data = await this.examReviewService.listReviewQuestions(token, processId, query, requestId);
    return { data, resourceId: processId };
  }

  async getReviewQuestionDetail(
    token: string | undefined,
    processId: string,
    questionId: string,
    requestId: string,
  ): Promise<{ data: ReviewQuestionDetailDto; resourceId: string }> {
    const data = await this.examReviewService.getReviewQuestionDetail(token, processId, questionId, requestId);
    return { data, resourceId: questionId };
  }

  async createObservation(
    token: string | undefined,
    processId: string,
    questionId: string,
    dto: CreateObservationDto,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<{ data: ReviewObservationDto; resourceId: string }> {
    const data = await this.examReviewService.createObservation(token, processId, questionId, dto, requestId, idempotencyKey);
    return { data, resourceId: data.id };
  }

  async resolveObservation(
    token: string | undefined,
    processId: string,
    observacionId: string,
    dto: ResolveObservationDto,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<{ data: ReviewObservationDto; resourceId: string }> {
    const data = await this.examReviewService.resolveObservation(token, processId, observacionId, dto, requestId, idempotencyKey);
    return { data, resourceId: data.id };
  }

  async getReplacementCandidates(
    token: string | undefined,
    processId: string,
    procesoCategoriaId: string,
    requestId: string,
  ): Promise<{ data: ReplacementCandidateDto[]; resourceId: string }> {
    const data = await this.examReviewService.getReplacementCandidates(token, processId, procesoCategoriaId, requestId);
    return { data, resourceId: procesoCategoriaId };
  }

  async substituteQuestion(
    token: string | undefined,
    processId: string,
    dto: SubstituteQuestionDto,
    requestId: string,
    idempotencyKey?: string,
  ): Promise<{ data: any; resourceId: string }> {
    const data = await this.examReviewService.substituteQuestion(token, processId, dto, requestId, idempotencyKey);
    return { data, resourceId: data.id };
  }

  async getReviewReadiness(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<{ data: ReviewReadinessDto; resourceId: string }> {
    const data = await this.examReviewService.getReviewReadiness(token, processId, requestId);
    return { data, resourceId: processId };
  }

  async closeExamProcess(
    token: string | undefined,
    processId: string,
    requestId: string,
    expectedRevision?: string,
  ): Promise<{ data: { procesoId: string; estado: string; rowVersion: string }; resourceId: string }> {
    const result = await this.examGenerationService.closeProcess(token, processId, requestId, expectedRevision);
    return { data: result.data, resourceId: processId };
  }

  async generateExam(
    token: string | undefined,
    processId: string,
    requestId: string,
    expectedRevision?: string,
  ): Promise<{ data: ExamGenerationSummaryDto; resourceId: string }> {
    const result = await this.examGenerationService.generateExam(token, processId, requestId, expectedRevision);
    return { data: result.data, resourceId: result.data.examenId };
  }

  async getGenerationSummary(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<{ data: ExamGenerationSummaryDto; resourceId: string }> {
    const result = await this.examGenerationService.getGenerationSummary(token, processId, requestId);
    return { data: result.data, resourceId: result.data.examenId };
  }

  async getTraceabilityMap(
    token: string | undefined,
    processId: string,
    requestId: string,
    filter?: TraceabilityFilter,
  ): Promise<{ data: TraceabilityItemDto[]; total: number; resourceId: string }> {
    const result = await this.traceabilityService.getTraceabilityMap(token, processId, requestId, filter);
    return { data: result.data, total: result.total, resourceId: processId };
  }

  async getQuestionLineage(
    token: string | undefined,
    processId: string,
    numeroFinal: number,
    requestId: string,
  ): Promise<{ data: QuestionLineageDto; resourceId: string }> {
    const result = await this.traceabilityService.getQuestionLineage(token, processId, numeroFinal, requestId);
    return { data: result.data, resourceId: processId };
  }

  async exportAnswerKeyTemplate(token: string | undefined, processId: string, requestId: string) {
    return this.traceabilityService.exportAnswerKeyTemplate(token, processId, requestId);
  }

  async exportTraceabilityXlsx(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    return this.traceabilityService.exportTraceabilityXlsx(token, processId, requestId);
  }

  async getModeBReadiness(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<{ data: ModeBReadinessDto }> {
    return this.modeBService.getReadiness(token, requestId, processId);
  }

  async revealProtectedAnswer(
    token: string | undefined,
    processId: string,
    versionId: string,
    requestId: string,
  ): Promise<{ data: ProtectedAnswerRevealDto }> {
    return this.modeBService.revealProtectedAnswer(token, requestId, processId, versionId);
  }

  async getExamDocument(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<GeneratedDocumentResult> {
    return this.examDocumentsService.getExamDocument(token, processId, requestId);
  }

  async getExamAnswerKey(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<GeneratedDocumentResult> {
    return this.examDocumentsService.getExamAnswerKey(token, processId, requestId);
  }
}
