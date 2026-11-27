import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateIdentityTables1790035201000 implements MigrationInterface {
  name = 'CreateIdentityTables1790035201000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TABLE preparacion.rol (
      codigo text CONSTRAINT pk_rol PRIMARY KEY,
      descripcion text NOT NULL,
      CONSTRAINT ck_rol_codigo CHECK (codigo IN ('SUPERADMIN','ADMIN','UNIVERSIDAD','EXPERTO'))
    )`);
    await runner.query(`CREATE TABLE preparacion.usuario_aplicacion (
      id uuid CONSTRAINT pk_usuario_aplicacion PRIMARY KEY,
      dni varchar(8) NOT NULL CONSTRAINT uq_usuario_dni UNIQUE,
      nombres text NOT NULL, apellidos text NOT NULL,
      rol_codigo text NOT NULL,
      habilitado boolean NOT NULL DEFAULT true,
      cargo text, telefono text, correo_institucional text, disabled_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      row_version bigint NOT NULL DEFAULT 1,
      CONSTRAINT fk_usuario_rol FOREIGN KEY (rol_codigo) REFERENCES preparacion.rol(codigo) ON DELETE RESTRICT,
      CONSTRAINT ck_usuario_dni CHECK (dni ~ '^[0-9]{8}$'),
      CONSTRAINT ck_usuario_version CHECK (row_version > 0)
    )`);
    await runner.query('CREATE INDEX ix_usuario_rol_habilitado ON preparacion.usuario_aplicacion (rol_codigo, habilitado)');
    await runner.query(`CREATE TABLE preparacion.identidad_usuario (
      id uuid CONSTRAINT pk_identidad_usuario PRIMARY KEY,
      usuario_id uuid NOT NULL CONSTRAINT uq_identidad_usuario UNIQUE,
      password_hash text NOT NULL,
      must_change_password boolean NOT NULL DEFAULT true,
      credential_version bigint NOT NULL DEFAULT 1,
      temporary_expires_at timestamptz, password_changed_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      row_version bigint NOT NULL DEFAULT 1,
      CONSTRAINT fk_identidad_usuario FOREIGN KEY (usuario_id) REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
      CONSTRAINT ck_identidad_hash CHECK (length(password_hash) > 0),
      CONSTRAINT ck_identidad_credential_version CHECK (credential_version > 0),
      CONSTRAINT ck_identidad_row_version CHECK (row_version > 0)
    )`);
    await runner.query(`CREATE TABLE preparacion.sesion_usuario (
      id uuid CONSTRAINT pk_sesion_usuario PRIMARY KEY,
      usuario_id uuid NOT NULL,
      token_digest bytea NOT NULL CONSTRAINT uq_sesion_digest UNIQUE,
      tipo text NOT NULL,
      credential_version bigint NOT NULL,
      expires_at timestamptz NOT NULL, revoked_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_sesion_usuario FOREIGN KEY (usuario_id) REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
      CONSTRAINT ck_sesion_tipo CHECK (tipo IN ('NORMAL','CAMBIO_PASSWORD')),
      CONSTRAINT ck_sesion_digest CHECK (octet_length(token_digest) > 0),
      CONSTRAINT ck_sesion_credential_version CHECK (credential_version > 0)
    )`);
    await runner.query('CREATE INDEX ix_sesion_usuario ON preparacion.sesion_usuario (usuario_id)');
    await runner.query('CREATE INDEX ix_sesion_expiracion ON preparacion.sesion_usuario (expires_at)');
    await runner.query(`INSERT INTO preparacion.rol(codigo, descripcion) VALUES
      ('SUPERADMIN','Superadministrador'), ('ADMIN','Administrador'),
      ('UNIVERSIDAD','Usuario de universidad'), ('EXPERTO','Miembro del Comité Ad Hoc')`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');
    for (const table of ['sesion_usuario', 'identidad_usuario', 'usuario_aplicacion', 'rol']) {
      await runner.query(`DROP TABLE preparacion.${table} RESTRICT`);
    }
  }
}
