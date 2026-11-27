import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class RefactorQuestionUploadToPerCategory1790035213000 implements MigrationInterface {
  name = 'RefactorQuestionUploadToPerCategory1790035213000';

  async up(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'run');

    // 1. Crear tabla preparacion.proceso_universidad_categoria
    await runner.query(`
      CREATE TABLE preparacion.proceso_universidad_categoria (
        id uuid CONSTRAINT pk_proceso_universidad_categoria PRIMARY KEY,
        proceso_id uuid NOT NULL,
        universidad_id uuid NOT NULL,
        proceso_universidad_id uuid NOT NULL,
        proceso_categoria_id uuid NOT NULL,
        lote_vigente_id uuid,
        estado text NOT NULL DEFAULT 'PENDIENTE',
        habilitada boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT fk_proceso_uni_cat_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_proceso_uni_cat_uni FOREIGN KEY (universidad_id)
          REFERENCES preparacion.universidad(id) ON DELETE RESTRICT,
        CONSTRAINT fk_proceso_uni_cat_proceso_uni FOREIGN KEY (proceso_universidad_id)
          REFERENCES preparacion.proceso_universidad(id) ON DELETE RESTRICT,
        CONSTRAINT fk_proceso_uni_cat_proceso_cat FOREIGN KEY (proceso_categoria_id)
          REFERENCES preparacion.proceso_categoria(id) ON DELETE RESTRICT,
        CONSTRAINT fk_proceso_uni_cat_lote_vigente FOREIGN KEY (lote_vigente_id)
          REFERENCES preparacion.lote_importacion(id) ON DELETE RESTRICT,
        CONSTRAINT uq_proceso_uni_cat UNIQUE (proceso_universidad_id, proceso_categoria_id),
        CONSTRAINT ck_proceso_uni_cat_estado CHECK (estado IN ('PENDIENTE', 'CARGADO')),
        CONSTRAINT ck_proceso_uni_cat_version CHECK (row_version > 0)
      )
    `);

    await runner.query('CREATE INDEX ix_proceso_uni_cat_proceso ON preparacion.proceso_universidad_categoria (proceso_id)');
    await runner.query('CREATE INDEX ix_proceso_uni_cat_uni ON preparacion.proceso_universidad_categoria (universidad_id)');
    await runner.query('CREATE INDEX ix_proceso_uni_cat_proceso_uni ON preparacion.proceso_universidad_categoria (proceso_universidad_id)');
    await runner.query('CREATE INDEX ix_proceso_uni_cat_proceso_cat ON preparacion.proceso_universidad_categoria (proceso_categoria_id)');
    await runner.query('CREATE INDEX ix_proceso_uni_cat_lote_vigente ON preparacion.proceso_universidad_categoria (lote_vigente_id)');

    // 2. Modificar preparacion.lote_importacion para asociar a proceso_categoria
    await runner.query(`
      ALTER TABLE preparacion.lote_importacion
      ADD COLUMN proceso_categoria_id uuid NOT NULL
    `);

    await runner.query(`
      ALTER TABLE preparacion.lote_importacion
      ADD CONSTRAINT fk_lote_proceso_cat FOREIGN KEY (proceso_categoria_id)
        REFERENCES preparacion.proceso_categoria(id) ON DELETE RESTRICT
    `);

    await runner.query('DROP INDEX IF EXISTS preparacion.uq_lote_participacion_version');

    await runner.query(`
      CREATE UNIQUE INDEX uq_lote_participacion_categoria_version
        ON preparacion.lote_importacion (proceso_universidad_id, proceso_categoria_id, numero_version)
        WHERE numero_version IS NOT NULL
    `);

    await runner.query('CREATE INDEX ix_lote_proceso_cat ON preparacion.lote_importacion (proceso_categoria_id)');

    // 3. Modificar preparacion.solicitud_correccion para asociar a proceso_categoria
    await runner.query(`
      ALTER TABLE preparacion.solicitud_correccion
      ADD COLUMN proceso_categoria_id uuid NOT NULL
    `);

    await runner.query(`
      ALTER TABLE preparacion.solicitud_correccion
      ADD CONSTRAINT fk_solicitud_proceso_cat FOREIGN KEY (proceso_categoria_id)
        REFERENCES preparacion.proceso_categoria(id) ON DELETE RESTRICT
    `);

    await runner.query('DROP INDEX IF EXISTS preparacion.uq_solicitud_correccion_activa');

    await runner.query(`
      CREATE UNIQUE INDEX uq_solicitud_correccion_activa
        ON preparacion.solicitud_correccion (proceso_universidad_id, proceso_categoria_id)
        WHERE estado IN ('PENDIENTE', 'APROBADA')
    `);

    await runner.query('CREATE INDEX ix_solicitud_correccion_proceso_cat ON preparacion.solicitud_correccion (proceso_categoria_id)');

    // 4. Poblar combinaciones existentes en preparacion.proceso_universidad_categoria
    await runner.query(`
      INSERT INTO preparacion.proceso_universidad_categoria (
        id, proceso_id, universidad_id, proceso_universidad_id, proceso_categoria_id, estado, habilitada, created_at, updated_at, row_version
      )
      SELECT 
        gen_random_uuid(),
        pu.proceso_id,
        pu.universidad_id,
        pu.id,
        pc.id,
        'PENDIENTE',
        true,
        now(),
        now(),
        1
      FROM preparacion.proceso_universidad pu
      JOIN preparacion.proceso_categoria pc ON pc.proceso_id = pu.proceso_id
      WHERE pu.habilitada = true AND pc.habilitada = true
      ON CONFLICT (proceso_universidad_id, proceso_categoria_id) DO NOTHING
    `);

    // 5. Retirar lote_vigente_id de preparacion.proceso_universidad
    await runner.query('ALTER TABLE preparacion.proceso_universidad DROP CONSTRAINT IF EXISTS fk_proceso_universidad_lote_vigente');
    await runner.query('DROP INDEX IF EXISTS preparacion.ix_proceso_universidad_lote_vigente');
    await runner.query('ALTER TABLE preparacion.proceso_universidad DROP COLUMN IF EXISTS lote_vigente_id');

    // 6. Actualizar trigger validate_seleccion_pregunta_insert para validar contra proceso_universidad_categoria.lote_vigente_id
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.validate_seleccion_pregunta_insert()
      RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        v_pe_proc uuid;
        v_pe_hab boolean;
        v_u_hab boolean;
        v_pv_proc uuid;
        v_pv_preg uuid;
        v_pv_cat uuid;
        v_pv_lote uuid;
        v_ec_hab boolean;
        v_puc_lote uuid;
        v_li_estado text;
      BEGIN
        IF NEW.estado <> 'RESERVADA' THEN
          RAISE EXCEPTION 'Initial selection must have estado RESERVADA' USING ERRCODE = '42501';
        END IF;

        -- Validar proceso_experto
        SELECT pe.proceso_id, pe.habilitado, u.habilitado 
        INTO v_pe_proc, v_pe_hab, v_u_hab
        FROM preparacion.proceso_experto pe
        JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
        WHERE pe.id = NEW.proceso_experto_id;

        IF v_pe_proc IS NULL THEN
          RAISE EXCEPTION 'Expert assignment does not exist' USING ERRCODE = '42501';
        END IF;
        IF v_pe_proc <> NEW.proceso_id THEN
          RAISE EXCEPTION 'Expert assignment process mismatch' USING ERRCODE = '42501';
        END IF;
        IF NOT v_pe_hab OR NOT v_u_hab THEN
          RAISE EXCEPTION 'Expert is disabled' USING ERRCODE = '42501';
        END IF;

        -- Validar pregunta_version
        SELECT pv.proceso_id, pv.pregunta_id, pv.proceso_categoria_id, pv.lote_id
        INTO v_pv_proc, v_pv_preg, v_pv_cat, v_pv_lote
        FROM preparacion.pregunta_version pv
        WHERE pv.id = NEW.pregunta_version_id;

        IF v_pv_proc IS NULL THEN
          RAISE EXCEPTION 'Question version does not exist' USING ERRCODE = '42501';
        END IF;
        IF v_pv_proc <> NEW.proceso_id OR v_pv_preg <> NEW.pregunta_id OR v_pv_cat <> NEW.proceso_categoria_id THEN
          RAISE EXCEPTION 'Question version attributes mismatch' USING ERRCODE = '42501';
        END IF;

        -- Hardening: comprobar que la versión pertenezca al lote vigente aceptado de la universidad para esta categoría
        SELECT puc.lote_vigente_id, li.estado
        INTO v_puc_lote, v_li_estado
        FROM preparacion.lote_importacion li
        JOIN preparacion.proceso_universidad_categoria puc 
          ON puc.lote_vigente_id = li.id 
         AND puc.proceso_id = NEW.proceso_id 
         AND puc.proceso_categoria_id = NEW.proceso_categoria_id 
         AND puc.habilitada = true
        WHERE li.id = v_pv_lote;

        IF v_puc_lote IS NULL OR v_li_estado <> 'ACEPTADO' THEN
          RAISE EXCEPTION 'Question version does not belong to active accepted batch in this process' USING ERRCODE = '42501';
        END IF;

        -- Validar asignación de categoría al experto
        SELECT ec.habilitado INTO v_ec_hab
        FROM preparacion.experto_categoria ec
        WHERE ec.proceso_experto_id = NEW.proceso_experto_id
          AND ec.proceso_categoria_id = NEW.proceso_categoria_id;

        IF v_ec_hab IS NULL OR NOT v_ec_hab THEN
          RAISE EXCEPTION 'Expert is not authorized for this category' USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    // 1. Restaurar trigger validate_seleccion_pregunta_insert a la versión de 1790035212000
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.validate_seleccion_pregunta_insert()
      RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        v_pe_proc uuid;
        v_pe_hab boolean;
        v_u_hab boolean;
        v_pv_proc uuid;
        v_pv_preg uuid;
        v_pv_cat uuid;
        v_pv_lote uuid;
        v_ec_hab boolean;
        v_pu_lote uuid;
        v_li_estado text;
      BEGIN
        IF NEW.estado <> 'RESERVADA' THEN
          RAISE EXCEPTION 'Initial selection must have estado RESERVADA' USING ERRCODE = '42501';
        END IF;

        SELECT pe.proceso_id, pe.habilitado, u.habilitado 
        INTO v_pe_proc, v_pe_hab, v_u_hab
        FROM preparacion.proceso_experto pe
        JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
        WHERE pe.id = NEW.proceso_experto_id;

        IF v_pe_proc IS NULL THEN
          RAISE EXCEPTION 'Expert assignment does not exist' USING ERRCODE = '42501';
        END IF;
        IF v_pe_proc <> NEW.proceso_id THEN
          RAISE EXCEPTION 'Expert assignment process mismatch' USING ERRCODE = '42501';
        END IF;
        IF NOT v_pe_hab OR NOT v_u_hab THEN
          RAISE EXCEPTION 'Expert is disabled' USING ERRCODE = '42501';
        END IF;

        SELECT pv.proceso_id, pv.pregunta_id, pv.proceso_categoria_id, pv.lote_id
        INTO v_pv_proc, v_pv_preg, v_pv_cat, v_pv_lote
        FROM preparacion.pregunta_version pv
        WHERE pv.id = NEW.pregunta_version_id;

        IF v_pv_proc IS NULL THEN
          RAISE EXCEPTION 'Question version does not exist' USING ERRCODE = '42501';
        END IF;
        IF v_pv_proc <> NEW.proceso_id OR v_pv_preg <> NEW.pregunta_id OR v_pv_cat <> NEW.proceso_categoria_id THEN
          RAISE EXCEPTION 'Question version attributes mismatch' USING ERRCODE = '42501';
        END IF;

        SELECT pu.lote_vigente_id, li.estado
        INTO v_pu_lote, v_li_estado
        FROM preparacion.lote_importacion li
        JOIN preparacion.proceso_universidad pu 
          ON pu.lote_vigente_id = li.id AND pu.proceso_id = NEW.proceso_id AND pu.habilitada = true
        WHERE li.id = v_pv_lote;

        IF v_pu_lote IS NULL OR v_li_estado <> 'ACEPTADO' THEN
          RAISE EXCEPTION 'Question version does not belong to active accepted batch in this process' USING ERRCODE = '42501';
        END IF;

        SELECT ec.habilitado INTO v_ec_hab
        FROM preparacion.experto_categoria ec
        WHERE ec.proceso_experto_id = NEW.proceso_experto_id
          AND ec.proceso_categoria_id = NEW.proceso_categoria_id;

        IF v_ec_hab IS NULL OR NOT v_ec_hab THEN
          RAISE EXCEPTION 'Expert is not authorized for this category' USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
      END;
      $$;
    `);

    // 2. Restaurar columna lote_vigente_id en preparacion.proceso_universidad
    await runner.query(`
      ALTER TABLE preparacion.proceso_universidad
      ADD COLUMN lote_vigente_id uuid
    `);
    await runner.query(`
      ALTER TABLE preparacion.proceso_universidad
      ADD CONSTRAINT fk_proceso_universidad_lote_vigente FOREIGN KEY (lote_vigente_id)
        REFERENCES preparacion.lote_importacion(id) ON DELETE RESTRICT
    `);
    await runner.query('CREATE INDEX ix_proceso_universidad_lote_vigente ON preparacion.proceso_universidad (lote_vigente_id)');

    // 3. Revertir solicitud_correccion
    await runner.query('DROP INDEX IF EXISTS preparacion.ix_solicitud_correccion_proceso_cat');
    await runner.query('DROP INDEX IF EXISTS preparacion.uq_solicitud_correccion_activa');
    await runner.query(`
      WITH ranked_sol AS (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY proceso_universidad_id ORDER BY created_at DESC) as rnk
        FROM preparacion.solicitud_correccion
        WHERE estado IN ('PENDIENTE', 'APROBADA')
      )
      UPDATE preparacion.solicitud_correccion sc
      SET estado = 'RECHAZADA'
      FROM ranked_sol
      WHERE sc.id = ranked_sol.id AND ranked_sol.rnk > 1
    `);
    await runner.query(`
      CREATE UNIQUE INDEX uq_solicitud_correccion_activa
        ON preparacion.solicitud_correccion (proceso_universidad_id)
        WHERE estado IN ('PENDIENTE', 'APROBADA')
    `);
    await runner.query('ALTER TABLE preparacion.solicitud_correccion DROP CONSTRAINT IF EXISTS fk_solicitud_proceso_cat');
    await runner.query('ALTER TABLE preparacion.solicitud_correccion DROP COLUMN IF EXISTS proceso_categoria_id');

    // 4. Revertir lote_importacion
    await runner.query('DROP INDEX IF EXISTS preparacion.ix_lote_proceso_cat');
    await runner.query('DROP INDEX IF EXISTS preparacion.uq_lote_participacion_categoria_version');
    await runner.query(`
      WITH ranked_lotes AS (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY proceso_universidad_id ORDER BY created_at, id) as new_ver
        FROM preparacion.lote_importacion
        WHERE numero_version IS NOT NULL
      )
      UPDATE preparacion.lote_importacion li
      SET numero_version = ranked_lotes.new_ver
      FROM ranked_lotes
      WHERE li.id = ranked_lotes.id
    `);
    await runner.query(`
      CREATE UNIQUE INDEX uq_lote_participacion_version
        ON preparacion.lote_importacion (proceso_universidad_id, numero_version)
        WHERE numero_version IS NOT NULL
    `);
    await runner.query('ALTER TABLE preparacion.lote_importacion DROP CONSTRAINT IF EXISTS fk_lote_proceso_cat');
    await runner.query('ALTER TABLE preparacion.lote_importacion DROP COLUMN IF EXISTS proceso_categoria_id');

    // 5. Eliminar tabla proceso_universidad_categoria
    await runner.query('DROP TABLE IF EXISTS preparacion.proceso_universidad_categoria RESTRICT');
  }
}
