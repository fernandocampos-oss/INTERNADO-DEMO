import { PrepAuditEventItem } from '../models/preparacion.models';

// Presentation only: keys remain the canonical values sent to the API.
export const AUDIT_ACTION_LABELS: Readonly<Record<string, string>> = {
    'auth.login': 'Inicio de sesión', 'auth.logout': 'Cierre de sesión', 'auth.password-change': 'Cambio de contraseña',
    'users.list': 'Listado de usuarios', 'users.read': 'Consulta de usuarios', 'users.create': 'Creación de usuario',
    'users.update': 'Actualización de usuario', 'users.enabled': 'Habilitación de usuario', 'users.disabled': 'Deshabilitación de usuario',
    'users.password-reset': 'Restablecimiento de contraseña', 'users.promote-superadmin': 'Asignación de superadmin', 'me.profile': 'Consulta del perfil propio',
    'universities.list': 'Listado de universidades', 'universities.read': 'Consulta de universidad',
    'universities.create': 'Creación de universidad', 'universities.update': 'Actualización de universidad',
    'universities.enabled': 'Habilitación de universidad', 'universities.disabled': 'Deshabilitación de universidad',
    'universities.users.list': 'Listado de usuarios de universidad',
    'contents.list': 'Listado de contenidos', 'contents.read': 'Consulta de contenido', 'contents.create': 'Creación de contenido',
    'contents.update': 'Actualización de contenido', 'contents.enabled': 'Habilitación de contenido', 'contents.disabled': 'Deshabilitación de contenido',
    'contents.versions.list': 'Listado de versiones de contenido', 'contents.version.read': 'Consulta de versión de contenido',
    'contents.version.publish': 'Publicación de versión de contenido',
    'categories.list': 'Listado de especialidades', 'categories.read': 'Consulta de especialidad', 'categories.create': 'Creación de especialidad',
    'categories.update': 'Actualización de especialidad', 'categories.enabled': 'Habilitación de especialidad', 'categories.disabled': 'Deshabilitación de especialidad',
    'processes.list': 'Listado de procesos', 'processes.read': 'Consulta de proceso', 'processes.create': 'Creación de proceso', 'processes.archive': 'Eliminación lógica de proceso',
    'processes.metadata.update': 'Actualización de datos del proceso', 'processes.configuration.update': 'Actualización de configuración del proceso',
    'processes.schedule.update': 'Actualización del cronograma', 'processes.categories.read': 'Consulta de especialidades del proceso',
    'processes.categories.update': 'Actualización de especialidades del proceso', 'processes.universities.read': 'Consulta de universidades del proceso',
    'processes.universities.update': 'Actualización de universidades del proceso', 'processes.transition': 'Cambio de etapa del proceso',
    'processes.stage_override.create': 'Creación de excepción de etapa', 'processes.stage_override.delete': 'Eliminación de excepción de etapa',
    'processes.stage_override.revoke': 'Revocación de excepción de etapa', 'processes.contents.read': 'Consulta de contenidos del proceso',
    'processes.contents.bind': 'Vinculación de contenido al proceso', 'processes.responsible.read': 'Consulta de responsable',
    'processes.responsible.designate': 'Designación de responsable', 'processes.declaration.accept': 'Aceptación de declaración',
    'processes.compliance.read': 'Consulta de cumplimiento', 'processes.template.download': 'Descarga de plantilla de preguntas',
    'processes.uploads.create': 'Carga de lote de preguntas', 'processes.uploads.declare_empty': 'Declaración de categoría sin preguntas', 'processes.uploads.list': 'Listado de lotes cargados', 'processes.uploads.read': 'Consulta de lote cargado',
    'processes.corrections.request': 'Solicitud de corrección', 'processes.corrections.list': 'Listado de solicitudes de corrección',
    'processes.corrections.read': 'Consulta de solicitud de corrección', 'processes.corrections.resolve': 'Resolución de solicitud de corrección',
    'processes.questions.list': 'Listado de preguntas', 'processes.questions.read': 'Consulta de pregunta',
    'processes.experts.list': 'Listado de miembros del Comité asignados', 'processes.available_experts.list': 'Listado de miembros del Comité disponibles',
    'processes.experts.assign': 'Asignación de miembro del Comité', 'processes.experts.replace': 'Cambio de miembro del Comité', 'processes.experts.enabled': 'Habilitación de miembro del Comité asignado',
    'processes.experts.disabled': 'Deshabilitación de miembro del Comité asignado', 'processes.experts.remove': 'Retiro de miembro del Comité asignado',
    'processes.experts.categories': 'Asignación de especialidades a miembro del Comité', 'processes.experts.advance_general': 'Avance a fase de preguntas generales', 'processes.selection_config.read': 'Consulta de configuración de selección',
    'processes.readiness.read': 'Consulta de condiciones del proceso', 'processes.selection_readiness.read': 'Consulta de condiciones de selección',
    'processes.my_assignments.read': 'Consulta de asignaciones propias', 'processes.questions.reserve': 'Reserva de pregunta',
    'processes.questions.release': 'Liberación de pregunta', 'processes.questions.confirm': 'Confirmación de pregunta',
    'processes.selection_progress.read': 'Consulta del avance de selección', 'processes.my_selection.read': 'Consulta de selección propia',
    'processes.review.reveal_question': 'Consulta protegida de pregunta en revisión', 'processes.review.create_observation': 'Creación de observación',
    'processes.review.resolve_observation': 'Resolución de observación', 'processes.review.substitute_question': 'Sustitución de pregunta',
    'processes.close': 'Cierre del proceso', 'processes.generate': 'Generación del examen', 'processes.generation_summary.read': 'Consulta del examen generado',
    'processes.traceability.list': 'Consulta del mapa de trazabilidad', 'processes.traceability.read': 'Consulta del linaje de pregunta',
    'processes.traceability.export': 'Exportación de trazabilidad', 'processes.exam.document.download': 'Descarga de cuadernillo',
    'processes.traceability.answer_key_template.download': 'Descarga de plantilla para clave externa',
    'audit.list': 'Consulta de auditoría', 'audit.export': 'Exportación de auditoría',
};

export const AUDIT_OBJECT_LABELS: Readonly<Record<string, string>> = {
    usuario_aplicacion: 'Usuario', universidad: 'Universidad', contenido_version: 'Versión de contenido',
    contenido_funcional: 'Contenido', categoria_pregunta: 'Especialidad', proceso_categoria: 'Especialidad del proceso',
    proceso_universidad: 'Universidad del proceso', override_etapa: 'Excepción de etapa', transicion_proceso: 'Cambio de etapa',
    proceso_contenido: 'Contenido del proceso', designacion_responsable: 'Designación de responsable',
    aceptacion_declaracion: 'Aceptación de declaración', lote_importacion: 'Lote de preguntas', solicitud_correccion: 'Solicitud de corrección',
    seleccion_pregunta: 'Selección de pregunta', proceso_examen: 'Proceso de examen', proceso_experto: 'Miembro del Comité del proceso',
    pregunta: 'Pregunta', observacion_pregunta: 'Observación de pregunta', sustitucion_pregunta: 'Sustitución de pregunta',
    auditoria: 'Auditoría', examen_generado: 'Examen generado', examen_pregunta: 'Pregunta del examen',
};

export const AUDIT_RESULT_LABELS: Readonly<Record<PrepAuditEventItem['resultado'], string>> = {
    SUCCESS: 'Exitoso', DENIED: 'Denegado', FAILED: 'Fallido',
};
export function auditActionLabel(code: string): string {
    return Object.prototype.hasOwnProperty.call(AUDIT_ACTION_LABELS, code) ? AUDIT_ACTION_LABELS[code] : 'Acción del sistema';
}
export function auditObjectLabel(code: string): string {
    return Object.prototype.hasOwnProperty.call(AUDIT_OBJECT_LABELS, code) ? AUDIT_OBJECT_LABELS[code] : 'Objeto del sistema';
}
