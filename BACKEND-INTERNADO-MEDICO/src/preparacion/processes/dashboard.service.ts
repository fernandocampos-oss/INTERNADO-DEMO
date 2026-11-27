import { createHash } from 'crypto';
import type { DataSource } from 'typeorm';
import { ApiError } from '../http/api-error';
import { SessionIdentity } from '../auth/auth.service';
import type { Clock } from '../services/clock';
import { computeProcessDetail } from './processes.service';

export interface ProcessDashboardSummaryDto {
  procesoId: string;
  nombre: string;
  anio: number;
  modo: string;
  estado: string;
  estadoCalculado: string;
  etapaAbierta: boolean;
  overrideActivo: boolean;
  totalUniversidades: number;
  universidadesConResponsable: number;
  universidadesConDeclaracion: number;
  universidadesConCargaVigente: number;
  universidadesPendientesCarga: number;
  universidadesConCorreccionPendiente: number;
  universidadesConCorreccionAprobada: number;
  universidadesConCorreccionRechazada: number;
  totalPreguntasEsperadas: number;
  totalPreguntasRecibidas: number;
  porcentajeGlobalRecepcion: number;
  categoriasCompletas: number;
  categoriasIncompletas: number;
  ultimaActividadAt: string | null;
  asOf: string;
  revision: string;
  categorias: ProcessDashboardCategoryDto[];
}

export interface ProcessDashboardCategoryDto {
  categoriaId: string;
  procesoCategoriaId: string;
  codigo: string;
  nombre: string;
  orden: number;
  aportePorUniversidad: number;
  cuotaExamen: number;
  universidadesParticipantes: number;
  preguntasEsperadas: number;
  preguntasRecibidas: number;
  preguntasFaltantes: number;
  porcentaje: number;
  universidadesCompletas: number;
  universidadesPendientes: number;
}

export interface ProcessDashboardUniversityDto {
  universidadId: string;
  codigo: string;
  nombre: string;
  responsable: {
    nombres: string;
    apellidos: string;
    dni: string;
    cargo: string | null;
    designadaAt: string;
  } | null;
  declaracionAceptada: boolean;
  declaracionAceptadaAt: string | null;
  etapaHabilitada: boolean;
  estadoCarga: 'PENDIENTE_RESPONSABLE' | 'PENDIENTE_DECLARACION' | 'PENDIENTE_CARGA' | 'CARGA_COMPLETA';
  loteVigenteId: string | null;
  numeroVersion: number | null;
  recibidoAt: string | null;
  preguntasEsperadas: number;
  preguntasRecibidas: number;
  porcentaje: number;
  estadoCorreccion: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CONSUMIDA' | null;
  ultimaActividadAt: string | null;
}

export interface ProcessDashboardMatrixCellDto {
  universidadId: string;
  categoriaId: string;
  procesoCategoriaId: string;
  esperado: number;
  recibido: number;
  faltante: number;
  completo: boolean;
}

export interface ProcessDashboardMatrixDto {
  universidades: Array<{
    universidadId: string;
    codigo: string;
    nombre: string;
  }>;
  categorias: Array<{
    categoriaId: string;
    procesoCategoriaId: string;
    codigo: string;
    nombre: string;
    orden: number;
    aportePorUniversidad: number;
  }>;
  celdas: ProcessDashboardMatrixCellDto[];
}

export interface ProcessDashboardActivityDto {
  id: string;
  tipo:
    | 'CARGA_INICIAL'
    | 'CARGA_REEMPLAZO'
    | 'SOLICITUD_CORRECCION'
    | 'CORRECCION_APROBADA'
    | 'CORRECCION_RECHAZADA'
    | 'DECLARACION_ACEPTADA'
    | 'RESPONSABLE_DESIGNADO'
    | 'TRANSICION_ETAPA'
    | 'OVERRIDE_ETAPA';
  descripcion: string;
  timestamp: string;
  universidadCodigo: string | null;
  universidadNombre: string | null;
}

export interface UniversityCategoryProgressDto {
  categoriaId: string;
  procesoCategoriaId: string;
  codigo: string;
  nombre: string;
  orden: number;
  esperado: number;
  recibido: number;
  faltante: number;
  completo: boolean;
  loteVigenteId?: string | null;
  estado?: string;
  estadoCorreccion?: string | null;
  solicitudId?: string | null;
  solicitudRowVersion?: string | null;
}

export interface UniversityMyProgressDto {
  procesoId: string;
  universidadId: string;
  codigo: string;
  nombre: string;
  responsable: {
    nombres: string;
    apellidos: string;
    dni: string;
    cargo: string | null;
    esTitularActual: boolean;
  } | null;
  declaracionAceptada: boolean;
  declaracionAceptadaAt: string | null;
  loteVigenteId: string | null;
  numeroVersion: number | null;
  recibidoAt: string | null;
  preguntasEsperadas: number;
  preguntasRecibidas: number;
  porcentaje: number;
  estadoCorreccion: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CONSUMIDA' | null;
  categorias: UniversityCategoryProgressDto[];
}

const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Action not allowed');
const notFound = () => new ApiError(404, 'NOT_FOUND', 'Process not found');

export class DashboardService {
  constructor(
    private readonly source: DataSource,
    private readonly clock: Clock,
  ) {}

  private checkAdminOrSuperadmin(actor: SessionIdentity): void {
    if (actor.user.rol_codigo !== 'SUPERADMIN' && actor.user.rol_codigo !== 'ADMIN') {
      throw forbidden();
    }
  }

  private async getProcessRow(processId: string): Promise<any> {
    const rows = await this.source.query(
      `SELECT * FROM preparacion.proceso_examen WHERE id = $1`,
      [processId],
    );
    if (!rows || rows.length === 0) throw notFound();
    return rows[0];
  }

  private async getActiveOverride(processId: string): Promise<any> {
    const rows = await this.source.query(
      `SELECT * FROM preparacion.override_etapa WHERE proceso_id = $1 AND revocado_at IS NULL ORDER BY desde DESC LIMIT 1`,
      [processId],
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  /**
   * Main dashboard summary: process KPIs + categories progress + ETag revision
   */
  async getProcessDashboard(
    actor: SessionIdentity,
    processId: string,
    ifNoneMatch?: string,
  ): Promise<{ notModified: boolean; revision: string; data?: ProcessDashboardSummaryDto }> {
    this.checkAdminOrSuperadmin(actor);
    const procRow = await this.getProcessRow(processId);
    const activeOverride = await this.getActiveOverride(processId);
    const detail = computeProcessDetail(procRow, activeOverride, this.clock.now());

    // Single aggregated summary query (Zero-decrypt, aggregates only)
    const summaryRaw = await this.source.query(
      `
      WITH enabled_cats AS (
        SELECT 
          COUNT(*)::int as total_cats,
          COALESCE(SUM(aporte_por_universidad), 0)::int as aporte_total_por_uni
        FROM preparacion.proceso_categoria
        WHERE proceso_id = $1 AND habilitada = true
      ),
      pu_stats AS (
        SELECT
          COUNT(DISTINCT pu.id)::int as total_unis,
          COUNT(DISTINCT CASE WHEN puc.lote_vigente_id IS NOT NULL THEN pu.id END)::int as unis_con_carga_vigente,
          COALESCE(SUM(li.conteo_preguntas), 0)::int as total_preguntas_recibidas
        FROM preparacion.proceso_universidad pu
        LEFT JOIN preparacion.proceso_universidad_categoria puc ON puc.proceso_universidad_id = pu.id AND puc.habilitada = true
        LEFT JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id
        WHERE pu.proceso_id = $1 AND pu.habilitada = true
      ),
      resp_stats AS (
        SELECT
          COUNT(DISTINCT CASE WHEN dr.id IS NOT NULL THEN pu.universidad_id END)::int as unis_con_responsable,
          COUNT(DISTINCT CASE WHEN ad.id IS NOT NULL THEN pu.universidad_id END)::int as unis_con_declaracion
        FROM preparacion.proceso_universidad pu
        LEFT JOIN preparacion.designacion_responsable dr ON dr.proceso_universidad_id = pu.id AND dr.finalizado_at IS NULL
        LEFT JOIN preparacion.aceptacion_declaracion ad ON ad.designacion_id = dr.id
        WHERE pu.proceso_id = $1 AND pu.habilitada = true
      ),
      corr_stats AS (
        SELECT
          COUNT(CASE WHEN sc.estado = 'PENDIENTE' THEN 1 END)::int as unis_con_correccion_pendiente,
          COUNT(CASE WHEN sc.estado = 'APROBADA' THEN 1 END)::int as unis_con_correccion_aprobada,
          COUNT(CASE WHEN sc.estado = 'RECHAZADA' THEN 1 END)::int as unis_con_correccion_rechazada
        FROM (
          SELECT DISTINCT ON (universidad_id) estado
          FROM preparacion.solicitud_correccion
          WHERE proceso_id = $1
          ORDER BY universidad_id, created_at DESC
        ) sc
      ),
      activity_max AS (
        SELECT MAX(ts) as ultima_actividad_at FROM (
          SELECT MAX(created_at) as ts FROM preparacion.lote_importacion WHERE proceso_id = $1
          UNION ALL
          SELECT MAX(created_at) as ts FROM preparacion.solicitud_correccion WHERE proceso_id = $1
          UNION ALL
          SELECT MAX(resuelto_at) as ts FROM preparacion.solicitud_correccion WHERE proceso_id = $1
          UNION ALL
          SELECT MAX(dr.designado_at) as ts FROM preparacion.proceso_universidad pu JOIN preparacion.designacion_responsable dr ON dr.proceso_universidad_id = pu.id WHERE pu.proceso_id = $1
          UNION ALL
          SELECT MAX(ad.aceptada_at) as ts FROM preparacion.aceptacion_declaracion ad WHERE ad.proceso_id = $1
          UNION ALL
          SELECT MAX(ocurrida_at) as ts FROM preparacion.transicion_proceso WHERE proceso_id = $1
          UNION ALL
          SELECT MAX(desde) as ts FROM preparacion.override_etapa WHERE proceso_id = $1
        ) sub
      )
      SELECT
        ec.total_cats,
        ec.aporte_total_por_uni,
        pus.total_unis,
        pus.unis_con_carga_vigente,
        pus.total_preguntas_recibidas,
        rs.unis_con_responsable,
        rs.unis_con_declaracion,
        cs.unis_con_correccion_pendiente,
        cs.unis_con_correccion_aprobada,
        cs.unis_con_correccion_rechazada,
        am.ultima_actividad_at
      FROM enabled_cats ec
      CROSS JOIN pu_stats pus
      CROSS JOIN resp_stats rs
      CROSS JOIN corr_stats cs
      CROSS JOIN activity_max am
      `,
      [processId],
    );

    const s = summaryRaw[0] || {};
    const totalUnis = s.total_unis || 0;
    const aportePorUni = s.aporte_total_por_uni || 0;
    const totalPreguntasEsperadas = totalUnis * aportePorUni;
    const totalPreguntasRecibidas = s.total_preguntas_recibidas || 0;
    const porcentajeGlobal =
      totalPreguntasEsperadas > 0
        ? Math.min(100, Math.round((totalPreguntasRecibidas / totalPreguntasEsperadas) * 1000) / 10)
        : 0;

    // Fetch categories progress (ordered by ProcesoCategoria.orden)
    const categories = await this.getProcessDashboardCategories(actor, processId);
    let categoriasCompletas = 0;
    let categoriasIncompletas = 0;
    for (const c of categories) {
      if (c.preguntasEsperadas > 0 && c.preguntasRecibidas >= c.preguntasEsperadas) {
        categoriasCompletas++;
      } else {
        categoriasIncompletas++;
      }
    }

    // Compute deterministic ETag revision based on business state & versions
    const revHash = createHash('sha256');
    revHash.update(processId);
    revHash.update(String(procRow.row_version));
    revHash.update(String(procRow.updated_at));
    revHash.update(String(totalUnis));
    revHash.update(String(s.unis_con_carga_vigente));
    revHash.update(String(totalPreguntasRecibidas));
    revHash.update(String(s.unis_con_responsable));
    revHash.update(String(s.unis_con_declaracion));
    revHash.update(String(s.unis_con_correccion_pendiente));
    revHash.update(String(s.unis_con_correccion_aprobada));
    revHash.update(String(s.unis_con_correccion_rechazada));
    revHash.update(String(s.ultima_actividad_at || ''));
    revHash.update(String(categoriasCompletas));
    revHash.update(String(detail.estadoCalculado));
    revHash.update(String(detail.etapaAbierta));
    const revision = revHash.digest('hex');

    const normalizedIfNoneMatch = ifNoneMatch?.replace(/^W\//, '').replace(/"/g, '');
    if (normalizedIfNoneMatch && normalizedIfNoneMatch === revision) {
      return { notModified: true, revision };
    }

    const data: ProcessDashboardSummaryDto = {
      procesoId: procRow.id,
      nombre: procRow.nombre,
      anio: procRow.anio,
      modo: procRow.modo || 'A',
      estado: procRow.estado,
      estadoCalculado: detail.estadoCalculado,
      etapaAbierta: detail.etapaAbierta,
      overrideActivo: detail.override !== null,
      totalUniversidades: totalUnis,
      universidadesConResponsable: s.unis_con_responsable || 0,
      universidadesConDeclaracion: s.unis_con_declaracion || 0,
      universidadesConCargaVigente: s.unis_con_carga_vigente || 0,
      universidadesPendientesCarga: Math.max(0, totalUnis - (s.unis_con_carga_vigente || 0)),
      universidadesConCorreccionPendiente: s.unis_con_correccion_pendiente || 0,
      universidadesConCorreccionAprobada: s.unis_con_correccion_aprobada || 0,
      universidadesConCorreccionRechazada: s.unis_con_correccion_rechazada || 0,
      totalPreguntasEsperadas,
      totalPreguntasRecibidas,
      porcentajeGlobalRecepcion: porcentajeGlobal,
      categoriasCompletas,
      categoriasIncompletas,
      ultimaActividadAt: s.ultima_actividad_at ? new Date(s.ultima_actividad_at).toISOString() : null,
      asOf: this.clock.now().toISOString(),
      revision,
      categorias: categories,
    };

    return { notModified: false, revision, data };
  }

  /**
   * Categories progress list (ordered strictly by pc.orden ASC)
   */
  async getProcessDashboardCategories(
    actor: SessionIdentity,
    processId: string,
  ): Promise<ProcessDashboardCategoryDto[]> {
    this.checkAdminOrSuperadmin(actor);
    await this.getProcessRow(processId);

    const rows = await this.source.query(
      `
      WITH pu_count AS (
        SELECT COUNT(*)::int as total_unis
        FROM preparacion.proceso_universidad
        WHERE proceso_id = $1 AND habilitada = true
      ),
      cat_by_uni AS (
        SELECT 
          pv.proceso_categoria_id,
          puc.universidad_id,
          COUNT(pv.id)::int as recibidas_uni
        FROM preparacion.proceso_universidad_categoria puc
        JOIN preparacion.pregunta_version pv ON pv.lote_id = puc.lote_vigente_id
        WHERE puc.proceso_id = $1 AND puc.habilitada = true
        GROUP BY pv.proceso_categoria_id, puc.universidad_id
      )
      SELECT
        pc.id as proceso_categoria_id,
        pc.categoria_id,
        cp.codigo,
        cp.nombre,
        pc.orden,
        pc.aporte_por_universidad,
        pc.cuota_examen,
        puc.total_unis as universidades_participantes,
        (pc.aporte_por_universidad * puc.total_unis)::int as preguntas_esperadas,
        COALESCE(SUM(cbu.recibidas_uni), 0)::int as preguntas_recibidas,
        COUNT(CASE WHEN cbu.recibidas_uni >= pc.aporte_por_universidad THEN 1 END)::int as universidades_completas
      FROM preparacion.proceso_categoria pc
      JOIN preparacion.categoria_pregunta cp ON cp.id = pc.categoria_id
      CROSS JOIN pu_count puc
      LEFT JOIN cat_by_uni cbu ON cbu.proceso_categoria_id = pc.id
      WHERE pc.proceso_id = $1 AND pc.habilitada = true
      GROUP BY pc.id, pc.categoria_id, cp.codigo, cp.nombre, pc.orden, pc.aporte_por_universidad, pc.cuota_examen, puc.total_unis
      ORDER BY pc.orden ASC
      `,
      [processId],
    );

    return rows.map((r: any) => {
      const esperadas = parseInt(r.preguntas_esperadas, 10) || 0;
      const recibidas = parseInt(r.preguntas_recibidas, 10) || 0;
      const participantes = parseInt(r.universidades_participantes, 10) || 0;
      const completas = parseInt(r.universidades_completas, 10) || 0;
      const faltantes = Math.max(0, esperadas - recibidas);
      const porcentaje = esperadas > 0 ? Math.min(100, Math.round((recibidas / esperadas) * 1000) / 10) : 0;

      return {
        categoriaId: r.categoria_id,
        procesoCategoriaId: r.proceso_categoria_id,
        codigo: r.codigo,
        nombre: r.nombre,
        orden: r.orden,
        aportePorUniversidad: r.aporte_por_universidad,
        cuotaExamen: r.cuota_examen,
        universidadesParticipantes: participantes,
        preguntasEsperadas: esperadas,
        preguntasRecibidas: recibidas,
        preguntasFaltantes: faltantes,
        porcentaje,
        universidadesCompletas: completas,
        universidadesPendientes: Math.max(0, participantes - completas),
      };
    });
  }

  /**
   * Universities progress list with responsible, declaration, upload, and correction status
   */
  async getProcessDashboardUniversities(
    actor: SessionIdentity,
    processId: string,
  ): Promise<ProcessDashboardUniversityDto[]> {
    this.checkAdminOrSuperadmin(actor);
    await this.getProcessRow(processId);

    const rows = await this.source.query(
      `
      WITH expected_per_uni AS (
        SELECT COUNT(*)::int as total_categorias, COALESCE(SUM(aporte_por_universidad), 0)::int as total_esperado
        FROM preparacion.proceso_categoria
        WHERE proceso_id = $1 AND habilitada = true
      ),
      active_responsable AS (
        SELECT
          pu.universidad_id,
          dr.id as designacion_id,
          ua.nombres,
          ua.apellidos,
          ua.dni,
          dr.cargo_snapshot as cargo,
          dr.designado_at,
          ad.id as aceptacion_id,
          ad.aceptada_at
        FROM preparacion.proceso_universidad pu
        JOIN preparacion.designacion_responsable dr ON dr.proceso_universidad_id = pu.id AND dr.finalizado_at IS NULL
        JOIN preparacion.usuario_aplicacion ua ON ua.id = dr.usuario_id
        LEFT JOIN preparacion.aceptacion_declaracion ad ON ad.designacion_id = dr.id
        WHERE pu.proceso_id = $1
      ),
      latest_correction AS (
        SELECT DISTINCT ON (universidad_id)
          universidad_id,
          id as correccion_id,
          estado as estado_correccion,
          created_at as solicitada_at,
          resuelto_at
        FROM preparacion.solicitud_correccion
        WHERE proceso_id = $1
        ORDER BY universidad_id, created_at DESC
      ),
      pu_loads AS (
        SELECT
          puc.universidad_id,
          COUNT(CASE WHEN puc.lote_vigente_id IS NOT NULL THEN 1 END)::int as categorias_cargadas,
          COALESCE(SUM(li.conteo_preguntas), 0)::int as preguntas_recibidas,
          MAX(li.numero_version) as max_version,
          MAX(li.recibido_at) as ultimo_recibido_at,
          MAX(puc.lote_vigente_id::text) as lote_vigente_id
        FROM preparacion.proceso_universidad_categoria puc
        LEFT JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id
        WHERE puc.proceso_id = $1 AND puc.habilitada = true
        GROUP BY puc.universidad_id
      )
      SELECT
        pu.universidad_id,
        pu.codigo_snapshot as codigo,
        pu.nombre_snapshot as nombre,
        pu.habilitada as etapa_habilitada,
        pul.lote_vigente_id,
        pul.max_version as numero_version,
        pul.ultimo_recibido_at as recibido_at,
        COALESCE(pul.preguntas_recibidas, 0)::int as preguntas_recibidas,
        epu.total_esperado as preguntas_esperadas, epu.total_categorias, COALESCE(pul.categorias_cargadas, 0)::int as categorias_cargadas,
        ar.nombres as resp_nombres,
        ar.apellidos as resp_apellidos,
        ar.dni as resp_dni,
        ar.cargo as resp_cargo,
        ar.designado_at as resp_designado_at,
        (ar.aceptacion_id IS NOT NULL) as declaracion_aceptada,
        ar.aceptada_at as declaracion_aceptada_at,
        lc.estado_correccion,
        GREATEST(pul.ultimo_recibido_at, ar.designado_at, ar.aceptada_at, lc.solicitada_at, lc.resuelto_at) as ultima_actividad_at
      FROM preparacion.proceso_universidad pu
      CROSS JOIN expected_per_uni epu
      LEFT JOIN pu_loads pul ON pul.universidad_id = pu.universidad_id
      LEFT JOIN active_responsable ar ON ar.universidad_id = pu.universidad_id
      LEFT JOIN latest_correction lc ON lc.universidad_id = pu.universidad_id
      WHERE pu.proceso_id = $1
      ORDER BY pu.nombre_snapshot ASC
      `,
      [processId],
    );

    return rows.map((r: any) => {
      const esperadas = parseInt(r.preguntas_esperadas, 10) || 0;
      const recibidas = parseInt(r.preguntas_recibidas, 10) || 0;
      const porcentaje = esperadas > 0 ? Math.min(100, Math.round((recibidas / esperadas) * 1000) / 10) : 0;

      let responsable = null;
      if (r.resp_dni) {
        responsable = {
          nombres: r.resp_nombres,
          apellidos: r.resp_apellidos,
          dni: r.resp_dni,
          cargo: r.resp_cargo || null,
          designadaAt: r.resp_designado_at ? new Date(r.resp_designado_at).toISOString() : '',
        };
      }

      // Derived status
      let estadoCarga: 'PENDIENTE_RESPONSABLE' | 'PENDIENTE_DECLARACION' | 'PENDIENTE_CARGA' | 'CARGA_COMPLETA';
      if (!responsable) {
        estadoCarga = 'PENDIENTE_RESPONSABLE';
      } else if (!r.declaracion_aceptada) {
        estadoCarga = 'PENDIENTE_DECLARACION';
      } else if (r.total_categorias > 0 && r.categorias_cargadas < r.total_categorias) {
        estadoCarga = 'PENDIENTE_CARGA';
      } else {
        estadoCarga = 'CARGA_COMPLETA';
      }

      return {
        universidadId: r.universidad_id,
        codigo: r.codigo,
        nombre: r.nombre,
        responsable,
        declaracionAceptada: !!r.declaracion_aceptada,
        declaracionAceptadaAt: r.declaracion_aceptada_at ? new Date(r.declaracion_aceptada_at).toISOString() : null,
        etapaHabilitada: !!r.etapa_habilitada,
        estadoCarga,
        loteVigenteId: r.lote_vigente_id || null,
        numeroVersion: r.numero_version !== null ? parseInt(r.numero_version, 10) : null,
        recibidoAt: r.recibido_at ? new Date(r.recibido_at).toISOString() : null,
        preguntasEsperadas: esperadas,
        preguntasRecibidas: recibidas,
        porcentaje,
        estadoCorreccion: r.estado_correccion || null,
        ultimaActividadAt: r.ultima_actividad_at ? new Date(r.ultima_actividad_at).toISOString() : null,
      };
    });
  }

  /**
   * University × Category matrix (expected, received, remaining, complete)
   */
  async getProcessDashboardMatrix(
    actor: SessionIdentity,
    processId: string,
  ): Promise<ProcessDashboardMatrixDto> {
    this.checkAdminOrSuperadmin(actor);
    await this.getProcessRow(processId);

    // Universities list
    const unis = await this.source.query(
      `
      SELECT universidad_id, codigo_snapshot as codigo, nombre_snapshot as nombre
      FROM preparacion.proceso_universidad
      WHERE proceso_id = $1 AND habilitada = true
      ORDER BY nombre_snapshot ASC
      `,
      [processId],
    );

    // Categories list (ordered strictly by pc.orden ASC)
    const cats = await this.source.query(
      `
      SELECT pc.id as proceso_categoria_id, pc.categoria_id, cp.codigo, cp.nombre, pc.orden, pc.aporte_por_universidad
      FROM preparacion.proceso_categoria pc
      JOIN preparacion.categoria_pregunta cp ON cp.id = pc.categoria_id
      WHERE pc.proceso_id = $1 AND pc.habilitada = true
      ORDER BY pc.orden ASC
      `,
      [processId],
    );

    // Matrix cells: count questions in active lote per category (Zero-decrypt)
    const cellRows = await this.source.query(
      `
      SELECT
        pu.universidad_id,
        pc.id as proceso_categoria_id,
        pc.categoria_id,
        pc.aporte_por_universidad as esperado,
        COALESCE(COUNT(pv.id), 0)::int as recibido
      FROM preparacion.proceso_universidad pu
      CROSS JOIN preparacion.proceso_categoria pc
      LEFT JOIN preparacion.proceso_universidad_categoria puc 
        ON puc.proceso_universidad_id = pu.id AND puc.proceso_categoria_id = pc.id AND puc.habilitada = true
      LEFT JOIN preparacion.pregunta_version pv ON pv.lote_id = puc.lote_vigente_id AND pv.proceso_categoria_id = pc.id
      WHERE pu.proceso_id = $1 AND pu.habilitada = true AND pc.proceso_id = $1 AND pc.habilitada = true
      GROUP BY pu.universidad_id, pc.id, pc.categoria_id, pc.aporte_por_universidad
      `,
      [processId],
    );

    const celdas: ProcessDashboardMatrixCellDto[] = cellRows.map((c: any) => {
      const esperado = parseInt(c.esperado, 10) || 0;
      const recibido = parseInt(c.recibido, 10) || 0;
      const faltante = Math.max(0, esperado - recibido);
      const completo = Boolean(c.lote_vigente_id);

      return {
        universidadId: c.universidad_id,
        categoriaId: c.categoria_id,
        procesoCategoriaId: c.proceso_categoria_id,
        esperado,
        recibido,
        faltante,
        completo,
      };
    });

    return {
      universidades: unis.map((u: any) => ({
        universidadId: u.universidad_id,
        codigo: u.codigo,
        nombre: u.nombre,
      })),
      categorias: cats.map((c: any) => ({
        categoriaId: c.categoria_id,
        procesoCategoriaId: c.proceso_categoria_id,
        codigo: c.codigo,
        nombre: c.nombre,
        orden: c.orden,
        aportePorUniversidad: c.aporte_por_universidad,
      })),
      celdas,
    };
  }

  /**
   * Safe recent activity feed from business metadata (Zero-decrypt, no plaintext)
   */
  async getProcessDashboardActivity(
    actor: SessionIdentity,
    processId: string,
    limit: number = 20,
  ): Promise<ProcessDashboardActivityDto[]> {
    this.checkAdminOrSuperadmin(actor);
    await this.getProcessRow(processId);

    const safeLimit = Math.min(100, Math.max(1, limit || 20));

    const rows = await this.source.query(
      `
      SELECT * FROM (
        SELECT 
          li.id::text as id,
          'CARGA_OFICIAL' as tipo,
          li.recibido_at as timestamp,
          pu.codigo_snapshot as universidad_codigo,
          pu.nombre_snapshot as universidad_nombre,
          CASE 
            WHEN li.numero_version = 1 THEN 'Carga inicial (v1) registrada: ' || li.conteo_preguntas::text || ' preguntas'
            ELSE 'Carga de reemplazo (v' || li.numero_version::text || ') registrada: ' || li.conteo_preguntas::text || ' preguntas'
          END as descripcion
        FROM preparacion.lote_importacion li
        JOIN preparacion.proceso_universidad pu ON pu.id = li.proceso_universidad_id
        WHERE li.proceso_id = $1

        UNION ALL

        SELECT
          sc.id::text as id,
          'SOLICITUD_CORRECCION' as tipo,
          sc.created_at as timestamp,
          u.codigo as universidad_codigo,
          u.nombre as universidad_nombre,
          'Solicitud de corrección de preguntas registrada (' || sc.estado || ')' as descripcion
        FROM preparacion.solicitud_correccion sc
        JOIN preparacion.universidad u ON u.id = sc.universidad_id
        WHERE sc.proceso_id = $1

        UNION ALL

        SELECT
          (sc.id::text || '-res') as id,
          'RESOLUCION_CORRECCION' as tipo,
          sc.resuelto_at as timestamp,
          u.codigo as universidad_codigo,
          u.nombre as universidad_nombre,
          CASE WHEN sc.estado = 'APROBADA' THEN 'Solicitud de corrección aprobada por administración' ELSE 'Solicitud de corrección rechazada' END as descripcion
        FROM preparacion.solicitud_correccion sc
        JOIN preparacion.universidad u ON u.id = sc.universidad_id
        WHERE sc.proceso_id = $1 AND sc.resuelto_at IS NOT NULL

        UNION ALL

        SELECT
          ad.id::text as id,
          'ACEPTACION_DECLARACION' as tipo,
          ad.aceptada_at as timestamp,
          u.codigo as universidad_codigo,
          u.nombre as universidad_nombre,
          'Declaración Jurada aceptada formalmente por responsable titular' as descripcion
        FROM preparacion.aceptacion_declaracion ad
        JOIN preparacion.designacion_responsable dr ON dr.id = ad.designacion_id
        JOIN preparacion.proceso_universidad pu ON pu.id = dr.proceso_universidad_id
        JOIN preparacion.universidad u ON u.id = pu.universidad_id
        WHERE ad.proceso_id = $1

        UNION ALL

        SELECT
          dr.id::text as id,
          'DESIGNACION_RESPONSABLE' as tipo,
          dr.designado_at as timestamp,
          u.codigo as universidad_codigo,
          u.nombre as universidad_nombre,
          'Responsable institucional designado: ' || dr.nombres_snapshot as descripcion
        FROM preparacion.designacion_responsable dr
        JOIN preparacion.proceso_universidad pu ON pu.id = dr.proceso_universidad_id
        JOIN preparacion.universidad u ON u.id = pu.universidad_id
        WHERE pu.proceso_id = $1

        UNION ALL

        SELECT
          tp.id::text as id,
          'TRANSICION_ETAPA' as tipo,
          tp.ocurrida_at as timestamp,
          NULL as universidad_codigo,
          NULL as universidad_nombre,
          'Transición de etapa de proceso: ' || tp.desde || ' -> ' || tp.hasta as descripcion
        FROM preparacion.transicion_proceso tp
        WHERE tp.proceso_id = $1

        UNION ALL

        SELECT
          oe.id::text as id,
          'OVERRIDE_ETAPA' as tipo,
          oe.desde as timestamp,
          NULL as universidad_codigo,
          NULL as universidad_nombre,
          'Override extraordinario de etapa: ' || oe.accion || ' ' || oe.etapa as descripcion
        FROM preparacion.override_etapa oe
        WHERE oe.proceso_id = $1
      ) activity
      ORDER BY timestamp DESC
      LIMIT $2
      `,
      [processId, safeLimit],
    );

    return rows.map((r: any) => ({
      id: r.id,
      tipo: r.tipo,
      descripcion: r.descripcion,
      timestamp: new Date(r.timestamp).toISOString(),
      universidadCodigo: r.universidad_codigo || null,
      universidadNombre: r.universidad_nombre || null,
    }));
  }

  /**
   * My progress: Exclusively for role UNIVERSIDAD, isolating all foreign universities
   */
  async getMyUniversityProgress(
    actor: SessionIdentity,
    processId: string,
  ): Promise<UniversityMyProgressDto> {
    if (actor.user.rol_codigo !== 'UNIVERSIDAD') {
      throw forbidden();
    }

    // Resolve user's university
    const membership = await this.source.query(
      `SELECT universidad_id FROM preparacion.usuario_universidad WHERE usuario_id = $1`,
      [actor.user.id],
    );
    if (!membership || membership.length === 0) {
      throw notFound();
    }
    const myUniId = membership[0].universidad_id;

    // Verify participation in process (anti-enumeration)
    const procUni = await this.source.query(
      `
      SELECT pu.*, p.modo as proceso_modo
      FROM preparacion.proceso_universidad pu
      JOIN preparacion.proceso_examen p ON p.id = pu.proceso_id
      WHERE pu.proceso_id = $1 AND pu.universidad_id = $2
      `,
      [processId, myUniId],
    );
    if (!procUni || procUni.length === 0) {
      throw notFound();
    }
    const pu = procUni[0];

    // Total expected for university
    const expRow = await this.source.query(
      `
      SELECT COALESCE(SUM(aporte_por_universidad), 0)::int as total_esperado
      FROM preparacion.proceso_categoria
      WHERE proceso_id = $1 AND habilitada = true
      `,
      [processId],
    );
    const preguntasEsperadas = expRow[0]?.total_esperado || 0;

    // Active titular
    const respRow = await this.source.query(
      `
      SELECT dr.*, ua.nombres, ua.apellidos, ua.dni, ad.id as aceptacion_id, ad.aceptada_at
      FROM preparacion.proceso_universidad pu
      JOIN preparacion.designacion_responsable dr ON dr.proceso_universidad_id = pu.id AND dr.finalizado_at IS NULL
      JOIN preparacion.usuario_aplicacion ua ON ua.id = dr.usuario_id
      LEFT JOIN preparacion.aceptacion_declaracion ad ON ad.designacion_id = dr.id
      WHERE pu.proceso_id = $1 AND pu.universidad_id = $2
      `,
      [processId, myUniId],
    );
    let responsable = null;
    let declaracionAceptada = false;
    let declaracionAceptadaAt: string | null = null;
    if (respRow.length > 0) {
      const r = respRow[0];
      responsable = {
        nombres: r.nombres,
        apellidos: r.apellidos,
        dni: r.dni,
        cargo: r.cargo_snapshot || null,
        esTitularActual: r.usuario_id === actor.user.id,
      };
      declaracionAceptada = !!r.aceptacion_id;
      declaracionAceptadaAt = r.aceptada_at ? new Date(r.aceptada_at).toISOString() : null;
    }

    // Query category stats for this university
    const pucStats = await this.source.query(
      `SELECT
         COUNT(puc.id)::int as total_categorias,
         COUNT(CASE WHEN puc.lote_vigente_id IS NOT NULL THEN 1 END)::int as categorias_cargadas,
         COALESCE(SUM(li.conteo_preguntas), 0)::int as preguntas_recibidas,
         MAX(li.numero_version) as max_version,
         MAX(li.recibido_at) as ultimo_recibido_at,
         MAX(puc.lote_vigente_id::text) as lote_vigente_id
       FROM preparacion.proceso_universidad_categoria puc
       LEFT JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id
       WHERE puc.proceso_id = $1 AND puc.universidad_id = $2 AND puc.habilitada = true`,
      [processId, myUniId],
    );
    const stats = pucStats[0] || {};
    const preguntasRecibidas = parseInt(stats.preguntas_recibidas, 10) || 0;
    const numeroVersion = stats.max_version !== null ? parseInt(stats.max_version, 10) : null;
    const recibidoAt = stats.ultimo_recibido_at ? new Date(stats.ultimo_recibido_at).toISOString() : null;
    const loteVigenteId = stats.lote_vigente_id || null;

    const porcentaje =
      preguntasEsperadas > 0 ? Math.min(100, Math.round((preguntasRecibidas / preguntasEsperadas) * 1000) / 10) : 0;

    // Latest correction
    const corrRow = await this.source.query(
      `
      SELECT estado FROM preparacion.solicitud_correccion
      WHERE proceso_id = $1 AND universidad_id = $2
      ORDER BY created_at DESC LIMIT 1
      `,
      [processId, myUniId],
    );
    const estadoCorreccion = corrRow.length > 0 ? corrRow[0].estado : null;

    // Per-category latest correction requests
    const corrCatRows = await this.source.query(
      `
      SELECT DISTINCT ON (proceso_categoria_id)
        id, proceso_categoria_id, estado, row_version
      FROM preparacion.solicitud_correccion
      WHERE proceso_id = $1 AND universidad_id = $2 AND proceso_categoria_id IS NOT NULL
      ORDER BY proceso_categoria_id, created_at DESC
      `,
      [processId, myUniId],
    );
    const corrMap = new Map<string, any>();
    for (const cr of corrCatRows) {
      corrMap.set(cr.proceso_categoria_id, cr);
    }

    // Category progress for my university (Zero-decrypt)
    const catRows = await this.source.query(
      `
      SELECT
        pc.id as proceso_categoria_id,
        pc.categoria_id,
        cp.codigo,
        cp.nombre,
        pc.orden,
        pc.aporte_por_universidad as esperado,
        COALESCE(COUNT(pv.id), 0)::int as recibido,
        puc.lote_vigente_id,
        puc.estado as estado_categoria
      FROM preparacion.proceso_categoria pc
      JOIN preparacion.categoria_pregunta cp ON cp.id = pc.categoria_id
      LEFT JOIN preparacion.proceso_universidad_categoria puc
        ON puc.proceso_id = pc.proceso_id AND puc.proceso_categoria_id = pc.id AND puc.universidad_id = $2 AND puc.habilitada = true
      LEFT JOIN preparacion.pregunta_version pv ON pv.lote_id = puc.lote_vigente_id AND pv.proceso_categoria_id = pc.id
      WHERE pc.proceso_id = $1 AND pc.habilitada = true
      GROUP BY pc.id, pc.categoria_id, cp.codigo, cp.nombre, pc.orden, pc.aporte_por_universidad, puc.lote_vigente_id, puc.estado
      ORDER BY pc.orden ASC
      `,
      [processId, myUniId],
    );

    const categorias: UniversityCategoryProgressDto[] = catRows.map((c: any) => {
      const esperado = parseInt(c.esperado, 10) || 0;
      const recibido = parseInt(c.recibido, 10) || 0;
      const faltante = Math.max(0, esperado - recibido);
      const completo = Boolean(c.lote_vigente_id);
      const corr = corrMap.get(c.proceso_categoria_id);

      return {
        categoriaId: c.categoria_id,
        procesoCategoriaId: c.proceso_categoria_id,
        codigo: c.codigo,
        nombre: c.nombre,
        orden: c.orden,
        esperado,
        recibido,
        faltante,
        completo,
        loteVigenteId: c.lote_vigente_id || null,
        estado: c.estado_categoria || 'PENDIENTE',
        estadoCorreccion: corr?.estado || null,
        solicitudId: corr?.id || null,
        solicitudRowVersion: corr ? String(corr.row_version) : null,
      };
    });

    return {
      procesoId: processId,
      universidadId: myUniId,
      codigo: pu.codigo_snapshot,
      nombre: pu.nombre_snapshot,
      responsable,
      declaracionAceptada,
      declaracionAceptadaAt,
      loteVigenteId,
      numeroVersion,
      recibidoAt,
      preguntasEsperadas,
      preguntasRecibidas,
      porcentaje,
      estadoCorreccion,
      categorias,
    };
  }
}
