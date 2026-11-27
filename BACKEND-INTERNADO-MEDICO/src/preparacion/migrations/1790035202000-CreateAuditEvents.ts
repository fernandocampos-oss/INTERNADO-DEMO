import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateAuditEvents1790035202000 implements MigrationInterface {
  name = 'CreateAuditEvents1790035202000';
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TABLE preparacion.evento_auditoria (
      id uuid CONSTRAINT pk_evento_auditoria PRIMARY KEY,
      actor_id uuid, rol_snapshot text NOT NULL, accion text NOT NULL, proceso_id uuid,
      objeto_tipo text NOT NULL, objeto_id uuid, resultado text NOT NULL,
      ocurrido_at timestamptz NOT NULL, request_id uuid NOT NULL,
      detalle_seguro jsonb NOT NULL DEFAULT '{}'::jsonb,
      CONSTRAINT fk_auditoria_actor FOREIGN KEY(actor_id) REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
      CONSTRAINT ck_auditoria_rol CHECK(rol_snapshot IN ('ADMIN','UNIVERSIDAD','EXPERTO')),
      CONSTRAINT ck_auditoria_resultado CHECK(resultado IN ('SUCCESS','DENIED','FAILED')),
      CONSTRAINT ck_auditoria_detalle CHECK(jsonb_typeof(detalle_seguro) = 'object'),
      CONSTRAINT ck_auditoria_proceso_pendiente CHECK(proceso_id IS NULL)
    )`);
    await runner.query('CREATE INDEX ix_auditoria_actor_fecha ON preparacion.evento_auditoria(actor_id, ocurrido_at)');
    await runner.query('CREATE INDEX ix_auditoria_proceso_fecha ON preparacion.evento_auditoria(proceso_id, ocurrido_at)');
    await runner.query(`CREATE FUNCTION preparacion.reject_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Audit events are immutable' USING ERRCODE = '42501'; END;
    $$`);
    await runner.query('CREATE TRIGGER audit_no_update_delete BEFORE UPDATE OR DELETE ON preparacion.evento_auditoria FOR EACH ROW EXECUTE FUNCTION preparacion.reject_audit_mutation()');
    await runner.query('CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON preparacion.evento_auditoria FOR EACH STATEMENT EXECUTE FUNCTION preparacion.reject_audit_mutation()');
    await runner.query('REVOKE UPDATE, DELETE, TRUNCATE ON preparacion.evento_auditoria FROM PUBLIC');
  }
  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');
    await runner.query('DROP TABLE preparacion.evento_auditoria RESTRICT');
    await runner.query('DROP FUNCTION preparacion.reject_audit_mutation() RESTRICT');
  }
}
