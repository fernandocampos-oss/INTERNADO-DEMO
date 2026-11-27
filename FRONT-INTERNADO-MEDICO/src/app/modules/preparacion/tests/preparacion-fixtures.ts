import {
    PrepProfile,
    PrepUser,
    PrepUniversity,
    PrepContent,
    PrepVersion,
    PrepCategory,
    PrepProcessDetail,
    PrepProcessCategory,
    PrepProcessUniversity,
    PrepResponsibleDesignation,
    PrepProcessContent,
    PrepUniversityCompliance,
    PrepUploadBatch,
    PrepCorrectionRequest,
    PrepDashboardSummary,
    PrepDashboardCategory,
    PrepDashboardUniversity,
    PrepDashboardMatrix,
    PrepDashboardActivity,
    PrepUniversityMyProgress,
    ProcessExpertCategoryDto,
    ProcessExpertDto,
    AvailableExpertDto,
    SelectionCategoryConfigDto,
    ProcessSelectionConfigDto,
    ExpertMyAssignmentsDto,
    ProcessQuestionSelectionDto,
    SelectionProgressDto,
    MySelectionDto,
    PrepReviewCategorySummary,
    PrepReviewSummary,
    PrepReviewQuestionItem,
    PrepReviewObservation,
    PrepReviewQuestionDetail,
    PrepReplacementCandidate,
    PrepReviewReadiness,
    PrepGenerationCategorySummary,
    PrepExamGenerationSummary,
    PrepTraceabilityItem,
    PrepQuestionLineage
} from '../preparacion-session.service';

export const profile: PrepProfile = { id: '10000000-0000-4000-8000-000000000001', dni: '00001001', nombres: 'Ficticio', apellidos: 'Prueba', rol: 'SUPERADMIN' };
export const user: PrepUser = { ...profile, rol: 'EXPERTO', revision: '1', habilitado: true, cargo: null, telefono: null, correoInstitucional: null };
export const uniUser: PrepUser = {
    id: '10000000-0000-4000-8000-000000000003', dni: '00001003', nombres: 'Uni', apellidos: 'Representante',
    rol: 'UNIVERSIDAD', revision: '1', habilitado: true, cargo: 'Decano', telefono: null, correoInstitucional: 'decano@unmsm.edu.pe',
    universidadId: '20000000-0000-4000-8000-000000000001'
};
export const testUni: PrepUniversity = {
    id: '20000000-0000-4000-8000-000000000001', codigo: 'UNMSM', nombre: 'Universidad Nacional Mayor de San Marcos',
    habilitada: true, revision: '1'
};
export const testContent: PrepContent = {
    id: '30000000-0000-4000-8000-000000000001', codigo: 'DECLARACION_JURADA', tipo: 'DECLARACION',
    nombre: 'Declaración Jurada Oficial', habilitado: true, ultimaVersionNumero: 1, revision: '2',
    ultimaVersion: {
        id: '40000000-0000-4000-8000-000000000001', contenidoId: '30000000-0000-4000-8000-000000000001',
        numero: 1, textoDigest: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        autorId: profile.id, publicadaAt: '2026-09-24T12:00:00.000Z'
    }
};
export const testVersion: PrepVersion = {
    ...testContent.ultimaVersion!,
    texto: 'Texto oficial e inmutable de la Declaración Jurada para el internado médico.'
};

export const testCat: PrepCategory = {
    id: '50000000-0000-4000-8000-000000000001',
    codigo: 'CIRUGIA_GENERAL',
    nombre: 'Cirugía General',
    habilitada: true,
    revision: '1'
};

export const testProcess: PrepProcessDetail = {
    id: '60000000-0000-4000-8000-000000000001',
    nombre: 'Examen Nacional de Internado Médico 2026',
    anio: 2026,
    estado: 'BORRADOR',
    totalPreguntas: 100,
    numeroAlternativas: 5,
    modo: 'A',
    zonaHoraria: 'America/Lima',
    recepcionInicio: '2026-10-01T08:00:00.000Z',
    recepcionFin: '2026-10-15T23:59:59.000Z',
    seleccionInicio: '2026-10-16T08:00:00.000Z',
    seleccionFin: '2026-10-25T23:59:59.000Z',
    configFrozenAt: null,
    seleccionStartedAt: null,
    revision: '1',
    createdAt: '2026-09-24T10:00:00.000Z',
    updatedAt: '2026-09-24T10:00:00.000Z',
    estadoCalculado: 'BORRADOR',
    etapaAbierta: false,
    override: null,
    bloqueoTransicion: null
};

export const testProcessCategory: PrepProcessCategory = {
    id: '70000000-0000-4000-8000-000000000001',
    procesoId: testProcess.id,
    categoriaId: testCat.id,
    codigoSnapshot: testCat.codigo,
    nombreSnapshot: testCat.nombre,
    aportePorUniversidad: 10,
    cuotaExamen: 100,
    orden: 1,
    comun: true,
    habilitada: true,
    revision: '1'
};

export const testProcessUniversity: PrepProcessUniversity = {
    id: '80000000-0000-4000-8000-000000000001',
    procesoId: testProcess.id,
    universidadId: testUni.id,
    codigoSnapshot: testUni.codigo,
    nombreSnapshot: testUni.nombre,
    habilitada: true,
    revision: '1'
};

export const testResponsible: PrepResponsibleDesignation = {
    id: '90000000-0000-4000-8000-000000000001',
    procesoUniversidadId: testProcessUniversity.id,
    usuarioId: uniUser.id,
    designadoPor: uniUser.id,
    dniSnapshot: uniUser.dni,
    nombresSnapshot: `${uniUser.nombres} ${uniUser.apellidos}`,
    cargoSnapshot: 'Decano de Medicina',
    telefonoSnapshot: '999888777',
    correoSnapshot: 'decano@unmsm.edu.pe',
    designadoAt: '2026-09-24T14:00:00.000Z',
    finalizadoAt: null,
    esTitularActual: true
};

export const testProcessContent: PrepProcessContent = {
    id: 'a0000000-0000-4000-8000-000000000001',
    procesoId: testProcess.id,
    tipo: 'DECLARACION',
    contenidoId: testContent.id,
    versionId: testContent.ultimaVersion!.id,
    numero: 1,
    texto: testVersion.texto,
    textoDigest: testContent.ultimaVersion!.textoDigest,
    publicadaAt: testContent.ultimaVersion!.publicadaAt,
    vigenteDesde: '2026-09-24T12:00:00.000Z',
    vigenteHasta: null
};

export const testCompliance: PrepUniversityCompliance = {
    procesoId: testProcess.id,
    procesoNombre: testProcess.nombre,
    procesoEstado: 'RECEPCION_PREGUNTAS',
    universidadId: testUni.id,
    universidadCodigo: testUni.codigo,
    universidadNombre: testUni.nombre,
    declaracionFijada: {
        versionId: testContent.ultimaVersion!.id,
        numero: 1,
        publicadaAt: testContent.ultimaVersion!.publicadaAt,
        textoDigest: testContent.ultimaVersion!.textoDigest
    },
    responsableVigente: testResponsible,
    declaracionAceptada: false,
    aceptacionVigente: null,
    historialDesignaciones: [{
        designacion: testResponsible,
        aceptaciones: []
    }]
};

export const testUploadBatch: PrepUploadBatch = {
    loteId: 'b0000000-0000-4000-8000-000000000001',
    procesoId: testProcess.id,
    universidadId: testUni.id,
    usuarioId: uniUser.id,
    archivoNombreOriginal: 'preguntas_medicina.xlsx',
    archivoSizeBytes: 45000,
    archivoSha256Hex: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    conteoPreguntas: 10,
    numeroVersion: 1,
    loteAnteriorId: null,
    solicitudId: null,
    esReemplazo: false,
    esVigente: true,
    estado: 'ACEPTADO',
    createdAt: '2026-09-25T10:00:00.000Z'
};

export const testCorrectionRequest: PrepCorrectionRequest = {
    id: 'c0000000-0000-4000-8000-000000000001',
    procesoId: testProcess.id,
    universidadId: testUni.id,
    loteAnteriorId: 'b0000000-0000-4000-8000-000000000001',
    solicitanteId: uniUser.id,
    motivo: 'Corrección de error tipográfico en 2 preguntas de pediatría',
    estado: 'PENDIENTE',
    solicitadaAt: '2026-09-25T11:00:00.000Z',
    solicitanteNombre: 'Uni Representante',
    universidadNombre: testUni.nombre,
    rowVersion: '1'
};

export const testDashboardSummary: PrepDashboardSummary = {
    procesoId: testProcess.id,
    nombre: testProcess.nombre,
    anio: testProcess.anio,
    modo: 'A',
    estado: 'RECEPCION_PREGUNTAS',
    estadoCalculado: 'RECEPCION_PREGUNTAS',
    etapaAbierta: true,
    overrideActivo: false,
    totalUniversidades: 2,
    universidadesConResponsable: 2,
    universidadesConDeclaracion: 2,
    universidadesConCargaVigente: 1,
    universidadesPendientesCarga: 1,
    universidadesConCorreccionPendiente: 0,
    universidadesConCorreccionAprobada: 0,
    universidadesConCorreccionRechazada: 0,
    totalPreguntasEsperadas: 100,
    totalPreguntasRecibidas: 50,
    porcentajeGlobalRecepcion: 50,
    categoriasCompletas: 1,
    categoriasIncompletas: 1,
    ultimaActividadAt: '2026-10-02T10:00:00.000Z',
    asOf: '2026-10-02T10:30:00.000Z',
    revision: '1',
    categorias: []
};

export const testDashboardCategories: PrepDashboardCategory[] = [
    {
        categoriaId: testCat.id,
        procesoCategoriaId: 'pc-1',
        codigo: 'CIRUGIA_GENERAL',
        nombre: 'Cirugía General',
        orden: 1,
        aportePorUniversidad: 25,
        cuotaExamen: 50,
        universidadesParticipantes: 2,
        preguntasEsperadas: 50,
        preguntasRecibidas: 50,
        preguntasFaltantes: 0,
        porcentaje: 100,
        universidadesCompletas: 2,
        universidadesPendientes: 0
    },
    {
        categoriaId: '50000000-0000-4000-8000-000000000002',
        procesoCategoriaId: 'pc-2',
        codigo: 'PEDIATRIA',
        nombre: 'Pediatría',
        orden: 2,
        aportePorUniversidad: 25,
        cuotaExamen: 50,
        universidadesParticipantes: 2,
        preguntasEsperadas: 50,
        preguntasRecibidas: 0,
        preguntasFaltantes: 50,
        porcentaje: 0,
        universidadesCompletas: 0,
        universidadesPendientes: 2
    }
];

export const testDashboardUniversities: PrepDashboardUniversity[] = [
    {
        universidadId: testUni.id,
        codigo: testUni.codigo,
        nombre: testUni.nombre,
        responsable: {
            nombres: 'Uni',
            apellidos: 'Representante',
            dni: '00001003',
            cargo: 'Decano',
            designadaAt: '2026-10-01T10:00:00.000Z'
        },
        declaracionAceptada: true,
        declaracionAceptadaAt: '2026-10-01T12:00:00.000Z',
        etapaHabilitada: true,
        estadoCarga: 'CARGA_COMPLETA',
        loteVigenteId: testUploadBatch.loteId,
        numeroVersion: 1,
        recibidoAt: '2026-10-02T10:00:00.000Z',
        preguntasEsperadas: 50,
        preguntasRecibidas: 50,
        porcentaje: 100,
        estadoCorreccion: null,
        ultimaActividadAt: '2026-10-02T10:00:00.000Z'
    }
];

export const testDashboardMatrix: PrepDashboardMatrix = {
    universidades: [{ universidadId: testUni.id, codigo: testUni.codigo, nombre: testUni.nombre }],
    categorias: [
        {
            categoriaId: testCat.id,
            procesoCategoriaId: 'pc-1',
            codigo: 'CIRUGIA_GENERAL',
            nombre: 'Cirugía General',
            orden: 1,
            aportePorUniversidad: 25
        }
    ],
    celdas: [
        {
            universidadId: testUni.id,
            categoriaId: testCat.id,
            procesoCategoriaId: 'pc-1',
            esperado: 25,
            recibido: 25,
            faltante: 0,
            completo: true
        }
    ]
};

export const testDashboardActivity: PrepDashboardActivity[] = [
    {
        id: 'act-1',
        tipo: 'CARGA_OFICIAL',
        timestamp: '2026-10-02T10:00:00.000Z',
        universidadCodigo: testUni.codigo,
        universidadNombre: testUni.nombre,
        descripcion: 'Carga oficial v1 de 50 preguntas registrada'
    }
];

export const testMyProgress: PrepUniversityMyProgress = {
    procesoId: testProcess.id,
    universidadId: testUni.id,
    codigo: testUni.codigo,
    nombre: testUni.nombre,
    responsable: {
        nombres: 'Uni',
        apellidos: 'Representante',
        dni: '00001003',
        cargo: 'Decano',
        esTitularActual: true
    },
    declaracionAceptada: true,
    declaracionAceptadaAt: '2026-10-01T12:00:00.000Z',
    loteVigenteId: testUploadBatch.loteId,
    numeroVersion: 1,
    recibidoAt: '2026-10-02T10:00:00.000Z',
    preguntasEsperadas: 50,
    preguntasRecibidas: 50,
    porcentaje: 100,
    estadoCorreccion: null,
    categorias: [
        {
            categoriaId: testCat.id,
            procesoCategoriaId: 'pc-1',
            codigo: 'CIRUGIA_GENERAL',
            nombre: 'Cirugía General',
            orden: 1,
            esperado: 25,
            recibido: 25,
            faltante: 0,
            completo: true
        }
    ]
};

export const adminProfile: PrepProfile = { id: profile.id, dni: profile.dni, nombres: profile.nombres, apellidos: profile.apellidos, rol: 'ADMIN' };
export const expertProfile: PrepProfile = { id: user.id, dni: user.dni, nombres: user.nombres, apellidos: user.apellidos, rol: 'EXPERTO' };

export const testExpertCategory: ProcessExpertCategoryDto = {
    procesoCategoriaId: testProcessCategory.id,
    categoriaId: testCat.id,
    codigo: 'CIRUGIA_GENERAL',
    nombre: 'Cirugía General',
    orden: 1,
    habilitado: true
};

export const testExpert: ProcessExpertDto = {
    id: '80000000-0000-4000-8000-000000000001',
    procesoId: testProcess.id,
    usuarioId: user.id,
    dni: user.dni,
    nombres: user.nombres,
    apellidos: user.apellidos,
    habilitado: true,
    categorias: [testExpertCategory],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    revision: '1'
};

export const testAvailableExpert: AvailableExpertDto = {
    id: user.id,
    dni: user.dni,
    nombres: user.nombres,
    apellidos: user.apellidos,
    correoInstitucional: null,
    telefono: null,
    habilitado: true,
    alreadyAssigned: false
};

export const testSelectionCategory: SelectionCategoryConfigDto = {
    procesoCategoriaId: '60000000-0000-4000-8000-000000000001',
    categoriaId: testCat.id,
    codigo: 'CIRUGIA_GENERAL',
    nombre: 'Cirugía General',
    orden: 1,
    cuotaExamen: 40,
    preguntasBancoVigente: 50,
    cuotaCubierta: true,
    expertosAsignados: 1,
    expertosCubiertos: true
};

export const testSelectionConfig: ProcessSelectionConfigDto = {
    procesoId: testProcess.id,
    procesoNombre: testProcess.nombre,
    estado: 'RECEPCION_PREGUNTAS',
    modo: 'A',
    totalPreguntas: 100,
    cuotaTotalAsignada: 100,
    cuotaCompleta: true,
    readyForSelection: true,
    blockingReasons: [],
    categorias: [testSelectionCategory]
};

export const testMyAssignments: ExpertMyAssignmentsDto = {
    procesoId: testProcess.id,
    procesoNombre: testProcess.nombre,
    estado: 'SELECCION_EXPERTOS',
    modo: 'A',
    habilitado: true,
    categorias: [
        {
            procesoCategoriaId: '60000000-0000-4000-8000-000000000001',
            categoriaId: testCat.id,
            codigo: 'CIRUGIA_GENERAL',
            nombre: 'Cirugía General',
            orden: 1,
            cuotaExamen: 40,
            preguntasDisponibles: 50,

        }
    ]
};

export const testSelectionDto: ProcessQuestionSelectionDto = {
    id: '60000000-0000-4000-8000-000000000001',
    procesoId: testProcess.id,
    preguntaId: '70000000-0000-4000-8000-000000000001',
    preguntaVersionId: '80000000-0000-4000-8000-000000000001',
    procesoCategoriaId: '60000000-0000-4000-8000-000000000001',
    procesoExpertoId: testExpert.id,
    estado: 'RESERVADA',
    reservadaAt: '2026-09-28T12:00:00.000Z',
    rowVersion: 1
};

export const testSelectionProgress: SelectionProgressDto = {
    procesoId: testProcess.id,
    totalRequerido: 100,
    totalConfirmadas: 40,
    totalReservadas: 10,
    totalBanco: 50,
    procesoNombre: testProcess.nombre,
    procesoEstado: 'SELECCION_EXPERTOS',
    listoParaRevision: false,
    categorias: [
        {
            procesoCategoriaId: '60000000-0000-4000-8000-000000000001',
            categoriaId: testCat.id,
            codigo: 'CIRUGIA_GENERAL',
            nombre: 'Cirugía General',
            orden: 1,
            cuotaExamen: 40,
            bancoTotal: 50,
            confirmadas: 40,
            reservadas: 5,
            disponibles: 5,
            restanteCuota: 0,
            completada: true,
            porcentajeAvance: 100
        }
    ]
};

export const testMySelection: MySelectionDto = {
    procesoId: testProcess.id,
    procesoExpertoId: testExpert.id,
    totalReservadas: 1,
    totalConfirmadas: 0,
    reservadas: [
        {
            seleccionId: testSelectionDto.id as string,
            preguntaId: testSelectionDto.preguntaId,
            preguntaVersionId: testSelectionDto.preguntaVersionId,
            procesoCategoriaId: testSelectionDto.procesoCategoriaId,
            codigoOriginal: 'CIR-001',
            categoriaId: testCat.id,
            categoriaCodigo: 'CIRUGIA_GENERAL',
            categoriaNombre: 'Cirugía General',
            estado: 'RESERVADA',
            reservadaAt: '2026-09-28T12:00:00.000Z',
            confirmadaAt: null
        }
    ],
    confirmadas: [],
    totalActivas: 1
};

export const testReviewCategorySummary: PrepReviewCategorySummary = {
    procesoCategoriaId: testProcessCategory.id,
    categoriaCodigo: 'CIRUGIA_GENERAL',
    categoriaNombre: 'Cirugía General',
    orden: 1,
    cuotaExamen: 40,
    preguntasEfectivas: 40,
    preguntasSustituidas: 0,
    observacionesResueltas: 1,
    completo: true,
    observacionesAbiertas: 0
};

export const testReviewSummary: PrepReviewSummary = {
    procesoId: testProcess.id,
    etapaActual: 'REVISION_EXAMEN',
    totalEsperado: 100,
    totalEfectivo: 100,
    totalObservaciones: 1,
    observacionesAbiertas: 0,
    observacionesResueltas: 1,
    observacionesDescartadas: 0,
    totalSustituciones: 0,
    listoParaCierre: true,
    categorias: [testReviewCategorySummary]
};

export const testReviewQuestionItem: PrepReviewQuestionItem = {
    id: 'q-rev-1',
    codigoOriginal: 'MED-001',
    procesoCategoriaId: testProcessCategory.id,
    categoriaCodigo: 'CIRUGIA_GENERAL',
    categoriaNombre: 'Cirugía General',
    categoriaOrden: 1,
    universidadCodigo: 'UNMSM',
    universidadNombre: 'Universidad Nacional Mayor de San Marcos',
    numeroVersion: 1,
    esReemplazo: false,
    motivoSustitucion: undefined,
    sustituidoEn: undefined,
    totalObservaciones: 1,
    observacionesAbiertas: 0,
    tieneObservacionesAbiertas: false
};

export const testReviewObservation: PrepReviewObservation = {
    id: 'obs-1',
    procesoId: testProcess.id,
    preguntaId: 'q-rev-1',
    creadoPor: { id: expertProfile.id, dni: expertProfile.dni, nombres: expertProfile.nombres, apellidos: expertProfile.apellidos, rol: 'EXPERTO' },
    motivo: 'Observación de prueba sobre redacción',
    estado: 'ABIERTA',
    resolucionMotivo: null,
    resueltoPor: null,
    resueltoAt: null,
    createdAt: '2026-09-30T10:00:00.000Z'
};

export const testResolvedReviewObservation: PrepReviewObservation = {
    id: 'obs-2',
    procesoId: testProcess.id,
    preguntaId: 'q-rev-1',
    creadoPor: { id: expertProfile.id, dni: expertProfile.dni, nombres: expertProfile.nombres, apellidos: expertProfile.apellidos, rol: 'EXPERTO' },
    motivo: 'Observación subsanada',
    estado: 'SUBSANADA',
    resolucionMotivo: 'Se corrigió la ortografía',
    resueltoPor: { id: 'admin-1', dni: '00000000', nombres: 'Admin', apellidos: 'Principal', rol: 'ADMIN' },
    resueltoAt: '2026-09-30T12:00:00.000Z',
    createdAt: '2026-09-30T09:00:00.000Z'
};

export const testReviewQuestionDetail: PrepReviewQuestionDetail = {
    id: 'q-rev-1',
    preguntaVersionId: 'qv-rev-1',
    procesoCategoriaId: testProcessCategory.id,
    categoriaCodigo: 'CIRUGIA_GENERAL',
    categoriaNombre: 'Cirugía General',
    codigoOriginal: 'MED-001',
    universidadNombre: 'Universidad Nacional Mayor de San Marcos',
    universidadCodigo: 'UNMSM',
    numeroVersion: 1,
    esReemplazo: false,
    enunciado: 'Enunciado detallado desencriptado para la revisión de examen.',
    alternativas: [
        { posicion: 1, texto: 'Opción 1' },
        { posicion: 2, texto: 'Opción 2' }
    ],
    observaciones: [testReviewObservation, testResolvedReviewObservation]
};

export const testReplacementCandidate: PrepReplacementCandidate = {
    preguntaId: 'q-rep-2',
    codigoOriginal: 'MED-002',
    universidadCodigo: 'UNMSM',
    universidadNombre: 'Universidad Nacional Mayor de San Marcos',
    numeroVersion: 1,
    createdAt: '2026-09-29T10:00:00.000Z'
};

export const testReviewReadiness: PrepReviewReadiness = {
    listoParaCierre: true,
    totalEsperado: 100,
    totalEfectivo: 100,
    observacionesAbiertas: 0,
    sustitucionesRealizadas: 0,
    cuotasCompletas: true,
    categorias: [{
        procesoCategoriaId: testReviewCategorySummary.procesoCategoriaId,
        categoriaCodigo: testReviewCategorySummary.categoriaCodigo,
        categoriaNombre: testReviewCategorySummary.categoriaNombre,
        cuota: 40, efectivas: 40, completo: true, observacionesAbiertas: 0
    }],
    bloqueos: []
};

export const testGenerationCategorySummary: PrepGenerationCategorySummary = {
    procesoCategoriaId: testProcessCategory.id,
    categoriaCodigo: 'CIRUGIA_GENERAL',
    categoriaNombre: 'Cirugía General',
    orden: 1,
    cuotaExamen: 40,
    preguntasGeneradas: 40,
    rangoNumeros: {
        inicio: 1,
        fin: 40
    }
};

export const testExamGenerationSummary: PrepExamGenerationSummary = {
    procesoId: testProcess.id,
    examenId: 'exam-gen-1',
    generadoPor: {
        id: profile.id,
        nombres: 'Ficticio',
        apellidos: 'Prueba',
        rol: 'SUPERADMIN'
    },
    totalPreguntas: 100,
    composicionDigest: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    generadoAt: '2026-10-01T14:00:00.000Z',
    categorias: [testGenerationCategorySummary]
};

export const testTraceabilityItem: PrepTraceabilityItem = {
    preguntaVersionNumero: 1,
    loteSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    numeroFinal: 1,
    preguntaVersionId: 'qv-trace-1',
    codigoPreguntaSnapshot: 'CIR-L1-P01',
    categoria: {
        id: testCat.id,
        codigo: 'CIRUGIA_GENERAL',
        nombre: 'Cirugía General',
        orden: 1
    },
    universidad: {
        id: testUni.id,
        codigo: 'UNMSM',
        nombre: 'Universidad Nacional Mayor de San Marcos'
    },
    lote: {
        id: 'lote-1',
        numeroVersion: 1,
        archivoNombre: 'preguntas_unmsm_v1.xlsx',
        cargadoPor: {
            id: uniUser.id,
            nombres: 'Uni',
            apellidos: 'Representante',
            numeroDocumento: '00001003'
        },
        cargadoAt: '2026-09-25T10:00:00.000Z'
    },
    esReemplazo: false,
    seleccion: {
        experto: {
            id: user.id,
            nombres: 'Ficticio',
            apellidos: 'Prueba'
        },
        confirmadaAt: '2026-09-28T10:00:00.000Z'
    },
    sustitucion: null,
    totalObservaciones: 0
};

export const testQuestionLineage: PrepQuestionLineage = {
    historialSelecciones: [],
    ...testTraceabilityItem,
    loteSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    observaciones: [],
    eventosAuditoria: [
        {
            id: 'ev-1',
            accion: 'processes.traceability.list',
            ocurridoAt: '2026-10-01T15:00:00.000Z',
            resultado: 'SUCCESS',
            rol: 'ADMIN',
            actor: {
                nombres: 'Admin',
                apellidos: 'Principal'
            }
        }
    ]
};
