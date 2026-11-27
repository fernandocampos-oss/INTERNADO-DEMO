import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateQuestionAndImportTables1790035207000 implements MigrationInterface {
  name = 'CreateQuestionAndImportTables1790035207000';

  async up(runner: QueryRunner): Promise<void> {
    // 1. Tabla lote_importacion
    await runner.query(`
      CREATE TABLE preparacion.lote_importacion (
        id uuid CONSTRAINT pk_lote_importacion PRIMARY KEY,
        proceso_universidad_id uuid NOT NULL,
        proceso_id uuid NOT NULL,
        universidad_id uuid NOT NULL,
        designacion_id uuid NOT NULL,
        aceptacion_id uuid NOT NULL,
        numero_version integer,
        estado text NOT NULL,
        recibido_at timestamptz NOT NULL DEFAULT now(),
        aceptado_at timestamptz,
        resumen_errores jsonb,
        conteo_preguntas integer NOT NULL DEFAULT 0,
        archivo_nombre_original text NOT NULL,
        archivo_size_bytes bigint NOT NULL,
        archivo_sha256 bytea NOT NULL,
        lote_anterior_id uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_lote_proceso_uni FOREIGN KEY (proceso_universidad_id)
          REFERENCES preparacion.proceso_universidad(id) ON DELETE RESTRICT,
        CONSTRAINT fk_lote_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_lote_universidad FOREIGN KEY (universidad_id)
          REFERENCES preparacion.universidad(id) ON DELETE RESTRICT,
        CONSTRAINT fk_lote_designacion FOREIGN KEY (designacion_id)
          REFERENCES preparacion.designacion_responsable(id) ON DELETE RESTRICT,
        CONSTRAINT fk_lote_aceptacion FOREIGN KEY (aceptacion_id)
          REFERENCES preparacion.aceptacion_declaracion(id) ON DELETE RESTRICT,
        CONSTRAINT fk_lote_anterior FOREIGN KEY (lote_anterior_id)
          REFERENCES preparacion.lote_importacion(id) ON DELETE RESTRICT,
        CONSTRAINT ck_lote_estado CHECK (estado IN ('RECIBIDO', 'VALIDANDO', 'INVALIDO', 'ACEPTADO', 'ERROR')),
        CONSTRAINT ck_lote_version CHECK (numero_version IS NULL OR numero_version > 0),
        CONSTRAINT ck_lote_conteo CHECK (conteo_preguntas >= 0),
        CONSTRAINT ck_lote_size CHECK (archivo_size_bytes >= 0),
        CONSTRAINT ck_lote_sha256 CHECK (octet_length(archivo_sha256) = 32)
      )
    `);

    await runner.query(`
      CREATE UNIQUE INDEX uq_lote_participacion_version
        ON preparacion.lote_importacion (proceso_universidad_id, numero_version)
        WHERE numero_version IS NOT NULL
    `);
    await runner.query('CREATE INDEX ix_lote_participacion_recibido ON preparacion.lote_importacion (proceso_universidad_id, recibido_at)');
    await runner.query('CREATE INDEX ix_lote_proceso ON preparacion.lote_importacion (proceso_id)');

    // Inmutabilidad de archivo y protección contra borrado en lote_importacion
    await runner.query(`
      CREATE FUNCTION preparacion.reject_lote_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Import batches cannot be deleted' USING ERRCODE = '42501'; END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER lote_no_delete
      BEFORE DELETE ON preparacion.lote_importacion
      FOR EACH ROW EXECUTE FUNCTION preparacion.reject_lote_deletion();
    `);

    await runner.query(`
      CREATE TRIGGER lote_no_truncate
      BEFORE TRUNCATE ON preparacion.lote_importacion
      FOR EACH STATEMENT EXECUTE FUNCTION preparacion.reject_lote_deletion();
    `);

    await runner.query(`
      CREATE FUNCTION preparacion.enforce_lote_file_immutability() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF OLD.archivo_sha256 <> NEW.archivo_sha256 OR
           OLD.archivo_nombre_original <> NEW.archivo_nombre_original OR
           OLD.archivo_size_bytes <> NEW.archivo_size_bytes THEN
          RAISE EXCEPTION 'File metadata in lote_importacion is immutable' USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER lote_file_immutability
      BEFORE UPDATE ON preparacion.lote_importacion
      FOR EACH ROW EXECUTE FUNCTION preparacion.enforce_lote_file_immutability();
    `);

    await runner.query('REVOKE DELETE, TRUNCATE ON preparacion.lote_importacion FROM PUBLIC');

    // 2. Columna lote_vigente_id en proceso_universidad
    await runner.query(`
      ALTER TABLE preparacion.proceso_universidad
      ADD COLUMN lote_vigente_id uuid,
      ADD CONSTRAINT fk_proceso_universidad_lote_vigente FOREIGN KEY (lote_vigente_id)
        REFERENCES preparacion.lote_importacion(id) ON DELETE RESTRICT
    `);
    await runner.query('CREATE INDEX ix_proceso_universidad_lote_vigente ON preparacion.proceso_universidad (lote_vigente_id)');

    // Actualizar función de bloqueo estructural para permitir actualizar lote_vigente_id en proceso_universidad
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.enforce_proceso_structural_lock()
      RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        p_estado text;
        p_frozen timestamptz;
        pid uuid;
      BEGIN
        pid := COALESCE(NEW.proceso_id, OLD.proceso_id);
        SELECT estado, config_frozen_at INTO p_estado, p_frozen
        FROM preparacion.proceso_examen WHERE id = pid;

        IF p_estado IS NOT NULL AND (p_estado <> 'BORRADOR' OR p_frozen IS NOT NULL) THEN
          IF TG_TABLE_NAME = 'proceso_universidad' AND TG_OP = 'UPDATE' THEN
            IF OLD.proceso_id <> NEW.proceso_id OR
               OLD.universidad_id <> NEW.universidad_id OR
               OLD.codigo_snapshot <> NEW.codigo_snapshot OR
               OLD.nombre_snapshot <> NEW.nombre_snapshot OR
               OLD.habilitada <> NEW.habilitada THEN
              RAISE EXCEPTION 'Structural configuration is frozen for this process' USING ERRCODE = '42501';
            END IF;
            RETURN NEW;
          END IF;

          RAISE EXCEPTION 'Structural configuration is frozen for this process' USING ERRCODE = '42501';
        END IF;

        RETURN COALESCE(NEW, OLD);
      END;
      $$;
    `);

    // 3. Tabla pregunta (identidad lógica por proceso_universidad y código original)
    await runner.query(`
      CREATE TABLE preparacion.pregunta (
        id uuid CONSTRAINT pk_pregunta PRIMARY KEY,
        proceso_universidad_id uuid NOT NULL,
        proceso_id uuid NOT NULL,
        universidad_id uuid NOT NULL,
        codigo_original text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_pregunta_proceso_uni FOREIGN KEY (proceso_universidad_id)
          REFERENCES preparacion.proceso_universidad(id) ON DELETE RESTRICT,
        CONSTRAINT fk_pregunta_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_pregunta_universidad FOREIGN KEY (universidad_id)
          REFERENCES preparacion.universidad(id) ON DELETE RESTRICT,
        CONSTRAINT uq_pregunta_proceso_uni_codigo UNIQUE (proceso_universidad_id, codigo_original)
      )
    `);
    await runner.query('CREATE INDEX ix_pregunta_proceso_codigo ON preparacion.pregunta (proceso_id, codigo_original)');
    await runner.query('CREATE INDEX ix_pregunta_proceso_uni ON preparacion.pregunta (proceso_universidad_id)');

    // 4. Tabla pregunta_version (versión histórica con enunciado cifrado y digest)
    await runner.query(`
      CREATE TABLE preparacion.pregunta_version (
        id uuid CONSTRAINT pk_pregunta_version PRIMARY KEY,
        pregunta_id uuid NOT NULL,
        lote_id uuid NOT NULL,
        proceso_id uuid NOT NULL,
        categoria_id uuid NOT NULL,
        proceso_categoria_id uuid NOT NULL,
        numero_version integer NOT NULL,
        enunciado_cifrado bytea NOT NULL,
        enunciado_digest bytea NOT NULL,
        key_id text NOT NULL,
        key_version text NOT NULL,
        crypto_version text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_pregunta_version_pregunta FOREIGN KEY (pregunta_id)
          REFERENCES preparacion.pregunta(id) ON DELETE RESTRICT,
        CONSTRAINT fk_pregunta_version_lote FOREIGN KEY (lote_id)
          REFERENCES preparacion.lote_importacion(id) ON DELETE RESTRICT,
        CONSTRAINT fk_pregunta_version_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_pregunta_version_categoria FOREIGN KEY (categoria_id)
          REFERENCES preparacion.categoria_pregunta(id) ON DELETE RESTRICT,
        CONSTRAINT fk_pregunta_version_proceso_cat FOREIGN KEY (proceso_categoria_id)
          REFERENCES preparacion.proceso_categoria(id) ON DELETE RESTRICT,
        CONSTRAINT ck_pregunta_version_num CHECK (numero_version > 0),
        CONSTRAINT ck_pregunta_version_payload CHECK (octet_length(enunciado_cifrado) >= 28),
        CONSTRAINT ck_pregunta_version_digest CHECK (octet_length(enunciado_digest) = 32),
        CONSTRAINT uq_pregunta_version_num UNIQUE (pregunta_id, numero_version),
        CONSTRAINT uq_pregunta_lote UNIQUE (lote_id, pregunta_id)
      )
    `);
    await runner.query('CREATE INDEX ix_pregunta_version_lote ON preparacion.pregunta_version (lote_id)');
    await runner.query('CREATE INDEX ix_pregunta_version_proceso_cat ON preparacion.pregunta_version (proceso_id, proceso_categoria_id)');
    await runner.query('CREATE INDEX ix_pregunta_version_pregunta ON preparacion.pregunta_version (pregunta_id)');

    // Inmutabilidad estricta de pregunta_version
    await runner.query(`
      CREATE FUNCTION preparacion.reject_pregunta_version_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Question versions are immutable' USING ERRCODE = '42501'; END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER pregunta_version_no_update_delete
      BEFORE UPDATE OR DELETE ON preparacion.pregunta_version
      FOR EACH ROW EXECUTE FUNCTION preparacion.reject_pregunta_version_mutation();
    `);

    await runner.query(`
      CREATE TRIGGER pregunta_version_no_truncate
      BEFORE TRUNCATE ON preparacion.pregunta_version
      FOR EACH STATEMENT EXECUTE FUNCTION preparacion.reject_pregunta_version_mutation();
    `);

    await runner.query('REVOKE UPDATE, DELETE, TRUNCATE ON preparacion.pregunta_version FROM PUBLIC');

    // 5. Tabla alternativa (opciones de respuesta cifradas)
    await runner.query(`
      CREATE TABLE preparacion.alternativa (
        id uuid CONSTRAINT pk_alternativa PRIMARY KEY,
        pregunta_version_id uuid NOT NULL,
        posicion integer NOT NULL,
        texto_cifrado bytea NOT NULL,
        texto_digest bytea NOT NULL,
        key_id text NOT NULL,
        key_version text NOT NULL,
        crypto_version text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_alternativa_version FOREIGN KEY (pregunta_version_id)
          REFERENCES preparacion.pregunta_version(id) ON DELETE RESTRICT,
        CONSTRAINT ck_alternativa_posicion CHECK (posicion >= 1 AND posicion <= 10),
        CONSTRAINT ck_alternativa_payload CHECK (octet_length(texto_cifrado) >= 28),
        CONSTRAINT ck_alternativa_digest CHECK (octet_length(texto_digest) = 32),
        CONSTRAINT uq_alternativa_version_pos UNIQUE (pregunta_version_id, posicion)
      )
    `);
    await runner.query('CREATE INDEX ix_alternativa_version ON preparacion.alternativa (pregunta_version_id)');

    // Inmutabilidad estricta de alternativas
    await runner.query(`
      CREATE FUNCTION preparacion.reject_alternativa_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Alternatives are immutable' USING ERRCODE = '42501'; END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER alternativa_no_update_delete
      BEFORE UPDATE OR DELETE ON preparacion.alternativa
      FOR EACH ROW EXECUTE FUNCTION preparacion.reject_alternativa_mutation();
    `);

    await runner.query(`
      CREATE TRIGGER alternativa_no_truncate
      BEFORE TRUNCATE ON preparacion.alternativa
      FOR EACH STATEMENT EXECUTE FUNCTION preparacion.reject_alternativa_mutation();
    `);

    await runner.query('REVOKE UPDATE, DELETE, TRUNCATE ON preparacion.alternativa FROM PUBLIC');

    // 6. Tabla respuesta_protegida (solo para Modo B)
    await runner.query(`
      CREATE TABLE preparacion.respuesta_protegida (
        pregunta_version_id uuid CONSTRAINT pk_respuesta_protegida PRIMARY KEY,
        respuesta_cifrada bytea NOT NULL,
        key_id text NOT NULL,
        key_version text NOT NULL,
        crypto_version text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_respuesta_protegida_version FOREIGN KEY (pregunta_version_id)
          REFERENCES preparacion.pregunta_version(id) ON DELETE RESTRICT,
        CONSTRAINT ck_respuesta_protegida_payload CHECK (octet_length(respuesta_cifrada) >= 28)
      )
    `);

    // Validación de Modo B: en Modo A se prohíbe persistir respuesta protegida
    await runner.query(`
      CREATE FUNCTION preparacion.enforce_respuesta_protegida_mode() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        v_modo text;
      BEGIN
        SELECT p.modo INTO v_modo
        FROM preparacion.pregunta_version pv
        JOIN preparacion.proceso_examen p ON p.id = pv.proceso_id
        WHERE pv.id = NEW.pregunta_version_id;

        IF v_modo IS NULL THEN
          RAISE EXCEPTION 'Associated question version or process not found' USING ERRCODE = '23503';
        END IF;

        IF v_modo = 'A' THEN
          RAISE EXCEPTION 'Cannot store protected answers for Mode A process' USING ERRCODE = '23514';
        END IF;

        RETURN NEW;
      END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER respuesta_protegida_mode
      BEFORE INSERT ON preparacion.respuesta_protegida
      FOR EACH ROW EXECUTE FUNCTION preparacion.enforce_respuesta_protegida_mode();
    `);

    // Inmutabilidad estricta de respuesta_protegida
    await runner.query(`
      CREATE FUNCTION preparacion.reject_respuesta_protegida_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Protected answers are immutable' USING ERRCODE = '42501'; END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER respuesta_protegida_no_update_delete
      BEFORE UPDATE OR DELETE ON preparacion.respuesta_protegida
      FOR EACH ROW EXECUTE FUNCTION preparacion.reject_respuesta_protegida_mutation();
    `);

    await runner.query(`
      CREATE TRIGGER respuesta_protegida_no_truncate
      BEFORE TRUNCATE ON preparacion.respuesta_protegida
      FOR EACH STATEMENT EXECUTE FUNCTION preparacion.reject_respuesta_protegida_mutation();
    `);

    await runner.query('REVOKE UPDATE, DELETE, TRUNCATE ON preparacion.respuesta_protegida FROM PUBLIC');
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    // 6. Respuesta protegida
    await runner.query('DROP TRIGGER IF EXISTS respuesta_protegida_no_update_delete ON preparacion.respuesta_protegida');
    await runner.query('DROP TRIGGER IF EXISTS respuesta_protegida_no_truncate ON preparacion.respuesta_protegida');
    await runner.query('DROP TRIGGER IF EXISTS respuesta_protegida_mode ON preparacion.respuesta_protegida');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.reject_respuesta_protegida_mutation() RESTRICT');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.enforce_respuesta_protegida_mode() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.respuesta_protegida RESTRICT');

    // 5. Alternativa
    await runner.query('DROP TRIGGER IF EXISTS alternativa_no_update_delete ON preparacion.alternativa');
    await runner.query('DROP TRIGGER IF EXISTS alternativa_no_truncate ON preparacion.alternativa');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.reject_alternativa_mutation() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.alternativa RESTRICT');

    // 4. Pregunta version
    await runner.query('DROP TRIGGER IF EXISTS pregunta_version_no_update_delete ON preparacion.pregunta_version');
    await runner.query('DROP TRIGGER IF EXISTS pregunta_version_no_truncate ON preparacion.pregunta_version');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.reject_pregunta_version_mutation() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.pregunta_version RESTRICT');

    // 3. Pregunta
    await runner.query('DROP TABLE IF EXISTS preparacion.pregunta RESTRICT');

    // 2. Columna lote_vigente_id en proceso_universidad y restaurar función de bloqueo estructural
    await runner.query('ALTER TABLE preparacion.proceso_universidad DROP CONSTRAINT IF EXISTS fk_proceso_universidad_lote_vigente');
    await runner.query('ALTER TABLE preparacion.proceso_universidad DROP COLUMN IF EXISTS lote_vigente_id');
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.enforce_proceso_structural_lock()
      RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        p_estado text;
        p_frozen timestamptz;
        pid uuid;
      BEGIN
        pid := COALESCE(NEW.proceso_id, OLD.proceso_id);
        SELECT estado, config_frozen_at INTO p_estado, p_frozen
        FROM preparacion.proceso_examen WHERE id = pid;

        IF p_estado IS NOT NULL AND (p_estado <> 'BORRADOR' OR p_frozen IS NOT NULL) THEN
          RAISE EXCEPTION 'Structural configuration is frozen for this process' USING ERRCODE = '42501';
        END IF;

        RETURN COALESCE(NEW, OLD);
      END;
      $$;
    `);

    // 1. Lote importacion
    await runner.query('DROP TRIGGER IF EXISTS lote_file_immutability ON preparacion.lote_importacion');
    await runner.query('DROP TRIGGER IF EXISTS lote_no_delete ON preparacion.lote_importacion');
    await runner.query('DROP TRIGGER IF EXISTS lote_no_truncate ON preparacion.lote_importacion');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.enforce_lote_file_immutability() RESTRICT');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.reject_lote_deletion() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.lote_importacion RESTRICT');
  }
}
