import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateCorrectionRequestTables1790035208000 implements MigrationInterface {
  name = 'CreateCorrectionRequestTables1790035208000';

  async up(runner: QueryRunner): Promise<void> {
    // 1. Tabla solicitud_correccion
    await runner.query(`
      CREATE TABLE preparacion.solicitud_correccion (
        id uuid CONSTRAINT pk_solicitud_correccion PRIMARY KEY,
        proceso_universidad_id uuid NOT NULL,
        proceso_id uuid NOT NULL,
        universidad_id uuid NOT NULL,
        lote_anterior_id uuid NOT NULL,
        solicitante_id uuid NOT NULL,
        motivo text NOT NULL,
        estado text NOT NULL,
        resuelto_por uuid,
        resuelto_at timestamptz,
        respuesta_motivo text,
        nuevo_lote_id uuid,
        consumida_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT fk_solicitud_proceso_uni FOREIGN KEY (proceso_universidad_id)
          REFERENCES preparacion.proceso_universidad(id) ON DELETE RESTRICT,
        CONSTRAINT fk_solicitud_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_solicitud_universidad FOREIGN KEY (universidad_id)
          REFERENCES preparacion.universidad(id) ON DELETE RESTRICT,
        CONSTRAINT fk_solicitud_lote_anterior FOREIGN KEY (lote_anterior_id)
          REFERENCES preparacion.lote_importacion(id) ON DELETE RESTRICT,
        CONSTRAINT fk_solicitud_solicitante FOREIGN KEY (solicitante_id)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT fk_solicitud_resuelto_por FOREIGN KEY (resuelto_por)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT fk_solicitud_nuevo_lote FOREIGN KEY (nuevo_lote_id)
          REFERENCES preparacion.lote_importacion(id) ON DELETE RESTRICT,
        CONSTRAINT ck_solicitud_estado CHECK (estado IN ('PENDIENTE', 'APROBADA', 'RECHAZADA', 'CONSUMIDA')),
        CONSTRAINT ck_solicitud_motivo_no_empty CHECK (length(trim(motivo)) > 0)
      )
    `);

    // At most one active (PENDIENTE or APROBADA) correction request per university participation
    await runner.query(`
      CREATE UNIQUE INDEX uq_solicitud_correccion_activa
        ON preparacion.solicitud_correccion (proceso_universidad_id)
        WHERE estado IN ('PENDIENTE', 'APROBADA')
    `);

    await runner.query('CREATE INDEX ix_solicitud_correccion_proceso ON preparacion.solicitud_correccion (proceso_id)');
    await runner.query('CREATE INDEX ix_solicitud_correccion_uni ON preparacion.solicitud_correccion (universidad_id)');
    await runner.query('CREATE INDEX ix_solicitud_correccion_estado ON preparacion.solicitud_correccion (estado)');
    await runner.query('CREATE INDEX ix_solicitud_correccion_solicitante ON preparacion.solicitud_correccion (solicitante_id)');

    // Inmutabilidad / protección contra borrado en solicitud_correccion
    await runner.query(`
      CREATE FUNCTION preparacion.reject_solicitud_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Correction requests cannot be deleted' USING ERRCODE = '42501'; END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER solicitud_no_delete
      BEFORE DELETE ON preparacion.solicitud_correccion
      FOR EACH ROW EXECUTE FUNCTION preparacion.reject_solicitud_deletion();
    `);

    await runner.query(`
      CREATE TRIGGER solicitud_no_truncate
      BEFORE TRUNCATE ON preparacion.solicitud_correccion
      FOR EACH STATEMENT EXECUTE FUNCTION preparacion.reject_solicitud_deletion();
    `);

    await runner.query('REVOKE DELETE, TRUNCATE ON preparacion.solicitud_correccion FROM PUBLIC');

    // 2. Columna solicitud_id en lote_importacion
    await runner.query(`
      ALTER TABLE preparacion.lote_importacion
      ADD COLUMN solicitud_id uuid,
      ADD CONSTRAINT fk_lote_solicitud FOREIGN KEY (solicitud_id)
        REFERENCES preparacion.solicitud_correccion(id) ON DELETE RESTRICT
    `);
    await runner.query('CREATE INDEX ix_lote_solicitud ON preparacion.lote_importacion (solicitud_id)');
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    // 2. Columna solicitud_id en lote_importacion
    await runner.query('ALTER TABLE preparacion.lote_importacion DROP CONSTRAINT IF EXISTS fk_lote_solicitud');
    await runner.query('ALTER TABLE preparacion.lote_importacion DROP COLUMN IF EXISTS solicitud_id');

    // 1. Tabla solicitud_correccion
    await runner.query('DROP TRIGGER IF EXISTS solicitud_no_delete ON preparacion.solicitud_correccion');
    await runner.query('DROP TRIGGER IF EXISTS solicitud_no_truncate ON preparacion.solicitud_correccion');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.reject_solicitud_deletion() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.solicitud_correccion RESTRICT');
  }
}
