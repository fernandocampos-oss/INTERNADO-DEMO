import type {
  ProcessDto,
  ProcessDetailDto,
  ActiveOverrideDto,
  ProcessCategoryConfigDto,
  ProcessUniversityConfigDto,
  ResponsibleDesignationDto,
  DeclarationAcceptanceDto,
  UploadBatchDto,
  UploadBatchDetailDto,
  CorrectionRequestDto,
  ProcessExpertDto,
  ProcessExpertCategoryDto,
  MySelectionItemDto,
} from '../process.types';

export function processDto(row: any): ProcessDto {
  return {
    id: row.id,
    nombre: row.nombre,
    anio: row.anio,
    estado: row.estado,
    totalPreguntas: row.total_preguntas ?? null,
    numeroAlternativas: row.numero_alternativas ?? null,
    modo: row.modo ?? null,
    zonaHoraria: row.zona_horaria,
    recepcionInicio: row.recepcion_inicio ? new Date(row.recepcion_inicio).toISOString() : null,
    recepcionFin: row.recepcion_fin ? new Date(row.recepcion_fin).toISOString() : null,
    seleccionInicio: row.seleccion_inicio ? new Date(row.seleccion_inicio).toISOString() : null,
    seleccionFin: row.seleccion_fin ? new Date(row.seleccion_fin).toISOString() : null,
    configFrozenAt: row.config_frozen_at ? new Date(row.config_frozen_at).toISOString() : null,
    seleccionStartedAt: row.seleccion_started_at ? new Date(row.seleccion_started_at).toISOString() : null,
    revision: String(row.row_version),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function computeProcessDetail(row: any, activeOverride: any, clockNow: Date): ProcessDetailDto {
  const base = processDto(row);
  const now = clockNow.getTime();

  let override: ActiveOverrideDto | null = null;
  if (activeOverride) {
    override = {
      id: activeOverride.id,
      etapa: activeOverride.etapa,
      accion: activeOverride.accion,
      motivo: activeOverride.motivo,
      actorId: activeOverride.actor_id,
      desde: new Date(activeOverride.desde).toISOString(),
    };
  }

  let etapaAbierta = false;
  if (row.estado === 'RECEPCION_PREGUNTAS') {
    if (activeOverride && activeOverride.etapa === 'RECEPCION') {
      etapaAbierta = activeOverride.accion === 'ABRIR';
    } else if (row.recepcion_inicio && row.recepcion_fin) {
      const start = new Date(row.recepcion_inicio).getTime();
      const end = new Date(row.recepcion_fin).getTime();
      etapaAbierta = now >= start && now < end;
    }
  } else if (row.estado === 'SELECCION_EXPERTOS') {
    if (activeOverride && activeOverride.etapa === 'SELECCION') {
      etapaAbierta = activeOverride.accion === 'ABRIR';
    } else if (row.seleccion_inicio && row.seleccion_fin) {
      const start = new Date(row.seleccion_inicio).getTime();
      const end = new Date(row.seleccion_fin).getTime();
      etapaAbierta = now >= start && now < end;
    }
  }

  let bloqueoTransicion: string | null = null;
  if (row.estado === 'BORRADOR') {
    if (!row.total_preguntas || !row.numero_alternativas || !row.modo) {
      bloqueoTransicion = 'Configuracion estructural incompleta';
    } else if (!row.recepcion_inicio || !row.recepcion_fin || !row.seleccion_inicio || !row.seleccion_fin) {
      bloqueoTransicion = 'Calendario de fechas incompleto';
    }
  } else if (row.estado === 'RECEPCION_PREGUNTAS') {
    if (etapaAbierta) {
      bloqueoTransicion = 'La etapa de recepcion de preguntas permanece abierta';
    }
  } else if (row.estado === 'SELECCION_EXPERTOS') {
    if (etapaAbierta) {
      bloqueoTransicion = 'La etapa de seleccion de expertos permanece abierta';
    }
  } else if (row.estado === 'CERRADO' || row.estado === 'GENERADO') {
    bloqueoTransicion = 'Proceso concluido';
  }

  return {
    ...base,
    estadoCalculado: row.estado,
    etapaAbierta,
    override,
    bloqueoTransicion,
  };
}

export function extractRow(queryResult: any): any {
  if (Array.isArray(queryResult) && Array.isArray(queryResult[0])) {
    return queryResult[0][0];
  }
  if (Array.isArray(queryResult)) {
    return queryResult[0];
  }
  return queryResult;
}

export function mapProcessCategoryConfig(r: any): ProcessCategoryConfigDto {
  return {
    id: r.id,
    procesoId: r.proceso_id,
    categoriaId: r.categoria_id,
    codigoSnapshot: r.codigo_snapshot,
    nombreSnapshot: r.nombre_snapshot,
    aportePorUniversidad: r.aporte_por_universidad,
    cuotaExamen: r.cuota_examen,
    orden: r.orden,
    comun: r.comun,
    habilitada: r.habilitada,
  };
}

export function mapProcessUniversityConfig(r: any): ProcessUniversityConfigDto {
  return {
    id: r.id,
    procesoId: r.proceso_id,
    universidadId: r.universidad_id,
    codigoSnapshot: r.codigo_snapshot,
    nombreSnapshot: r.nombre_snapshot,
    habilitada: r.habilitada,
    revision: String(r.row_version),
  };
}

export function mapResponsibleDesignation(row: any): ResponsibleDesignationDto {
  return {
    id: row.id,
    procesoUniversidadId: row.proceso_universidad_id,
    usuarioId: row.usuario_id,
    designadoPor: row.designado_por,
    dniSnapshot: row.dni_snapshot,
    nombresSnapshot: row.nombres_snapshot,
    cargoSnapshot: row.cargo_snapshot ?? null,
    telefonoSnapshot: row.telefono_snapshot ?? null,
    correoSnapshot: row.correo_snapshot ?? null,
    designadoAt: new Date(row.designado_at).toISOString(),
    finalizadoAt: row.finalizado_at ? new Date(row.finalizado_at).toISOString() : null,
    esTitularActual: Boolean(row.es_titular_actual),
  };
}

export function mapDeclarationAcceptance(row: any): DeclarationAcceptanceDto {
  return {
    id: row.id,
    designacionId: row.designacion_id,
    procesoId: row.proceso_id,
    usuarioId: row.usuario_id,
    contenidoVersionId: row.contenido_version_id,
    textoDigest: row.texto_digest,
    aceptadaAt: new Date(row.aceptada_at).toISOString(),
    requestId: row.request_id,
  };
}

export function mapUploadBatch(row: any): UploadBatchDto {
  return {
    id: row.id,
    procesoId: row.proceso_id,
    universidadId: row.universidad_id,
    universidadCodigo: row.uni_codigo ?? row.universidad_codigo,
    universidadNombre: row.uni_nombre ?? row.universidad_nombre,
    procesoCategoriaId: row.proceso_categoria_id ?? undefined,
    categoriaId: row.categoria_id ?? undefined,
    categoriaCodigo: row.cat_codigo ?? row.categoria_codigo,
    categoriaNombre: row.cat_nombre ?? row.categoria_nombre,
    numeroVersion: row.numero_version !== null ? Number(row.numero_version) : null,
    estado: row.estado,
    recibidoAt: new Date(row.recibido_at).toISOString(),
    aceptadoAt: row.aceptado_at ? new Date(row.aceptado_at).toISOString() : null,
    conteoPreguntas: Number(row.conteo_preguntas),
    archivoNombreOriginal: row.archivo_nombre_original,
    archivoSizeBytes: Number(row.archivo_size_bytes),
    archivoSha256Hex: row.archivo_sha256_hex ?? (Buffer.isBuffer(row.archivo_sha256) ? row.archivo_sha256.toString('hex') : String(row.archivo_sha256 || '')),
    loteAnteriorId: row.lote_anterior_id ?? null,
    solicitudId: row.solicitud_id ?? null,
    esVigente: Boolean(row.es_vigente),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function mapUploadBatchDetail(row: any): UploadBatchDetailDto {
  return {
    ...mapUploadBatch(row),
    resumenErrores: row.resumen_errores ?? null,
  };
}

export function mapCorrectionRequest(row: any): CorrectionRequestDto {
  return {
    id: row.id,
    procesoId: row.proceso_id,
    universidadId: row.universidad_id,
    universidadCodigo: row.uni_codigo ?? row.universidad_codigo,
    universidadNombre: row.uni_nombre ?? row.universidad_nombre,
    procesoCategoriaId: row.proceso_categoria_id ?? undefined,
    categoriaId: row.categoria_id ?? undefined,
    categoriaCodigo: row.cat_codigo ?? row.categoria_codigo,
    categoriaNombre: row.cat_nombre ?? row.categoria_nombre,
    loteAnteriorId: row.lote_anterior_id,
    solicitanteId: row.solicitante_id,
    solicitanteDni: row.solicitante_dni,
    solicitanteNombre: row.solicitante_nombre,
    motivo: row.motivo,
    estado: row.estado,
    resueltoPor: row.resuelto_por ?? null,
    resueltoPorNombre: row.resuelto_por_nombre ?? null,
    resueltoAt: row.resuelto_at ? new Date(row.resuelto_at).toISOString() : null,
    respuestaMotivo: row.respuesta_motivo ?? null,
    nuevoLoteId: row.nuevo_lote_id ?? null,
    consumidaAt: row.consumida_at ? new Date(row.consumida_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    revision: String(row.row_version),
  };
}
