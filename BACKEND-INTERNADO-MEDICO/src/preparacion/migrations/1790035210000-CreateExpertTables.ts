import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateExpertTables1790035210000 implements MigrationInterface {
  name = 'CreateExpertTables1790035210000';

  async up(runner: QueryRunner): Promise<void> {
    // 1. Tabla proceso_experto (asignación de usuarios con rol EXPERTO a un proceso)
    await runner.query(`
      CREATE TABLE preparacion.proceso_experto (
        id uuid CONSTRAINT pk_proceso_experto PRIMARY KEY,
        proceso_id uuid NOT NULL,
        usuario_id uuid NOT NULL,
        habilitado boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT fk_proceso_experto_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_proceso_experto_usuario FOREIGN KEY (usuario_id)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT uq_proceso_experto_proceso_usuario UNIQUE (proceso_id, usuario_id),
        CONSTRAINT uq_proceso_experto_id_proceso UNIQUE (id, proceso_id),
        CONSTRAINT ck_proceso_experto_version CHECK (row_version > 0)
      )
    `);

    await runner.query('CREATE INDEX ix_proceso_experto_proceso ON preparacion.proceso_experto (proceso_id)');
    await runner.query('CREATE INDEX ix_proceso_experto_usuario ON preparacion.proceso_experto (usuario_id)');
    await runner.query('CREATE INDEX ix_proceso_experto_habilitado ON preparacion.proceso_experto (habilitado)');

    // 2. Trigger para validar que el usuario asignado tenga rol EXPERTO y esté habilitado
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.validate_proceso_experto_user()
      RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        v_rol text;
        v_hab boolean;
      BEGIN
        SELECT rol_codigo, habilitado INTO v_rol, v_hab
        FROM preparacion.usuario_aplicacion
        WHERE id = NEW.usuario_id;

        IF v_rol IS NULL THEN
          RAISE EXCEPTION 'User does not exist' USING ERRCODE = '42501';
        END IF;
        IF v_rol <> 'EXPERTO' THEN
          RAISE EXCEPTION 'User must have role EXPERTO to be assigned to a process' USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER trg_proceso_experto_user_check
      BEFORE INSERT OR UPDATE OF usuario_id ON preparacion.proceso_experto
      FOR EACH ROW EXECUTE FUNCTION preparacion.validate_proceso_experto_user();
    `);

    // 3. Tabla experto_categoria (asignación de categorías por experto en el proceso; sin cuota individual, cuota compartida)
    await runner.query(`
      CREATE TABLE preparacion.experto_categoria (
        id uuid CONSTRAINT pk_experto_categoria PRIMARY KEY,
        proceso_id uuid NOT NULL,
        proceso_experto_id uuid NOT NULL,
        proceso_categoria_id uuid NOT NULL,
        habilitado boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT fk_experto_categoria_proceso FOREIGN KEY (proceso_id)
          REFERENCES preparacion.proceso_examen(id) ON DELETE RESTRICT,
        CONSTRAINT fk_experto_categoria_proceso_experto FOREIGN KEY (proceso_experto_id)
          REFERENCES preparacion.proceso_experto(id) ON DELETE RESTRICT,
        CONSTRAINT fk_experto_categoria_proceso_cat FOREIGN KEY (proceso_categoria_id)
          REFERENCES preparacion.proceso_categoria(id) ON DELETE RESTRICT,
        CONSTRAINT uq_experto_categoria_experto_cat UNIQUE (proceso_experto_id, proceso_categoria_id),
        CONSTRAINT ck_experto_categoria_version CHECK (row_version > 0)
      )
    `);

    await runner.query('CREATE INDEX ix_experto_categoria_proceso ON preparacion.experto_categoria (proceso_id)');
    await runner.query('CREATE INDEX ix_experto_categoria_experto ON preparacion.experto_categoria (proceso_experto_id)');
    await runner.query('CREATE INDEX ix_experto_categoria_categoria ON preparacion.experto_categoria (proceso_categoria_id)');
    await runner.query('CREATE INDEX ix_experto_categoria_habilitado ON preparacion.experto_categoria (habilitado)');

    // 4. Trigger de coherencia de proceso entre experto, categoría y proceso
    await runner.query(`
      CREATE OR REPLACE FUNCTION preparacion.validate_experto_categoria_process()
      RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        v_pe_proc uuid;
        v_pc_proc uuid;
      BEGIN
        SELECT proceso_id INTO v_pe_proc FROM preparacion.proceso_experto WHERE id = NEW.proceso_experto_id;
        SELECT proceso_id INTO v_pc_proc FROM preparacion.proceso_categoria WHERE id = NEW.proceso_categoria_id;

        IF v_pe_proc IS NULL OR v_pc_proc IS NULL OR v_pe_proc <> NEW.proceso_id OR v_pc_proc <> NEW.proceso_id THEN
          RAISE EXCEPTION 'Category and expert must belong to the same process' USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER trg_experto_categoria_process_check
      BEFORE INSERT OR UPDATE OF proceso_id, proceso_experto_id, proceso_categoria_id ON preparacion.experto_categoria
      FOR EACH ROW EXECUTE FUNCTION preparacion.validate_experto_categoria_process();
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    await runner.query('DROP TRIGGER IF EXISTS trg_experto_categoria_process_check ON preparacion.experto_categoria');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.validate_experto_categoria_process() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.experto_categoria RESTRICT');

    await runner.query('DROP TRIGGER IF EXISTS trg_proceso_experto_user_check ON preparacion.proceso_experto');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.validate_proceso_experto_user() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.proceso_experto RESTRICT');
  }
}
