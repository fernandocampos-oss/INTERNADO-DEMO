import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateProcessDesignationAndAcceptanceTables1790035206000 implements MigrationInterface {
  name = 'CreateProcessDesignationAndAcceptanceTables1790035206000';

  async up(runner: QueryRunner): Promise<void> {
    // 1. Vinculación de contenido funcional versionado a procesos
    await runner.query(`
      CREATE TABLE preparacion.proceso_contenido (
        id uuid CONSTRAINT pk_proceso_contenido PRIMARY KEY,
        proceso_id uuid NOT NULL,
        contenido_version_id uuid NOT NULL,
        tipo text NOT NULL,
        vigente_desde timestamptz NOT NULL DEFAULT now(),
        vigente_hasta timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_proceso_contenido_proceso FOREIGN KEY (proceso_id) REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_proceso_contenido_version FOREIGN KEY (contenido_version_id) REFERENCES preparacion.contenido_version(id) ON DELETE RESTRICT,
        CONSTRAINT ck_proceso_contenido_tipo CHECK (tipo IN ('DECLARACION', 'INSTRUCCIONES', 'INFORMATIVO')),
        CONSTRAINT ck_proceso_contenido_vigencia CHECK (vigente_hasta IS NULL OR vigente_hasta >= vigente_desde)
      )
    `);

    await runner.query(`
      CREATE UNIQUE INDEX uq_proceso_contenido_vigente
        ON preparacion.proceso_contenido (proceso_id, tipo)
        WHERE vigente_hasta IS NULL
    `);
    await runner.query('CREATE INDEX ix_proceso_contenido_proceso_tipo ON preparacion.proceso_contenido (proceso_id, tipo)');
    await runner.query('CREATE INDEX ix_proceso_contenido_version ON preparacion.proceso_contenido (contenido_version_id)');

    // Trigger para congelar DECLARACION después de BORRADOR
    await runner.query(`
      CREATE FUNCTION preparacion.enforce_proceso_contenido_lock()
      RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        p_estado text;
      BEGIN
        IF NEW.tipo = 'DECLARACION' THEN
          SELECT estado INTO p_estado FROM preparacion.proceso_examen WHERE id = NEW.proceso_id;
          IF p_estado IS NOT NULL AND p_estado <> 'BORRADOR' THEN
            RAISE EXCEPTION 'Declaration content is frozen after BORRADOR' USING ERRCODE = '42501';
          END IF;
        END IF;
        RETURN NEW;
      END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER trg_proceso_contenido_lock
      BEFORE INSERT OR UPDATE ON preparacion.proceso_contenido
      FOR EACH ROW EXECUTE FUNCTION preparacion.enforce_proceso_contenido_lock();
    `);

    // 2. Designación de responsable universitario por proceso
    await runner.query(`
      CREATE TABLE preparacion.designacion_responsable (
        id uuid CONSTRAINT pk_designacion_responsable PRIMARY KEY,
        proceso_universidad_id uuid NOT NULL,
        usuario_id uuid NOT NULL,
        designado_por uuid NOT NULL,
        dni_snapshot text NOT NULL,
        nombres_snapshot text NOT NULL,
        cargo_snapshot text,
        telefono_snapshot text,
        correo_snapshot text,
        designado_at timestamptz NOT NULL DEFAULT now(),
        finalizado_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_designacion_proceso_uni FOREIGN KEY (proceso_universidad_id) REFERENCES preparacion.proceso_universidad(id) ON DELETE RESTRICT,
        CONSTRAINT fk_designacion_usuario FOREIGN KEY (usuario_id) REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT fk_designacion_designado_por FOREIGN KEY (designado_por) REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT ck_designacion_dni CHECK (length(trim(dni_snapshot)) > 0 AND length(dni_snapshot) <= 20),
        CONSTRAINT ck_designacion_nombres CHECK (length(trim(nombres_snapshot)) > 0 AND length(nombres_snapshot) <= 255),
        CONSTRAINT ck_designacion_vigencia CHECK (finalizado_at IS NULL OR finalizado_at >= designado_at)
      )
    `);

    await runner.query(`
      CREATE UNIQUE INDEX uq_designacion_activa
        ON preparacion.designacion_responsable (proceso_universidad_id)
        WHERE finalizado_at IS NULL
    `);
    await runner.query('CREATE INDEX ix_designacion_usuario_activa ON preparacion.designacion_responsable (usuario_id, finalizado_at)');
    await runner.query('CREATE INDEX ix_designacion_proceso_uni_at ON preparacion.designacion_responsable (proceso_universidad_id, designado_at DESC)');

    // 3. Aceptación inmutable de la Declaración Jurada
    await runner.query(`
      CREATE TABLE preparacion.aceptacion_declaracion (
        id uuid CONSTRAINT pk_aceptacion_declaracion PRIMARY KEY,
        designacion_id uuid NOT NULL,
        proceso_id uuid NOT NULL,
        usuario_id uuid NOT NULL,
        contenido_version_id uuid NOT NULL,
        texto_digest bytea NOT NULL,
        aceptada_at timestamptz NOT NULL DEFAULT now(),
        request_id uuid NOT NULL,
        CONSTRAINT fk_aceptacion_designacion FOREIGN KEY (designacion_id) REFERENCES preparacion.designacion_responsable(id) ON DELETE RESTRICT,
        CONSTRAINT fk_aceptacion_proceso FOREIGN KEY (proceso_id) REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_aceptacion_usuario FOREIGN KEY (usuario_id) REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT fk_aceptacion_version FOREIGN KEY (contenido_version_id) REFERENCES preparacion.contenido_version(id) ON DELETE RESTRICT,
        CONSTRAINT uq_aceptacion_designacion_version UNIQUE (designacion_id, contenido_version_id),
        CONSTRAINT ck_aceptacion_digest CHECK (octet_length(texto_digest) = 32)
      )
    `);

    await runner.query('CREATE INDEX ix_aceptacion_proceso_usuario ON preparacion.aceptacion_declaracion (proceso_id, usuario_id)');
    await runner.query('CREATE INDEX ix_aceptacion_version ON preparacion.aceptacion_declaracion (contenido_version_id)');

    // Trigger de inmutabilidad para aceptacion_declaracion
    await runner.query(`
      CREATE FUNCTION preparacion.reject_aceptacion_declaracion_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Declaration acceptances are immutable' USING ERRCODE = '42501'; END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER aceptacion_declaracion_no_update_delete
      BEFORE UPDATE OR DELETE ON preparacion.aceptacion_declaracion
      FOR EACH ROW EXECUTE FUNCTION preparacion.reject_aceptacion_declaracion_mutation();
    `);

    await runner.query(`
      CREATE TRIGGER aceptacion_declaracion_no_truncate
      BEFORE TRUNCATE ON preparacion.aceptacion_declaracion
      FOR EACH STATEMENT EXECUTE FUNCTION preparacion.reject_aceptacion_declaracion_mutation();
    `);

    await runner.query('REVOKE UPDATE, DELETE, TRUNCATE ON preparacion.aceptacion_declaracion FROM PUBLIC');
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    // 1. Aceptacion declaracion triggers & table
    await runner.query('DROP TRIGGER IF EXISTS aceptacion_declaracion_no_update_delete ON preparacion.aceptacion_declaracion');
    await runner.query('DROP TRIGGER IF EXISTS aceptacion_declaracion_no_truncate ON preparacion.aceptacion_declaracion');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.reject_aceptacion_declaracion_mutation() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.aceptacion_declaracion RESTRICT');

    // 2. Designacion responsable table
    await runner.query('DROP TABLE IF EXISTS preparacion.designacion_responsable RESTRICT');

    // 3. Proceso contenido trigger & table
    await runner.query('DROP TRIGGER IF EXISTS trg_proceso_contenido_lock ON preparacion.proceso_contenido');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.enforce_proceso_contenido_lock() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.proceso_contenido RESTRICT');
  }
}
