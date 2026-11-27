import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateContentTables1790035204000 implements MigrationInterface {
  name = 'CreateContentTables1790035204000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE preparacion.contenido_funcional (
        id uuid CONSTRAINT pk_contenido_funcional PRIMARY KEY,
        codigo text NOT NULL CONSTRAINT uq_contenido_funcional_codigo UNIQUE,
        tipo text NOT NULL,
        nombre text NOT NULL,
        habilitado boolean NOT NULL DEFAULT true,
        disabled_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        row_version bigint NOT NULL DEFAULT 1,
        CONSTRAINT ck_contenido_funcional_codigo CHECK (length(trim(codigo)) > 0 AND length(codigo) <= 64),
        CONSTRAINT ck_contenido_funcional_tipo CHECK (tipo IN ('DECLARACION', 'INSTRUCCIONES', 'INFORMATIVO')),
        CONSTRAINT ck_contenido_funcional_nombre CHECK (length(trim(nombre)) > 0 AND length(nombre) <= 255),
        CONSTRAINT ck_contenido_funcional_version CHECK (row_version > 0)
      )
    `);
    await runner.query('CREATE INDEX ix_contenido_funcional_habilitado ON preparacion.contenido_funcional (habilitado)');
    await runner.query('CREATE INDEX ix_contenido_funcional_tipo ON preparacion.contenido_funcional (tipo)');

    await runner.query(`
      CREATE TABLE preparacion.contenido_version (
        id uuid CONSTRAINT pk_contenido_version PRIMARY KEY,
        contenido_id uuid NOT NULL,
        numero integer NOT NULL,
        texto text NOT NULL,
        texto_digest bytea NOT NULL,
        autor_id uuid NOT NULL,
        publicada_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_contenido_version_contenido FOREIGN KEY (contenido_id)
          REFERENCES preparacion.contenido_funcional(id) ON DELETE RESTRICT,
        CONSTRAINT fk_contenido_version_autor FOREIGN KEY (autor_id)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT uq_contenido_version_numero UNIQUE (contenido_id, numero),
        CONSTRAINT ck_contenido_version_numero CHECK (numero > 0),
        CONSTRAINT ck_contenido_version_texto CHECK (length(trim(texto)) > 0),
        CONSTRAINT ck_contenido_version_digest CHECK (octet_length(texto_digest) = 32)
      )
    `);

    await runner.query('CREATE INDEX ix_contenido_version_contenido_numero ON preparacion.contenido_version (contenido_id, numero DESC)');
    await runner.query('CREATE INDEX ix_contenido_version_autor ON preparacion.contenido_version (autor_id)');

    await runner.query(`
      CREATE FUNCTION preparacion.reject_contenido_version_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Content versions are immutable' USING ERRCODE = '42501'; END;
      $$;
    `);

    await runner.query(`
      CREATE TRIGGER contenido_version_no_update_delete
      BEFORE UPDATE OR DELETE ON preparacion.contenido_version
      FOR EACH ROW EXECUTE FUNCTION preparacion.reject_contenido_version_mutation();
    `);

    await runner.query(`
      CREATE TRIGGER contenido_version_no_truncate
      BEFORE TRUNCATE ON preparacion.contenido_version
      FOR EACH STATEMENT EXECUTE FUNCTION preparacion.reject_contenido_version_mutation();
    `);

    await runner.query('REVOKE UPDATE, DELETE, TRUNCATE ON preparacion.contenido_version FROM PUBLIC');
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');
    await runner.query('DROP TRIGGER IF EXISTS contenido_version_no_update_delete ON preparacion.contenido_version');
    await runner.query('DROP TRIGGER IF EXISTS contenido_version_no_truncate ON preparacion.contenido_version');
    await runner.query('DROP FUNCTION IF EXISTS preparacion.reject_contenido_version_mutation() RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.contenido_version RESTRICT');
    await runner.query('DROP TABLE IF EXISTS preparacion.contenido_funcional RESTRICT');
  }
}
