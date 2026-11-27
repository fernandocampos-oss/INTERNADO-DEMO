import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateProcessTables1790035205000 implements MigrationInterface {
  name = 'CreateProcessTables1790035205000';

  async up(runner: QueryRunner): Promise<void> {
    // 1. Catálogo general de categorías de preguntas
    await runner.query(`
      CREATE TABLE preparacion.categoria_pregunta (
        id uuid CONSTRAINT pk_categoria_pregunta PRIMARY KEY,
        codigo text NOT NULL CONSTRAINT uq_categoria_pregunta_codigo UNIQUE,
        nombre text NOT NULL,
        habilitada boolean NOT NULL DEFAULT true,
        disabled_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT ck_categoria_pregunta_codigo CHECK (length(trim(codigo)) > 0 AND length(codigo) <= 64),
        CONSTRAINT ck_categoria_pregunta_nombre CHECK (length(trim(nombre)) > 0 AND length(nombre) <= 255),
        CONSTRAINT ck_categoria_pregunta_version CHECK (row_version > 0)
      )
    `);
    await runner.query('CREATE INDEX ix_categoria_pregunta_habilitada ON preparacion.categoria_pregunta (habilitada)');

    // 2. Proceso anual de examen
    await runner.query(`
      CREATE TABLE preparacion.proceso_examen (
        id uuid CONSTRAINT pk_proceso_examen PRIMARY KEY,
        nombre text NOT NULL,
        anio integer NOT NULL,
        estado text NOT NULL DEFAULT 'BORRADOR',
        total_preguntas integer,
        numero_alternativas integer,
        modo text,
        zona_horaria text NOT NULL DEFAULT 'America/Lima',
        recepcion_inicio timestamptz,
        recepcion_fin timestamptz,
        seleccion_inicio timestamptz,
        seleccion_fin timestamptz,
        config_frozen_at timestamptz,
        seleccion_started_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT ck_proceso_examen_nombre CHECK (length(trim(nombre)) > 0 AND length(nombre) <= 255),
        CONSTRAINT ck_proceso_examen_anio CHECK (anio >= 2000 AND anio <= 2100),
        CONSTRAINT ck_proceso_examen_estado CHECK (estado IN ('BORRADOR', 'RECEPCION_PREGUNTAS', 'SELECCION_EXPERTOS', 'REVISION_EXAMEN', 'CERRADO', 'GENERADO')),
        CONSTRAINT ck_proceso_examen_total CHECK (total_preguntas IS NULL OR total_preguntas > 0),
        CONSTRAINT ck_proceso_examen_alternativas CHECK (numero_alternativas IS NULL OR (numero_alternativas >= 2 AND numero_alternativas <= 10)),
        CONSTRAINT ck_proceso_examen_modo CHECK (modo IS NULL OR modo IN ('A', 'B')),
        CONSTRAINT ck_proceso_examen_fechas_recepcion CHECK ((recepcion_inicio IS NULL AND recepcion_fin IS NULL) OR (recepcion_inicio IS NOT NULL AND recepcion_fin IS NOT NULL AND recepcion_inicio < recepcion_fin)),
        CONSTRAINT ck_proceso_examen_fechas_seleccion CHECK ((seleccion_inicio IS NULL AND seleccion_fin IS NULL) OR (seleccion_inicio IS NOT NULL AND seleccion_fin IS NOT NULL AND seleccion_inicio < seleccion_fin)),
        CONSTRAINT ck_proceso_examen_fechas_secuencia CHECK (recepcion_fin IS NULL OR seleccion_inicio IS NULL OR recepcion_fin <= seleccion_inicio),
        CONSTRAINT ck_proceso_examen_version CHECK (row_version > 0),
        CONSTRAINT ck_proceso_examen_config_complete CHECK (
          estado = 'BORRADOR' OR (
            total_preguntas IS NOT NULL AND
            numero_alternativas IS NOT NULL AND
            modo IS NOT NULL AND
            recepcion_inicio IS NOT NULL AND
            recepcion_fin IS NOT NULL AND
            seleccion_inicio IS NOT NULL AND
            seleccion_fin IS NOT NULL AND
            config_frozen_at IS NOT NULL
          )
        )
      )
    `);
    await runner.query('CREATE INDEX ix_proceso_examen_estado ON preparacion.proceso_examen (estado)');
    await runner.query('CREATE INDEX ix_proceso_examen_anio ON preparacion.proceso_examen (anio)');

    // 3. Configuración y orden de categorías por proceso
    await runner.query(`
      CREATE TABLE preparacion.proceso_categoria (
        id uuid CONSTRAINT pk_proceso_categoria PRIMARY KEY,
        proceso_id uuid NOT NULL,
        categoria_id uuid NOT NULL,
        codigo_snapshot text NOT NULL,
        nombre_snapshot text NOT NULL,
        aporte_por_universidad integer NOT NULL,
        cuota_examen integer NOT NULL,
        orden integer NOT NULL,
        comun boolean NOT NULL DEFAULT false,
        habilitada boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_proceso_categoria_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_proceso_categoria_categoria FOREIGN KEY (categoria_id)
          REFERENCES preparacion.categoria_pregunta(id) ON DELETE RESTRICT,
        CONSTRAINT uq_proceso_categoria_proceso_cat UNIQUE (proceso_id, categoria_id),
        CONSTRAINT uq_proceso_categoria_proceso_orden UNIQUE (proceso_id, orden),
        CONSTRAINT ck_proceso_categoria_aporte CHECK (aporte_por_universidad > 0),
        CONSTRAINT ck_proceso_categoria_cuota CHECK (cuota_examen > 0),
        CONSTRAINT ck_proceso_categoria_orden CHECK (orden > 0)
      )
    `);
    await runner.query('CREATE INDEX ix_proceso_categoria_proceso ON preparacion.proceso_categoria (proceso_id)');
    await runner.query('CREATE INDEX ix_proceso_categoria_categoria ON preparacion.proceso_categoria (categoria_id)');

    // 4. Universidades participantes por proceso
    await runner.query(`
      CREATE TABLE preparacion.proceso_universidad (
        id uuid CONSTRAINT pk_proceso_universidad PRIMARY KEY,
        proceso_id uuid NOT NULL,
        universidad_id uuid NOT NULL,
        codigo_snapshot text NOT NULL,
        nombre_snapshot text NOT NULL,
        habilitada boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT fk_proceso_universidad_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_proceso_universidad_universidad FOREIGN KEY (universidad_id)
          REFERENCES preparacion.universidad(id) ON DELETE RESTRICT,
        CONSTRAINT uq_proceso_universidad_proceso_uni UNIQUE (proceso_id, universidad_id),
        CONSTRAINT ck_proceso_universidad_version CHECK (row_version > 0)
      )
    `);
    await runner.query('CREATE INDEX ix_proceso_universidad_proceso ON preparacion.proceso_universidad (proceso_id)');
    await runner.query('CREATE INDEX ix_proceso_universidad_universidad ON preparacion.proceso_universidad (universidad_id)');

    // 5. Historial operativo de transiciones de estado del proceso
    await runner.query(`
      CREATE TABLE preparacion.transicion_proceso (
        id uuid CONSTRAINT pk_transicion_proceso PRIMARY KEY,
        proceso_id uuid NOT NULL,
        desde text NOT NULL,
        hasta text NOT NULL,
        origen text NOT NULL,
        actor_id uuid,
        ocurrida_at timestamptz NOT NULL DEFAULT now(),
        revision bigint NOT NULL,
        CONSTRAINT fk_transicion_proceso_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_transicion_proceso_actor FOREIGN KEY (actor_id)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT uq_transicion_proceso_revision UNIQUE (proceso_id, revision),
        CONSTRAINT ck_transicion_proceso_origen CHECK (origen IN ('MANUAL', 'AUTOMATICO')),
        CONSTRAINT ck_transicion_proceso_revision CHECK (revision > 0)
      )
    `);
    await runner.query('CREATE INDEX ix_transicion_proceso_proceso ON preparacion.transicion_proceso (proceso_id)');
    await runner.query('CREATE INDEX ix_transicion_proceso_actor ON preparacion.transicion_proceso (actor_id)');

    // 6. Overrides manuales de etapa (apertura / cierre forzado)
    await runner.query(`
      CREATE TABLE preparacion.override_etapa (
        id uuid CONSTRAINT pk_override_etapa PRIMARY KEY,
        proceso_id uuid NOT NULL,
        etapa text NOT NULL,
        accion text NOT NULL,
        motivo text NOT NULL,
        actor_id uuid NOT NULL,
        desde timestamptz NOT NULL DEFAULT now(),
        revocado_at timestamptz,
        CONSTRAINT fk_override_etapa_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_override_etapa_actor FOREIGN KEY (actor_id)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT ck_override_etapa_etapa CHECK (etapa IN ('RECEPCION', 'SELECCION')),
        CONSTRAINT ck_override_etapa_accion CHECK (accion IN ('ABRIR', 'CERRAR')),
        CONSTRAINT ck_override_etapa_motivo CHECK (length(trim(motivo)) > 0)
      )
    `);
    await runner.query('CREATE UNIQUE INDEX uq_override_etapa_activa ON preparacion.override_etapa (proceso_id, etapa) WHERE revocado_at IS NULL');
    await runner.query('CREATE INDEX ix_override_etapa_proceso ON preparacion.override_etapa (proceso_id)');
    await runner.query('CREATE INDEX ix_override_etapa_actor ON preparacion.override_etapa (actor_id)');

    // 7. Vista derivada de requisito de carga igual por universidad
    await runner.query(`
      CREATE VIEW preparacion.requisito_carga_universidad AS
      SELECT 
        pu.proceso_id,
        pu.universidad_id,
        pc.categoria_id,
        pc.id AS proceso_categoria_id,
        pu.id AS proceso_universidad_id,
        pc.aporte_por_universidad,
        pc.orden,
        pc.habilitada AS categoria_habilitada,
        pu.habilitada AS universidad_habilitada
      FROM preparacion.proceso_universidad pu
      JOIN preparacion.proceso_categoria pc ON pc.proceso_id = pu.proceso_id
    `);

    // 8. Triggers de validación de máquina de estados y congelación estructural
    await runner.query(`
      CREATE FUNCTION preparacion.enforce_proceso_state_and_freezing()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        -- Validar transiciones de estado monotónicas
        IF OLD.estado <> NEW.estado THEN
          IF NEW.estado = 'BORRADOR' THEN
            RAISE EXCEPTION 'Cannot transition back to BORRADOR' USING ERRCODE = '42501';
          END IF;
          IF NOT (
            (OLD.estado = 'BORRADOR' AND NEW.estado = 'RECEPCION_PREGUNTAS') OR
            (OLD.estado = 'RECEPCION_PREGUNTAS' AND NEW.estado = 'SELECCION_EXPERTOS') OR
            (OLD.estado = 'SELECCION_EXPERTOS' AND NEW.estado = 'REVISION_EXAMEN') OR
            (OLD.estado = 'REVISION_EXAMEN' AND NEW.estado = 'CERRADO') OR
            (OLD.estado = 'CERRADO' AND NEW.estado = 'GENERADO')
          ) THEN
            RAISE EXCEPTION 'Invalid state transition from % to %', OLD.estado, NEW.estado USING ERRCODE = '42501';
          END IF;
        END IF;

        -- Congelación estructural en proceso_examen: campos inmutables tras salir de BORRADOR
        IF OLD.estado <> 'BORRADOR' THEN
          IF OLD.total_preguntas IS DISTINCT FROM NEW.total_preguntas OR
             OLD.numero_alternativas IS DISTINCT FROM NEW.numero_alternativas OR
             OLD.modo IS DISTINCT FROM NEW.modo OR
             OLD.anio IS DISTINCT FROM NEW.anio THEN
            RAISE EXCEPTION 'Structural configuration is frozen for this process' USING ERRCODE = '42501';
          END IF;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER trg_proceso_examen_state_freeze
      BEFORE UPDATE ON preparacion.proceso_examen
      FOR EACH ROW EXECUTE FUNCTION preparacion.enforce_proceso_state_and_freezing();
    `);

    await runner.query(`
      CREATE FUNCTION preparacion.enforce_proceso_structural_lock()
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

    await runner.query(`
      CREATE TRIGGER trg_proceso_categoria_lock
      BEFORE INSERT OR UPDATE OR DELETE ON preparacion.proceso_categoria
      FOR EACH ROW EXECUTE FUNCTION preparacion.enforce_proceso_structural_lock();
    `);

    await runner.query(`
      CREATE TRIGGER trg_proceso_universidad_lock
      BEFORE INSERT OR UPDATE OR DELETE ON preparacion.proceso_universidad
      FOR EACH ROW EXECUTE FUNCTION preparacion.enforce_proceso_structural_lock();
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    await runner.query('DROP TRIGGER IF EXISTS trg_proceso_universidad_lock ON preparacion.proceso_universidad');
    await runner.query('DROP TRIGGER IF EXISTS trg_proceso_categoria_lock ON preparacion.proceso_categoria');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.enforce_proceso_structural_lock() RESTRICT');

    await runner.query('DROP TRIGGER IF EXISTS trg_proceso_examen_state_freeze ON preparacion.proceso_examen');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.enforce_proceso_state_and_freezing() RESTRICT');

    await runner.query('DROP VIEW IF EXISTS preparacion.requisito_carga_universidad RESTRICT');

    await runner.query('DROP TABLE IF EXISTS preparacion.override_etapa RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.transicion_proceso RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.proceso_universidad RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.proceso_categoria RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.proceso_examen RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.categoria_pregunta RESTRICT');
  }
}
