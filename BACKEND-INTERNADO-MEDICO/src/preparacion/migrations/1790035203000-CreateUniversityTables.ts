import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateUniversityTables1790035203000 implements MigrationInterface {
  name = 'CreateUniversityTables1790035203000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TABLE preparacion.universidad (
      id uuid CONSTRAINT pk_universidad PRIMARY KEY,
      codigo text NOT NULL CONSTRAINT uq_universidad_codigo UNIQUE,
      nombre text NOT NULL,
      habilitada boolean NOT NULL DEFAULT true,
      disabled_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      row_version bigint NOT NULL DEFAULT 1,
      CONSTRAINT ck_universidad_codigo CHECK (length(trim(codigo)) > 0),
      CONSTRAINT ck_universidad_version CHECK (row_version > 0)
    )`);
    await runner.query('CREATE INDEX ix_universidad_habilitada ON preparacion.universidad (habilitada)');

    await runner.query(`CREATE TABLE preparacion.usuario_universidad (
      usuario_id uuid CONSTRAINT pk_usuario_universidad PRIMARY KEY,
      universidad_id uuid NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_usuario_universidad_usuario FOREIGN KEY (usuario_id) REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
      CONSTRAINT fk_usuario_universidad_universidad FOREIGN KEY (universidad_id) REFERENCES preparacion.universidad(id) ON DELETE RESTRICT
    )`);
    await runner.query('CREATE INDEX ix_usuario_universidad_universidad ON preparacion.usuario_universidad (universidad_id)');
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');
    await runner.query('DROP TABLE preparacion.usuario_universidad RESTRICT');
    await runner.query('DROP TABLE preparacion.universidad RESTRICT');
  }
}
