import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateExamRevisionAndSubstitutionTables1790035214000 implements MigrationInterface {
  name = 'CreateExamRevisionAndSubstitutionTables1790035214000';

  async up(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'run');

    // 1. Crear tabla preparacion.observacion_pregunta
    await runner.query(`
      CREATE TABLE preparacion.observacion_pregunta (
        id uuid CONSTRAINT pk_observacion_pregunta PRIMARY KEY,
        proceso_id uuid NOT NULL,
        pregunta_id uuid NOT NULL,
        pregunta_version_id uuid NOT NULL,
        creado_por uuid NOT NULL,
        motivo text NOT NULL,
        estado text NOT NULL DEFAULT 'ABIERTA',
        resolucion_motivo text,
        resuelto_por uuid,
        resuelto_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT fk_observacion_pregunta_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_observacion_pregunta_pregunta FOREIGN KEY (pregunta_id)
          REFERENCES preparacion.pregunta(id) ON DELETE RESTRICT,
        CONSTRAINT fk_observacion_pregunta_version FOREIGN KEY (pregunta_version_id)
          REFERENCES preparacion.pregunta_version(id) ON DELETE RESTRICT,
        CONSTRAINT fk_observacion_pregunta_creador FOREIGN KEY (creado_por)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT fk_observacion_pregunta_resolutor FOREIGN KEY (resuelto_por)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT ck_observacion_pregunta_estado CHECK (estado IN ('ABIERTA', 'SUBSANADA', 'RECHAZADA', 'DESCARTADA')),
        CONSTRAINT ck_observacion_pregunta_motivo CHECK (length(trim(motivo)) >= 10),
        CONSTRAINT ck_observacion_pregunta_version CHECK (row_version > 0)
      );

      CREATE INDEX ix_observacion_pregunta_proceso_estado ON preparacion.observacion_pregunta (proceso_id, estado);
      CREATE INDEX ix_observacion_pregunta_pregunta ON preparacion.observacion_pregunta (proceso_id, pregunta_id);
      CREATE INDEX ix_observacion_pregunta_version ON preparacion.observacion_pregunta (pregunta_version_id);
      CREATE INDEX ix_observacion_pregunta_creado ON preparacion.observacion_pregunta (creado_por);
    `);

    // 2. Crear tabla preparacion.sustitucion_pregunta
    await runner.query(`
      CREATE TABLE preparacion.sustitucion_pregunta (
        id uuid CONSTRAINT pk_sustitucion_pregunta PRIMARY KEY,
        proceso_id uuid NOT NULL,
        proceso_categoria_id uuid NOT NULL,
        observacion_id uuid,
        pregunta_descartada_id uuid NOT NULL,
        pregunta_descartada_version_id uuid NOT NULL,
        pregunta_reemplazo_id uuid NOT NULL,
        pregunta_reemplazo_version_id uuid NOT NULL,
        motivo text NOT NULL,
        sustituido_por uuid NOT NULL,
        sustituido_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT fk_sustitucion_pregunta_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_sustitucion_pregunta_categoria FOREIGN KEY (proceso_categoria_id)
          REFERENCES preparacion.proceso_categoria(id) ON DELETE RESTRICT,
        CONSTRAINT fk_sustitucion_pregunta_observacion FOREIGN KEY (observacion_id)
          REFERENCES preparacion.observacion_pregunta(id) ON DELETE RESTRICT,
        CONSTRAINT fk_sustitucion_pregunta_descartada FOREIGN KEY (pregunta_descartada_id)
          REFERENCES preparacion.pregunta(id) ON DELETE RESTRICT,
        CONSTRAINT fk_sustitucion_version_descartada FOREIGN KEY (pregunta_descartada_version_id)
          REFERENCES preparacion.pregunta_version(id) ON DELETE RESTRICT,
        CONSTRAINT fk_sustitucion_pregunta_reemplazo FOREIGN KEY (pregunta_reemplazo_id)
          REFERENCES preparacion.pregunta(id) ON DELETE RESTRICT,
        CONSTRAINT fk_sustitucion_version_reemplazo FOREIGN KEY (pregunta_reemplazo_version_id)
          REFERENCES preparacion.pregunta_version(id) ON DELETE RESTRICT,
        CONSTRAINT fk_sustitucion_pregunta_sustituidor FOREIGN KEY (sustituido_por)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT ck_sustitucion_pregunta_distinta CHECK (pregunta_descartada_id <> pregunta_reemplazo_id),
        CONSTRAINT ck_sustitucion_pregunta_motivo CHECK (length(trim(motivo)) >= 10),
        CONSTRAINT ck_sustitucion_pregunta_version CHECK (row_version > 0)
      );

      CREATE UNIQUE INDEX uq_sustitucion_pregunta_descartada ON preparacion.sustitucion_pregunta (proceso_id, pregunta_descartada_id);
      CREATE UNIQUE INDEX uq_sustitucion_pregunta_reemplazo ON preparacion.sustitucion_pregunta (proceso_id, pregunta_reemplazo_id);
      CREATE INDEX ix_sustitucion_proceso_cat ON preparacion.sustitucion_pregunta (proceso_id, proceso_categoria_id);
      CREATE INDEX ix_sustitucion_observacion ON preparacion.sustitucion_pregunta (observacion_id);
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    await runner.query(`
      DROP TABLE IF EXISTS preparacion.sustitucion_pregunta CASCADE;
      DROP TABLE IF EXISTS preparacion.observacion_pregunta CASCADE;
    `);
  }
}
