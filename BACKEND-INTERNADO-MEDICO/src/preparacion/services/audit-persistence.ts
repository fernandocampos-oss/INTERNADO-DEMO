import { randomUUID } from 'crypto';
import type { EntityManager } from 'typeorm';
import { AuditEvent, shouldAudit } from './audit';

const actions = new Set([
  'auth.login', 'auth.logout', 'auth.password-change',
  'users.list', 'users.read', 'users.create', 'users.update', 'users.enabled', 'users.disabled', 'users.password-reset', 'users.promote-superadmin', 'me.profile',
  'universities.list', 'universities.read', 'universities.create', 'universities.update', 'universities.enabled', 'universities.disabled', 'universities.users.list',
  'contents.list', 'contents.read', 'contents.create', 'contents.update', 'contents.enabled', 'contents.disabled',
  'contents.versions.list', 'contents.version.read', 'contents.version.publish',
  'categories.list', 'categories.read', 'categories.create', 'categories.update', 'categories.enabled', 'categories.disabled',
  'processes.list', 'processes.read', 'processes.create', 'processes.archive', 'processes.metadata.update', 'processes.configuration.update',
  'processes.schedule.update', 'processes.categories.read', 'processes.categories.update', 'processes.universities.read',
  'processes.universities.update', 'processes.transition', 'processes.stage_override.create', 'processes.stage_override.delete',
  'processes.stage_override.revoke',
  'processes.contents.read', 'processes.contents.bind',
  'processes.responsible.read', 'processes.responsible.designate',
  'processes.declaration.accept',
  'processes.compliance.read',
  'processes.template.download',
  'processes.uploads.create',
  'processes.uploads.declare_empty',
  'processes.uploads.list',
  'processes.uploads.read',
  'processes.corrections.request',
  'processes.corrections.list',
  'processes.corrections.read',
  'processes.corrections.resolve',
  'processes.questions.list',
  'processes.questions.read',
  'processes.experts.list',
  'processes.available_experts.list',
  'processes.experts.assign',
  'processes.experts.replace',
  'processes.experts.enabled',
  'processes.experts.disabled',
  'processes.experts.remove',
  'processes.experts.categories',
  'processes.experts.advance_general',
  'processes.selection_config.read',
  'processes.readiness.read',
  'processes.selection_readiness.read',
  'processes.my_assignments.read',
  'processes.questions.reserve',
  'processes.questions.release',
  'processes.questions.confirm',
  'processes.selection_progress.read',
  'processes.my_selection.read',
  'processes.review.reveal_question',
  'processes.review.create_observation',
  'processes.review.resolve_observation',
  'processes.review.substitute_question',
  'processes.close',
  'processes.generate',
  'processes.generation_summary.read',
  'processes.traceability.list',
  'processes.traceability.read',
  'processes.traceability.export',
  'processes.traceability.answer_key_template.download',
  'processes.exam.document.download',
  'audit.list',
  'audit.export',
]);

export const canonicalAuditActions: string[] = Array.from(actions);

// No body, free-text reason, password, token or arbitrary detail is accepted by the writer.
export async function persistAudit(manager: EntityManager, event: AuditEvent): Promise<void> {
  if (!shouldAudit(event.actor.role)) return;
  if (!actions.has(event.action)) throw new Error('Unknown audit action: ' + event.action);
  const objetoTipo = event.resourceType ?? (
    event.action.startsWith('audit.') ? 'auditoria' :
    event.action.startsWith('universities.') ? 'universidad' :
    event.action.startsWith('contents.version.') ? 'contenido_version' :
    event.action.startsWith('contents.') ? 'contenido_funcional' :
    event.action.startsWith('categories.') ? 'categoria_pregunta' :
    event.action.startsWith('processes.categories.') ? 'proceso_categoria' :
    event.action.startsWith('processes.universities.') ? 'proceso_universidad' :
    event.action.startsWith('processes.stage_override.') ? 'override_etapa' :
    event.action.startsWith('processes.transition') ? 'transicion_proceso' :
    event.action.startsWith('processes.contents.') ? 'proceso_contenido' :
    event.action.startsWith('processes.responsible.') ? 'designacion_responsable' :
    event.action.startsWith('processes.declaration.') ? 'aceptacion_declaracion' :
    event.action.startsWith('processes.compliance.') ? 'proceso_universidad' :
    event.action.startsWith('processes.uploads.') ? 'lote_importacion' :
    event.action.startsWith('processes.corrections.') ? 'solicitud_correccion' :
    event.action.startsWith('processes.questions.reserve') ? 'seleccion_pregunta' :
    event.action.startsWith('processes.questions.release') ? 'seleccion_pregunta' :
    event.action.startsWith('processes.questions.confirm') ? 'seleccion_pregunta' :
    event.action.startsWith('processes.selection_progress.') ? 'proceso_examen' :
    event.action.startsWith('processes.my_selection.') ? 'proceso_experto' :
    event.action.startsWith('processes.questions.read') ? 'pregunta' :
    event.action.startsWith('processes.review.create_observation') ? 'observacion_pregunta' :
    event.action.startsWith('processes.review.resolve_observation') ? 'observacion_pregunta' :
    event.action.startsWith('processes.review.substitute_question') ? 'sustitucion_pregunta' :
    event.action.startsWith('processes.review.reveal_question') ? 'pregunta' :
    event.action.startsWith('processes.generation_summary.') ? 'examen_generado' :
    event.action.startsWith('processes.generate') ? 'examen_generado' :
    event.action.startsWith('processes.traceability.') ? 'examen_pregunta' :
    event.action.startsWith('processes.exam.') ? 'examen_generado' :
    event.action.startsWith('processes.experts.') ? 'proceso_experto' :
    event.action.startsWith('processes.') ? 'proceso_examen' :
    'usuario_aplicacion'
  );
  const procesoId = event.processId ?? (objetoTipo === 'proceso_examen' ? event.resourceId ?? null : null);
  await manager.query('INSERT INTO preparacion.evento_auditoria(id,actor_id,rol_snapshot,accion,objeto_tipo,objeto_id,resultado,ocurrido_at,request_id,proceso_id,detalle_seguro)' +
    " VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'{}'::jsonb)",
    [randomUUID(), event.actor.id, event.actor.role, event.action, objetoTipo, event.resourceId ?? null, event.outcome, event.occurredAt, event.requestId, procesoId]);
}
