import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateExamGenerationAndTraceabilityTables1790035215000 implements MigrationInterface {
  name = 'CreateExamGenerationAndTraceabilityTables1790035215000';

  async up(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'run');

    // 1. Crear tabla preparacion.examen_generado
    await runner.query(`
      CREATE TABLE preparacion.examen_generado (
        id uuid CONSTRAINT pk_examen_generado PRIMARY KEY,
        proceso_id uuid NOT NULL CONSTRAINT uq_examen_generado_proceso UNIQUE,
        generado_por uuid NOT NULL,
        total_preguntas integer NOT NULL,
        composicion_digest text NOT NULL,
        generado_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT fk_examen_generado_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_examen_generado_usuario FOREIGN KEY (generado_por)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT ck_examen_generado_total CHECK (total_preguntas > 0),
        CONSTRAINT ck_examen_generado_digest CHECK (length(trim(composicion_digest)) = 64),
        CONSTRAINT ck_examen_generado_version CHECK (row_version > 0)
      );

      CREATE INDEX ix_examen_generado_usuario ON preparacion.examen_generado (generado_por);
    `);

    // Disparadores de inmutabilidad estricta para examen_generado
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.reject_examen_generado_mutation()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Generated exam cannot be modified or deleted' USING ERRCODE = '42501';
      END;
      $$;

      CREATE TRIGGER trg_no_update_delete_examen_generado
        BEFORE UPDATE OR DELETE ON preparacion.examen_generado
        FOR EACH ROW EXECUTE FUNCTION preparacion.reject_examen_generado_mutation();
    `);

    // 2. Crear tabla preparacion.examen_pregunta (snapshot inmutable del cuadernillo)
    await runner.query(`
      CREATE TABLE preparacion.examen_pregunta (
        id uuid CONSTRAINT pk_examen_pregunta PRIMARY KEY,
        examen_id uuid NOT NULL,
        numero_final integer NOT NULL,
        pregunta_version_id uuid NOT NULL,
        universidad_id uuid NOT NULL,
        proceso_categoria_id uuid NOT NULL,
        codigo_universidad_snapshot text NOT NULL,
        codigo_pregunta_snapshot text NOT NULL,
        categoria_codigo_snapshot text NOT NULL,
        categoria_nombre_snapshot text NOT NULL,
        es_reemplazo boolean NOT NULL DEFAULT false,
        sustitucion_id uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_examen_pregunta_examen FOREIGN KEY (examen_id)
          REFERENCES preparacion.examen_generado(id) ON DELETE RESTRICT,
        CONSTRAINT fk_examen_pregunta_version FOREIGN KEY (pregunta_version_id)
          REFERENCES preparacion.pregunta_version(id) ON DELETE RESTRICT,
        CONSTRAINT fk_examen_pregunta_universidad FOREIGN KEY (universidad_id)
          REFERENCES preparacion.universidad(id) ON DELETE RESTRICT,
        CONSTRAINT fk_examen_pregunta_categoria FOREIGN KEY (proceso_categoria_id)
          REFERENCES preparacion.proceso_categoria(id) ON DELETE RESTRICT,
        CONSTRAINT fk_examen_pregunta_sustitucion FOREIGN KEY (sustitucion_id)
          REFERENCES preparacion.sustitucion_pregunta(id) ON DELETE RESTRICT,
        CONSTRAINT uq_examen_pregunta_numero UNIQUE (examen_id, numero_final),
        CONSTRAINT uq_examen_pregunta_version UNIQUE (examen_id, pregunta_version_id),
        CONSTRAINT ck_examen_pregunta_numero CHECK (numero_final > 0)
      );

      CREATE INDEX ix_examen_pregunta_examen_cat ON preparacion.examen_pregunta (examen_id, proceso_categoria_id);
      CREATE INDEX ix_examen_pregunta_universidad ON preparacion.examen_pregunta (universidad_id);
      CREATE INDEX ix_examen_pregunta_sustitucion ON preparacion.examen_pregunta (sustitucion_id);
    `);

    // Disparadores de inmutabilidad estricta para examen_pregunta
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.reject_examen_pregunta_mutation()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Exam questions are immutable and cannot be updated or deleted' USING ERRCODE = '42501';
      END;
      $$;

      CREATE TRIGGER trg_no_update_delete_examen_pregunta
        BEFORE UPDATE OR DELETE ON preparacion.examen_pregunta
        FOR EACH ROW EXECUTE FUNCTION preparacion.reject_examen_pregunta_mutation();
    `);

    // 3. Columna cargado_por en lote_importacion para trazabilidad exacta del actor de carga
    await runner.query(`
      ALTER TABLE preparacion.lote_importacion
      ADD COLUMN cargado_por uuid;

      ALTER TABLE preparacion.lote_importacion
      ADD CONSTRAINT fk_lote_cargado_por FOREIGN KEY (cargado_por)
        REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT;

      CREATE INDEX ix_lote_cargado_por ON preparacion.lote_importacion (cargado_por);

      -- Backfill histórico exclusivamente desde evidencia forense directa de auditoría
      UPDATE preparacion.lote_importacion li
      SET cargado_por = ea.actor_id
      FROM preparacion.evento_auditoria ea
      WHERE ea.accion = 'processes.uploads.create'
        AND ea.objeto_id = li.id
        AND ea.actor_id IS NOT NULL
        AND li.cargado_por IS NULL;
    `);

    // 4. Habilitar proceso_id en evento_auditoria (retirar check IS NULL y añadir FK)
    await runner.query(`
      ALTER TABLE preparacion.evento_auditoria
      DROP CONSTRAINT IF EXISTS ck_auditoria_proceso_pendiente;

      ALTER TABLE preparacion.evento_auditoria
      ADD CONSTRAINT fk_auditoria_proceso FOREIGN KEY (proceso_id)
        REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT;
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    // 4. Revertir cambio en evento_auditoria
    await runner.query(`
      ALTER TABLE preparacion.evento_auditoria
      DROP CONSTRAINT IF EXISTS fk_auditoria_proceso;

      -- Volver a imponer check de proceso_id IS NULL con NOT VALID para no fallar sobre filas históricas
      ALTER TABLE preparacion.evento_auditoria
      ADD CONSTRAINT ck_auditoria_proceso_pendiente CHECK (proceso_id IS NULL) NOT VALID;
    `);

    // 3. Revertir columna cargado_por en lote_importacion
    await runner.query(`
      ALTER TABLE preparacion.lote_importacion
      DROP CONSTRAINT IF EXISTS fk_lote_cargado_por;

      DROP INDEX IF EXISTS preparacion.ix_lote_cargado_por;

      ALTER TABLE preparacion.lote_importacion
      DROP COLUMN IF EXISTS cargado_por;
    `);

    // 2. Revertir examen_pregunta
    await runner.query(`
      DROP TRIGGER IF EXISTS trg_no_update_delete_examen_pregunta ON preparacion.examen_pregunta;
      DROP FUNCTION IF EXISTS preparacion.reject_examen_pregunta_mutation();
      DROP TABLE IF EXISTS preparacion.examen_pregunta CASCADE;
    `);

    // 1. Revertir examen_generado
    await runner.query(`
      DROP TRIGGER IF EXISTS trg_no_update_delete_examen_generado ON preparacion.examen_generado;
      DROP FUNCTION IF EXISTS preparacion.reject_examen_generado_mutation();
      DROP TABLE IF EXISTS preparacion.examen_generado CASCADE;
    `);
  }
}
