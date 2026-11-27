import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class HardenExpertSelectionIntegrity1790035212000 implements MigrationInterface {
  name = 'HardenExpertSelectionIntegrity1790035212000';

  async up(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'run');

    // Actualiza validate_seleccion_pregunta_insert para comprobar que pregunta_version
    // pertenece al lote_vigente_id de una universidad participante con estado ACEPTADO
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

        -- Hardening: comprobar que la versión pertenezca al lote vigente aceptado de la universidad en el proceso
        SELECT pu.lote_vigente_id, li.estado
        INTO v_pu_lote, v_li_estado
        FROM preparacion.lote_importacion li
        JOIN preparacion.proceso_universidad pu 
          ON pu.lote_vigente_id = li.id AND pu.proceso_id = NEW.proceso_id AND pu.habilitada = true
        WHERE li.id = v_pv_lote;

        IF v_pu_lote IS NULL OR v_li_estado <> 'ACEPTADO' THEN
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

    // Restaurar a la definición previa de la Migración 12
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
}
