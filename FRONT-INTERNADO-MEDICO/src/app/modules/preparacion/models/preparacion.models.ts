export interface PrepProfile {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
    rol: 'SUPERADMIN' | 'ADMIN' | 'UNIVERSIDAD' | 'EXPERTO';
}

export interface PrepUniversity {
    id: string;
    codigo: string;
    nombre: string;
    habilitada: boolean;
    revision: string;
}

export interface PrepUniversityUser {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
    rol: string;
    habilitado: boolean;
    cargo: string | null;
    telefono: string | null;
    correoInstitucional: string | null;
}

export interface PrepVersionSummary {
    id: string;
    contenidoId: string;
    numero: number;
    textoDigest: string;
    autorId: string;
    publicadaAt: string;
}

export interface PrepVersion extends PrepVersionSummary {
    texto: string;
}

export interface PrepContent {
    id: string;
    codigo: string;
    tipo: 'DECLARACION' | 'INSTRUCCIONES' | 'INFORMATIVO';
    nombre: string;
    habilitado: boolean;
    ultimaVersionNumero: number | null;
    revision: string;
    ultimaVersion?: PrepVersionSummary | null;
}

export interface PrepUser extends PrepProfile {
    habilitado: boolean;
    cargo: string | null;
    telefono: string | null;
    correoInstitucional: string | null;
    universidadId?: string | null;
    revision: string;
}

export interface PrepCategory {
    id: string;
    codigo: string;
    nombre: string;
    habilitada: boolean;
    revision: string;
}

export interface PrepProcess {
    id: string;
    nombre: string;
    anio: number;
    estado: 'BORRADOR' | 'RECEPCION_PREGUNTAS' | 'SELECCION_EXPERTOS' | 'REVISION_EXAMEN' | 'CERRADO' | 'GENERADO';
    totalPreguntas: number | null;
    numeroAlternativas: number | null;
    modo: 'A' | 'B' | null;
    zonaHoraria: string;
    recepcionInicio: string | null;
    recepcionFin: string | null;
    seleccionInicio: string | null;
    seleccionFin: string | null;
    configFrozenAt: string | null;
    seleccionStartedAt: string | null;
    revision: string;
    createdAt: string;
    updatedAt: string;
}

export interface PrepProcessDetail extends PrepProcess {
    estadoCalculado: string;
    etapaAbierta: boolean;
    override: {
        id: string;
        etapa: 'RECEPCION' | 'SELECCION';
        accion: 'ABRIR' | 'CERRAR';
        motivo: string;
        actorId: string;
        desde: string;
    } | null;
    bloqueoTransicion: string | null;
}

export interface PrepProcessCategory {
    id: string;
    procesoId: string;
    categoriaId: string;
    codigoSnapshot: string;
    nombreSnapshot: string;
    aportePorUniversidad: number;
    cuotaExamen: number;
    orden: number;
    comun: boolean;
    habilitada: boolean;
    revision: string;
}

export interface PrepProcessUniversity {
    id: string;
    procesoId: string;
    universidadId: string;
    codigoSnapshot: string;
    nombreSnapshot: string;
    habilitada: boolean;
    revision: string;
}

export interface PrepProcessContent {
    id: string;
    procesoId: string;
    tipo: string;
    contenidoId: string;
    versionId: string;
    numero: number;
    texto: string;
    textoDigest: string;
    publicadaAt: string;
    vigenteDesde: string;
    vigenteHasta: string | null;
    revision?: string;
}

export interface PrepResponsibleDesignation {
    id: string;
    procesoUniversidadId: string;
    usuarioId: string;
    designadoPor: string;
    dniSnapshot: string;
    nombresSnapshot: string;
    cargoSnapshot: string | null;
    telefonoSnapshot: string | null;
    correoSnapshot: string | null;
    designadoAt: string;
    finalizadoAt: string | null;
    esTitularActual: boolean;
}

export interface PrepDeclarationAcceptance {
    id: string;
    designacionId: string;
    procesoId: string;
    usuarioId: string;
    contenidoVersionId: string;
    textoDigest: string;
    aceptadaAt: string;
}

export interface PrepUniversityCompliance {
    procesoId: string;
    procesoNombre: string;
    procesoEstado: string;
    universidadId: string;
    universidadCodigo: string;
    universidadNombre: string;
    declaracionFijada: {
        versionId: string;
        numero: number;
        publicadaAt: string;
        textoDigest: string;
    } | null;
    responsableVigente: PrepResponsibleDesignation | null;
    declaracionAceptada: boolean;
    aceptacionVigente: PrepDeclarationAcceptance | null;
    historialDesignaciones: Array<{
        designacion: PrepResponsibleDesignation;
        aceptaciones: PrepDeclarationAcceptance[];
    }>;
}

export interface PrepUploadBatch {
    loteId: string;
    procesoId: string;
    procesoNombre?: string;
    procesoCategoriaId?: string;
    categoriaId?: string;
    categoriaCodigo?: string;
    categoriaNombre?: string;
    universidadId: string;
    universidadNombre?: string;
    universidadCodigo?: string;
    usuarioId?: string;
    archivoNombreOriginal: string;
    archivoSizeBytes: number;
    archivoSha256Hex: string;
    conteoPreguntas: number;
    numeroVersion: number;
    loteAnteriorId: string | null;
    solicitudId: string | null;
    esReemplazo: boolean;
    esVigente: boolean;
    estado: 'RECIBIDO' | 'VALIDADO' | 'ACEPTADO' | 'RECHAZADO';
    createdAt: string;
}

export interface PrepUploadValidationError {
    fila?: number;
    campo?: string;
    codigoError: string;
    mensaje: string;
}

export interface PrepCorrectionRequest {
    id: string;
    procesoId: string;
    procesoCategoriaId?: string;
    categoriaId?: string;
    categoriaCodigo?: string;
    categoriaNombre?: string;
    universidadId: string;
    procesoUniversidadId?: string;
    universidadCodigo?: string;
    universidadNombre?: string;
    loteAnteriorId: string;
    solicitanteId: string;
    solicitanteNombre?: string;
    motivo: string;
    estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CONSUMIDA';
    solicitadaAt: string;
    resueltoPor?: string | null;
    resueltoPorNombre?: string | null;
    resueltoAt?: string | null;
    decision?: 'APROBADA' | 'RECHAZADA' | null;
    respuestaMotivo?: string | null;
    nuevoLoteId?: string | null;
    consumidaAt?: string | null;
    rowVersion: string;
}

export interface PrepDashboardCategory {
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

export interface PrepDashboardSummary {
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
    categorias: PrepDashboardCategory[];
}

export interface PrepDashboardUniversity {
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

export interface PrepDashboardMatrixCell {
    universidadId: string;
    categoriaId: string;
    procesoCategoriaId: string;
    esperado: number;
    recibido: number;
    faltante: number;
    completo: boolean;
}

export interface PrepDashboardMatrix {
    universidades: Array<{ universidadId: string; codigo: string; nombre: string; }>;
    categorias: Array<{
        categoriaId: string;
        procesoCategoriaId: string;
        codigo: string;
        nombre: string;
        orden: number;
        aportePorUniversidad: number;
    }>;
    celdas: PrepDashboardMatrixCell[];
}

export interface PrepDashboardActivity {
    id: string;
    tipo: string;
    timestamp: string;
    universidadCodigo: string | null;
    universidadNombre: string | null;
    descripcion: string;
}

export interface PrepUniversityMyProgress {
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
    categorias: Array<{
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
        estadoCorreccion?: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CONSUMIDA' | null;
        solicitudId?: string | null;
        solicitudRowVersion?: string | null;
    }>;
}

export interface PrepBankAlternative {
    posicion: number;
    texto: string;
}

export interface PrepBankCategorySummary {
    categoriaId: string;
    codigo: string;
    nombre: string;
    orden: number;
    total: number;
}

export interface PrepBankQuestion {
    id: string;
    preguntaVersionId: string;
    codigoOriginal: string;
    categoria: {
        id: string;
        codigo: string;
        nombre: string;
        orden: number;
    };
    enunciado: string;
    alternativas: PrepBankAlternative[];
    universidad: {
        id: string;
        codigo: string;
        nombre: string;
    };
    numeroVersion: number;
    createdAt: string;
    selectionState?: 'AVAILABLE' | 'RESERVED' | 'CONFIRMED';
    isReservedByMe?: boolean;
    isConfirmedByMe?: boolean;
}

export interface PrepBankPagination {
    limit: number;
    offset: number;
    total: number;
    hasMore: boolean;
    nextCursor: string | null;
}

export interface PrepBankResumen {
    totalVigente: number;
    porCategoria: PrepBankCategorySummary[];
}

export interface PrepBankListResult {
    items: PrepBankQuestion[];
    pagination: PrepBankPagination;
    resumen: PrepBankResumen;
}

export interface PrepBankQueryParams {
    limit?: number;
    offset?: number;
    cursor?: string;
    categoriaId?: string;
    universidadId?: string;
    selectionState?: 'AVAILABLE' | 'RESERVED' | 'CONFIRMED';
}

export interface ProcessExpertCategoryDto {
    procesoCategoriaId: string;
    categoriaId: string;
    codigo: string;
    nombre: string;
    orden: number;
    habilitado: boolean;
}

export interface ProcessExpertDto {
    id: string;
    procesoId: string;
    usuarioId: string;
    dni: string;
    nombres: string;
    apellidos: string;
    habilitado: boolean;
    categorias: ProcessExpertCategoryDto[];
    createdAt: string;
    updatedAt: string;
    revision: string;
}

export interface AvailableExpertDto {
    id: string;
    dni: string;
    nombres: string;
    apellidos: string;
    correoInstitucional: string | null;
    telefono: string | null;
    habilitado: boolean;
    alreadyAssigned: boolean;
}

export interface SelectionCategoryConfigDto {
    procesoCategoriaId: string;
    categoriaId: string;
    codigo: string;
    nombre: string;
    orden: number;
    cuotaExamen: number;
    preguntasBancoVigente: number;
    cuotaCubierta: boolean;
    expertosAsignados: number;
    expertosCubiertos: boolean;
}

export interface ProcessSelectionConfigDto {
    procesoId: string;
    procesoNombre: string;
    estado: string;
    modo: string;
    totalPreguntas: number;
    cuotaTotalAsignada: number;
    cuotaCompleta: boolean;
    readyForSelection: boolean;
    blockingReasons: string[];
    categorias: SelectionCategoryConfigDto[];
}

export interface PrepReadinessCheck {
    code: string;
    label: string;
    completed: boolean;
    required: boolean;
    message: string;
    actionTarget: string | null;
    detail?: string;
}

export interface PrepProcessReadiness {
    procesoId?: string;
    ready: boolean;
    completed: number;
    total: number;
    checks: PrepReadinessCheck[];
    frozenFieldsOnActivation: string[];
}

export interface PrepSelectionReadiness {
    ready: boolean;
    completed: number;
    total: number;
    checks: PrepReadinessCheck[];
}

export interface AvailableDeclarationVersion {
    versionId: string;
    contenidoId: string;
    contenidoCodigo: string;
    contenidoNombre: string;
    numero: number;
    publicadaAt: string;
    textoDigest: string;
}

export interface ExpertMyAssignmentCategoryDto {
    procesoCategoriaId: string;
    categoriaId: string;
    codigo: string;
    nombre: string;
    orden: number;
    cuotaExamen: number;
    preguntasDisponibles: number;
    cuotaIndividual?: number;
    misConfirmadas?: number;
    misReservadas?: number;
    misSeleccionadas?: number;
    esCompartida?: boolean;
    comun?: boolean;
    bloqueada?: boolean;
    totalExpertosAsignados?: number;
}

export interface ExpertMyAssignmentsDto {
    procesoExpertoId?: string;
    procesoId: string;
    procesoNombre: string;
    procesoEstado?: string;
    estado?: string;
    modo?: string;
    etapaAbierta?: boolean;
    habilitado: boolean;
    faseActual?: 'ESPECIFICA' | 'GENERAL';
    avanzadoGeneralesAt?: string | null;
    posicionLlegada?: number | null;
    puedeAvanzarGenerales?: boolean;
    categorias: ExpertMyAssignmentCategoryDto[];
}

export interface ProcessQuestionSelectionDto {
    id?: string;
    procesoId: string;
    preguntaId: string;
    preguntaVersionId: string;
    procesoCategoriaId: string;
    procesoExpertoId: string;
    estado: 'RESERVADA' | 'CONFIRMADA' | 'LIBERADA';
    reservadaAt: string;
    confirmadaAt?: string | null;
    liberadaAt?: string | null;
    rowVersion: number;
}

export interface SelectionProgressCategoryDto {
    procesoCategoriaId: string;
    categoriaId: string;
    codigo: string;
    nombre: string;
    orden: number;
    cuotaExamen: number;
    bancoTotal: number;
    confirmadas: number;
    reservadas: number;
    disponibles: number;
    restanteCuota: number;
    completada: boolean;
    porcentajeAvance: number;
}

export interface SelectionProgressDto {
    procesoId: string;
    procesoNombre: string;
    procesoEstado: string;
    totalRequerido: number;
    totalConfirmadas: number;
    totalReservadas: number;
    totalBanco: number;
    listoParaRevision: boolean;
    categorias: SelectionProgressCategoryDto[];
}

export interface MySelectedQuestionItemDto {
    seleccionId: string;
    preguntaId: string;
    preguntaVersionId: string;
    codigoOriginal: string;
    categoriaId: string;
    categoriaCodigo: string;
    categoriaNombre: string;
    procesoCategoriaId: string;
    estado: 'RESERVADA' | 'CONFIRMADA';
    reservadaAt: string;
    confirmadaAt?: string | null;
}

export interface MySelectionDto {
    procesoId: string;
    procesoExpertoId: string;
    totalReservadas: number;
    totalConfirmadas: number;
    reservadas: MySelectedQuestionItemDto[];
    confirmadas: MySelectedQuestionItemDto[];
    totalActivas?: number;
}

export interface PrepReviewCategorySummary {
    procesoCategoriaId: string;
    categoriaCodigo: string;
    categoriaNombre: string;
    orden: number;
    cuotaExamen: number;
    preguntasEfectivas: number;
    preguntasSustituidas: number;
    observacionesResueltas: number;
    completo: boolean;
    observacionesAbiertas: number;
}

export interface PrepReviewSummary {
    procesoId: string;
    etapaActual: string;
    totalEsperado: number;
    totalEfectivo: number;
    totalObservaciones: number;
    observacionesAbiertas: number;
    observacionesResueltas: number;
    observacionesDescartadas: number;
    totalSustituciones: number;
    listoParaCierre: boolean;
    categorias: PrepReviewCategorySummary[];
}

export interface PrepReviewQuestionItem {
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

export interface PrepReviewAlternative {
    posicion: number;
    texto: string;
}

export interface PrepReviewObservation {
    id: string;
    procesoId: string;
    preguntaId: string;
    creadoPor: {
        id: string;
        dni: string;
        nombres: string;
        apellidos: string;
        rol: string;
    };
    motivo: string;
    estado: 'ABIERTA' | 'SUBSANADA' | 'DESCARTADA' | 'RECHAZADA';
    resolucionMotivo: string | null;
    resueltoPor: {
        id: string;
        dni: string;
        nombres: string;
        apellidos: string;
        rol: string;
    } | null;
    resueltoAt: string | null;
    createdAt: string;
}

export interface PrepReviewQuestionDetail {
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
    alternativas: PrepReviewAlternative[];
    observaciones: PrepReviewObservation[];
}

export interface PrepReplacementCandidate {
    preguntaId: string;
    codigoOriginal: string;
    universidadCodigo: string;
    universidadNombre: string;
    numeroVersion: number;
    createdAt: string;
    universidad?: {
        id?: string;
        codigo: string;
        nombre: string;
    };
}

export interface PrepReviewReadiness {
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

export interface PrepReviewQuestionsQuery {
    procesoCategoriaId?: string;
    estadoObservacion?: string;
    soloReemplazos?: boolean;
    limit?: number;
    offset?: number;
}

export interface PrepGenerationCategorySummary {
    procesoCategoriaId: string;
    categoriaCodigo: string;
    categoriaNombre: string;
    orden: number;
    cuotaExamen: number;
    preguntasGeneradas: number;
    rangoNumeros: {
        inicio: number;
        fin: number;
    };
}

export interface PrepExamGenerationSummary {
    examenId: string;
    procesoId: string;
    generadoPor: {
        id: string;
        nombres: string;
        apellidos: string;
        rol: string;
    };
    totalPreguntas: number;
    composicionDigest: string;
    generadoAt: string;
    categorias: PrepGenerationCategorySummary[];
}

export interface PrepTraceabilityItem {
    numeroFinal: number;
    preguntaVersionNumero: number;
    loteSha256: string;
    preguntaVersionId: string;
    codigoPreguntaSnapshot: string;
    categoria: {
        id: string;
        codigo: string;
        nombre: string;
        orden: number;
    };
    universidad: {
        id: string;
        codigo: string;
        nombre: string;
    };
    lote: {
        id: string;
        numeroVersion: number | null;
        archivoNombre: string;
        cargadoPor: {
            id: string;
            nombres: string;
            apellidos: string;
            numeroDocumento: string;
        } | null;
        cargadoAt: string;
    };
    esReemplazo: boolean;
    seleccion: {
        experto: {
            id: string;
            nombres: string;
            apellidos: string;
        } | null;
        confirmadaAt: string | null;
    } | null;
    sustitucion: {
        id: string;
        motivo: string;
        sustituidoPor: {
            id: string;
            nombres: string;
            apellidos: string;
        };
        sustituidoAt: string;
        preguntaDescartadaCodigo: string;
    } | null;
    totalObservaciones: number;
}

export interface PrepQuestionLineage extends PrepTraceabilityItem {
    historialSelecciones: Array<{
        id: string;
        estado: 'RESERVADA' | 'LIBERADA' | 'CONFIRMADA';
        experto: { id: string; nombres: string; apellidos: string };
        reservadaAt: string;
        confirmadaAt: string | null;
        liberadaAt: string | null;
    }>;
    observaciones: Array<{
        id: string;
        motivo: string;
        estado: string;
        creadoPor: {
            id: string;
            nombres: string;
            apellidos: string;
            rol: string;
        };
        creadoEn: string;
        resueltoPor: {
            id: string;
            nombres: string;
            apellidos: string;
        } | null;
        resolucionMotivo: string | null;
        resueltoEn: string | null;
    }>;
    eventosAuditoria: Array<{
        id: string;
        accion: string;
        ocurridoAt: string;
        resultado: string;
        rol: string;
        actor: {
            nombres: string;
            apellidos: string;
        } | null;
    }>;
}

export interface PrepTraceabilityQuery {
    categoriaId?: string;
    universidadId?: string;
    search?: string;
}

export interface PrepModeBCategoryReadiness {
    procesoCategoriaId: string;
    codigo: string;
    nombre: string;
    cuota: number;
    preguntasEfectivas: number;
    respuestasProtegidas: number;
    faltantes: number;
    ready: boolean;
}

export interface PrepModeBReadiness {
    procesoId: string;
    modo: 'A' | 'B';
    ready: boolean;
    totalRequeridas: number;
    preguntasEfectivas: number;
    respuestasProtegidas: number;
    faltantes: number;
    categorias: PrepModeBCategoryReadiness[];
}

export interface PrepProtectedAnswerReveal {
    versionId: string;
    posicion: number;
    letra: string;
}

export type SessionState = 'UNKNOWN' | 'ANONYMOUS' | 'NORMAL' | 'CAMBIO_PASSWORD';

export interface PrepAuditEventItem {
    id: string;
    procesoId: string | null;
    actorId: string | null;
    actorNombre: string | null;
    actorDni: string | null;
    rolSnapshot: string;
    accion: string;
    objetoTipo: string;
    objetoId: string | null;
    resultado: 'SUCCESS' | 'DENIED' | 'FAILED';
    requestId: string;
    ocurridoAt: string;
    detalleSeguro: Record<string, unknown>;
}

export interface PrepAuditFilter {
    procesoId?: string;
    actorId?: string;
    rol?: string;
    accion?: string;
    resultado?: 'SUCCESS' | 'DENIED' | 'FAILED';
    desde?: string;
    hasta?: string;
    requestId?: string;
    cursor?: string;
    limit?: number;
}

export interface PrepAuditQueryResult {
    data: PrepAuditEventItem[];
    meta: {
        limit: number;
        nextCursor: string | null;
        hasMore: boolean;
        requestId: string;
    };
}
