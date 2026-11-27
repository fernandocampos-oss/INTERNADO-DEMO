import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateExpertSelectionTables1790035211000 implements MigrationInterface {
  name = 'CreateExpertSelectionTables1790035211000';

  async up(runner: QueryRunner): Promise<void> {
    // 1. Tabla seleccion_pregunta (reserva, confirmación e historial de liberación)
    await runner.query(`
      CREATE TABLE preparacion.seleccion_pregunta (
        id uuid CONSTRAINT pk_seleccion_pregunta PRIMARY KEY,
        proceso_id uuid NOT NULL,
        pregunta_id uuid NOT NULL,
        pregunta_version_id uuid NOT NULL,
        proceso_categoria_id uuid NOT NULL,
        proceso_experto_id uuid NOT NULL,
        estado text NOT NULL,
        reservada_at timestamptz NOT NULL DEFAULT now(),
        confirmada_at timestamptz NULL,
        liberada_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT fk_seleccion_pregunta_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_seleccion_pregunta_pregunta FOREIGN KEY (pregunta_id)
          REFERENCES preparacion.pregunta(id) ON DELETE RESTRICT,
        CONSTRAINT fk_seleccion_pregunta_version FOREIGN KEY (pregunta_version_id)
          REFERENCES preparacion.pregunta_version(id) ON DELETE RESTRICT,
        CONSTRAINT fk_seleccion_pregunta_categoria FOREIGN KEY (proceso_categoria_id)
          REFERENCES preparacion.proceso_categoria(id) ON DELETE RESTRICT,
        CONSTRAINT fk_seleccion_pregunta_experto FOREIGN KEY (proceso_experto_id)
          REFERENCES preparacion.proceso_experto(id) ON DELETE RESTRICT,
        CONSTRAINT ck_seleccion_pregunta_estado CHECK (estado IN ('RESERVADA', 'CONFIRMADA', 'LIBERADA')),
        CONSTRAINT ck_seleccion_pregunta_version CHECK (row_version > 0)
      )
    `);

    // 2. Partial Unique Indexes: una pregunta (y versión) puede tener a lo sumo una selección activa (RESERVADA o CONFIRMADA)
    await runner.query(`
      CREATE UNIQUE INDEX uq_seleccion_pregunta_activa 
      ON preparacion.seleccion_pregunta (proceso_id, pregunta_id) 
      WHERE (estado IN ('RESERVADA', 'CONFIRMADA'))
    `);

    await runner.query(`
      CREATE UNIQUE INDEX uq_seleccion_pregunta_version_activa 
      ON preparacion.seleccion_pregunta (proceso_id, pregunta_version_id) 
      WHERE (estado IN ('RESERVADA', 'CONFIRMADA'))
    `);

    // 3. Índices de rendimiento para consultas de cuotas, progreso y vistas de experto
    await runner.query(`
      CREATE INDEX ix_seleccion_pregunta_proceso_cat_estado 
      ON preparacion.seleccion_pregunta (proceso_id, proceso_categoria_id, estado)
    `);

    await runner.query(`
      CREATE INDEX ix_seleccion_pregunta_experto_estado 
      ON preparacion.seleccion_pregunta (proceso_experto_id, estado)
    `);

    await runner.query(`
      CREATE INDEX ix_seleccion_pregunta_version 
      ON preparacion.seleccion_pregunta (pregunta_version_id)
    `);

    // 4. Trigger de integridad al insertar: valida rol/asignación de experto, pertenencia de versión y estado inicial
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
        v_ec_hab boolean;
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
        SELECT pv.proceso_id, pv.pregunta_id, pv.proceso_categoria_id
        INTO v_pv_proc, v_pv_preg, v_pv_cat
        FROM preparacion.pregunta_version pv
        WHERE pv.id = NEW.pregunta_version_id;

        IF v_pv_proc IS NULL THEN
          RAISE EXCEPTION 'Question version does not exist' USING ERRCODE = '42501';
        END IF;
        IF v_pv_proc <> NEW.proceso_id OR v_pv_preg <> NEW.pregunta_id OR v_pv_cat <> NEW.proceso_categoria_id THEN
          RAISE EXCEPTION 'Question version attributes mismatch' USING ERRCODE = '42501';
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

    await runner.query(`
      CREATE TRIGGER trg_seleccion_pregunta_insert_check
      BEFORE INSERT ON preparacion.seleccion_pregunta
      FOR EACH ROW EXECUTE FUNCTION preparacion.validate_seleccion_pregunta_insert();
    `);

    // 5. Trigger de integridad al actualizar: transiciones atómicas válidas e inmutabilidad de campos clave
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.validate_seleccion_pregunta_update()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF OLD.estado = 'CONFIRMADA' THEN
          RAISE EXCEPTION 'Cannot mutate confirmed selection' USING ERRCODE = '42501';
        END IF;
        IF OLD.estado = 'LIBERADA' THEN
          RAISE EXCEPTION 'Cannot mutate liberated selection' USING ERRCODE = '42501';
        END IF;

        IF OLD.estado = 'RESERVADA' THEN
          IF NEW.estado NOT IN ('CONFIRMADA', 'LIBERADA') THEN
            RAISE EXCEPTION 'Invalid transition from RESERVADA to %', NEW.estado USING ERRCODE = '42501';
          END IF;
          IF NEW.estado = 'CONFIRMADA' THEN
            NEW.confirmada_at := COALESCE(NEW.confirmada_at, now());
          ELSIF NEW.estado = 'LIBERADA' THEN
            NEW.liberada_at := COALESCE(NEW.liberada_at, now());
          END IF;
        END IF;

        -- Inmutabilidad de referencias estructurales
        IF NEW.id <> OLD.id OR NEW.proceso_id <> OLD.proceso_id OR 
           NEW.pregunta_id <> OLD.pregunta_id OR NEW.pregunta_version_id <> OLD.pregunta_version_id OR
           NEW.proceso_categoria_id <> OLD.proceso_categoria_id OR NEW.proceso_experto_id <> OLD.proceso_experto_id OR
           NEW.reservada_at <> OLD.reservada_at THEN
          RAISE EXCEPTION 'Cannot modify structural references of selection' USING ERRCODE = '42501';
        END IF;

        NEW.row_version := OLD.row_version + 1;
        NEW.updated_at := now();
        RETURN NEW;
      END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER trg_seleccion_pregunta_update_check
      BEFORE UPDATE ON preparacion.seleccion_pregunta
      FOR EACH ROW EXECUTE FUNCTION preparacion.validate_seleccion_pregunta_update();
    `);

    // 6. Trigger anti-delete: previene borrado directo
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.prevent_seleccion_pregunta_delete()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Direct DELETE not allowed on seleccion_pregunta' USING ERRCODE = '42501';
      END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER trg_seleccion_pregunta_anti_delete
      BEFORE DELETE ON preparacion.seleccion_pregunta
      FOR EACH ROW EXECUTE FUNCTION preparacion.prevent_seleccion_pregunta_delete();
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    await runner.query('DROP TRIGGER IF EXISTS trg_seleccion_pregunta_anti_delete ON preparacion.seleccion_pregunta');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.prevent_seleccion_pregunta_delete() RESTRICT');

    await runner.query('DROP TRIGGER IF EXISTS trg_seleccion_pregunta_update_check ON preparacion.seleccion_pregunta');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.validate_seleccion_pregunta_update() RESTRICT');

    await runner.query('DROP TRIGGER IF EXISTS trg_seleccion_pregunta_insert_check ON preparacion.seleccion_pregunta');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.validate_seleccion_pregunta_insert() RESTRICT');

    await runner.query('DROP TABLE IF EXISTS preparacion.seleccion_pregunta RESTRICT');
  }
}
