import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateIdempotencyTables1790035209000 implements MigrationInterface {
  name = 'CreateIdempotencyTables1790035209000';

  async up(runner: QueryRunner): Promise<void> {
    // 1. Tabla registro_idempotencia
    await runner.query(`
      CREATE TABLE preparacion.registro_idempotencia (
        id uuid CONSTRAINT pk_registro_idempotencia PRIMARY KEY,
        actor_id uuid NOT NULL,
        operation text NOT NULL,
        idempotency_key text NOT NULL,
        fingerprint text NOT NULL,
        estado text NOT NULL,
        resource_id text,
        response_status integer,
        response_payload jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        completed_at timestamptz,
        expires_at timestamptz NOT NULL,
        CONSTRAINT fk_idempotencia_actor FOREIGN KEY (actor_id)
          REFERENCES preparacion.usuario_aplicacion(id) ON DELETE RESTRICT,
        CONSTRAINT ck_idempotencia_estado CHECK (estado IN ('IN_PROGRESS', 'COMPLETED', 'FAILED')),
        CONSTRAINT ck_idempotencia_key_len CHECK (length(trim(idempotency_key)) > 0 AND length(idempotency_key) <= 128),
        CONSTRAINT ck_idempotencia_fingerprint_len CHECK (length(trim(fingerprint)) > 0 AND length(fingerprint) <= 128)
      )
    `);

    // Unique index per actor, operation and idempotency key
    await runner.query(`
      CREATE UNIQUE INDEX uq_idempotencia_actor_op_key
        ON preparacion.registro_idempotencia (actor_id, operation, idempotency_key)
    `);

    // Indexes for queries and retention expiration
    await runner.query('CREATE INDEX ix_idempotencia_expires_at ON preparacion.registro_idempotencia (expires_at)');
    await runner.query('CREATE INDEX ix_idempotencia_created_at ON preparacion.registro_idempotencia (created_at)');
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    await runner.query('DROP TABLE IF EXISTS preparacion.registro_idempotencia RESTRICT');
  }
}
