export interface ProcessQuestionSelectionDto {
  seleccionId: string;
  procesoId: string;
  preguntaId: string;
  preguntaVersionId: string;
  categoriaId: string;
  procesoCategoriaId: string;
  estado: 'AVAILABLE' | 'RESERVADA' | 'CONFIRMADA';
  reservadaAt: string;
  confirmadaAt?: string | null;
  liberadaAt?: string | null;
}

export interface SelectionCategoryProgressDto {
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
  categorias: SelectionCategoryProgressDto[];
}

export interface MySelectionItemDto {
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
  confirmadaAt: string | null;
}

export interface MySelectionDto {
  procesoId: string;
  procesoExpertoId: string;
  totalReservadas: number;
  totalConfirmadas: number;
  reservadas: MySelectionItemDto[];
  confirmadas: MySelectionItemDto[];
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
  aportePorUniversidad: number;
  comun: boolean;
  habilitada: boolean;
  preguntasBancoVigente: number;
  expertosAsignados: number;
  expertos: Array<{
    procesoExpertoId: string;
    usuarioId: string;
    nombres: string;
    apellidos: string;
    habilitado: boolean;
  }>;
  cuotaCubierta: boolean;
  expertosCubiertos: boolean;
}

export interface ProcessReadinessCheckDto {
  code: string;
  label: string;
  completed: boolean;
  required: boolean;
  message: string;
  actionTarget: string | null;
  detail?: string;
}

export interface ProcessReadinessDto {
  ready: boolean;
  completed: number;
  total: number;
  checks: ProcessReadinessCheckDto[];
  frozenFieldsOnActivation: string[];
}

export interface SelectionReadinessDto {
  ready: boolean;
  completed: number;
  total: number;
  checks: ProcessReadinessCheckDto[];
}

export interface ProcessSelectionConfigDto {
  procesoId: string;
  estado: string;
  totalPreguntas: number;
  readyForSelection: boolean;
  blockingReasons: string[];
  checks?: ProcessReadinessCheckDto[];
  categorias: SelectionCategoryConfigDto[];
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
  procesoExpertoId: string;
  procesoId: string;
  procesoNombre: string;
  procesoEstado: string;
  etapaAbierta: boolean;
  habilitado: boolean;
  faseActual?: 'ESPECIFICA' | 'GENERAL';
  avanzadoGeneralesAt?: string | null;
  posicionLlegada?: number | null;
  puedeAvanzarGenerales?: boolean;
  categorias: ExpertMyAssignmentCategoryDto[];
}

export interface ProcessDto {
  id: string;
  nombre: string;
  anio: number;
  estado: string;
  totalPreguntas: number | null;
  numeroAlternativas: number | null;
  modo: string | null;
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

export interface ActiveOverrideDto {
  id: string;
  etapa: 'RECEPCION' | 'SELECCION';
  accion: 'ABRIR' | 'CERRAR';
  motivo: string;
  actorId: string;
  desde: string;
}

export interface ProcessDetailDto extends ProcessDto {
  estadoCalculado: string;
  etapaAbierta: boolean;
  override: ActiveOverrideDto | null;
  bloqueoTransicion: string | null;
}

export interface ProcessCategoryConfigDto {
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
}

export interface ProcessUniversityConfigDto {
  id: string;
  procesoId: string;
  universidadId: string;
  codigoSnapshot: string;
  nombreSnapshot: string;
  habilitada: boolean;
  revision: string;
}

export interface ProcessContentDto {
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

export interface ResponsibleDesignationDto {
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

export interface DeclarationAcceptanceDto {
  id: string;
  designacionId: string;
  procesoId: string;
  usuarioId: string;
  contenidoVersionId: string;
  textoDigest: string;
  aceptadaAt: string;
  requestId: string;
}

export interface UniversityComplianceDto {
  procesoId: string;
  universidadId: string;
  universidadCodigo: string;
  universidadNombre: string;
  declaracionFijada: {
    versionId: string;
    numero: number;
    publicadaAt: string;
    textoDigest: string;
  } | null;
  responsableVigente: ResponsibleDesignationDto | null;
  declaracionAceptada: boolean;
  aceptacionVigente: DeclarationAcceptanceDto | null;
  historialDesignaciones: Array<{
    designacion: ResponsibleDesignationDto;
    aceptaciones: DeclarationAcceptanceDto[];
  }>;
}

export interface UploadBatchDto {
  id: string;
  procesoId: string;
  universidadId: string;
  universidadCodigo: string;
  universidadNombre: string;
  procesoCategoriaId?: string;
  categoriaId?: string;
  categoriaCodigo?: string;
  categoriaNombre?: string;
  numeroVersion: number | null;
  estado: string;
  recibidoAt: string;
  aceptadoAt: string | null;
  conteoPreguntas: number;
  archivoNombreOriginal: string;
  archivoSizeBytes: number;
  archivoSha256Hex: string;
  loteAnteriorId: string | null;
  solicitudId: string | null;
  esVigente: boolean;
  createdAt: string;
}

export interface UploadBatchDetailDto extends UploadBatchDto {
  resumenErrores?: any;
}

export interface CorrectionRequestDto {
  id: string;
  procesoId: string;
  universidadId: string;
  universidadCodigo?: string;
  universidadNombre?: string;
  procesoCategoriaId?: string;
  categoriaId?: string;
  categoriaCodigo?: string;
  categoriaNombre?: string;
  loteAnteriorId: string;
  solicitanteId: string;
  solicitanteDni?: string;
  solicitanteNombre?: string;
  motivo: string;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CONSUMIDA';
  resueltoPor: string | null;
  resueltoPorNombre?: string | null;
  resueltoAt: string | null;
  respuestaMotivo: string | null;
  nuevoLoteId: string | null;
  consumidaAt: string | null;
  createdAt: string;
  updatedAt: string;
  revision: string;
}
