import { randomUUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';

export type IdempotencyKey = string;

export interface CommandIdentity {
  actorId: string;
  operation: string;
  key: IdempotencyKey;
  // Cryptographic digest of request parameters/file bytes.
  // Never exposes low-entropy secrets, solutions, or plaintext questions.
  fingerprint: string;
}

export type IdempotencyResult =
  | { status: 'NEW' }
  | { status: 'IN_PROGRESS' }
  | {
      status: 'REPLAY';
      resourceId: string | null;
      responseStatus: number;
      responsePayload: any;
    }
  | { status: 'CONFLICT' };

// Store resource references and safe response metadata; never passwords, solutions or sensitive question plaintext.
export interface IdempotencyStore {
  claim(identity: CommandIdentity, manager?: EntityManager): Promise<IdempotencyResult>;
  complete(
    identity: CommandIdentity,
    resourceId: string | null,
    responseStatus: number,
    responsePayload: any,
    manager?: EntityManager,
  ): Promise<void>;
}

export class PostgresIdempotencyStore implements IdempotencyStore {
  constructor(private readonly dataSource?: DataSource) {}

  async claim(identity: CommandIdentity, manager?: EntityManager): Promise<IdempotencyResult> {
    const mgr = manager || this.dataSource?.manager;
    if (!mgr) {
      throw new Error('EntityManager or DataSource required for PostgresIdempotencyStore');
    }
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours retention
    const id = randomUUID();

    // Atomic claim with ON CONFLICT DO NOTHING to prevent transaction abort on concurrency
    const insertRows = await mgr.query(
      `INSERT INTO preparacion.registro_idempotencia (
        id, actor_id, operation, idempotency_key, fingerprint, estado, created_at, expires_at
      ) VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', $6, $7)
      ON CONFLICT (actor_id, operation, idempotency_key) DO NOTHING
      RETURNING id, estado, fingerprint`,
      [id, identity.actorId, identity.operation, identity.key, identity.fingerprint, now, expiresAt],
    );

    if (insertRows && insertRows.length > 0) {
      return { status: 'NEW' };
    }

    // Row already exists: lock and inspect state
    const existingRows = await mgr.query(
      `SELECT id, estado, fingerprint, resource_id AS "resourceId",
              response_status AS "responseStatus", response_payload AS "responsePayload",
              expires_at AS "expiresAt"
       FROM preparacion.registro_idempotencia
       WHERE actor_id = $1 AND operation = $2 AND idempotency_key = $3
       FOR UPDATE`,
      [identity.actorId, identity.operation, identity.key],
    );

    if (!existingRows || existingRows.length === 0) {
      // In case the concurrent inserting transaction rolled back:
      await mgr.query(
        `INSERT INTO preparacion.registro_idempotencia (
          id, actor_id, operation, idempotency_key, fingerprint, estado, created_at, expires_at
        ) VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', $6, $7)`,
        [id, identity.actorId, identity.operation, identity.key, identity.fingerprint, now, expiresAt],
      );
      return { status: 'NEW' };
    }

    const existing = existingRows[0];

    // Check fingerprint mismatch
    if (existing.fingerprint !== identity.fingerprint) {
      return { status: 'CONFLICT' };
    }

    if (existing.estado === 'COMPLETED') {
      return {
        status: 'REPLAY',
        resourceId: existing.resourceId,
        responseStatus: existing.responseStatus || 200,
        responsePayload: existing.responsePayload,
      };
    }

    return { status: 'IN_PROGRESS' };
  }

  async complete(
    identity: CommandIdentity,
    resourceId: string | null,
    responseStatus: number,
    responsePayload: any,
    manager?: EntityManager,
  ): Promise<void> {
    const mgr = manager || this.dataSource?.manager;
    if (!mgr) {
      throw new Error('EntityManager or DataSource required for PostgresIdempotencyStore');
    }
    const now = new Date();
    await mgr.query(
      `UPDATE preparacion.registro_idempotencia
       SET estado = 'COMPLETED',
           resource_id = $1,
           response_status = $2,
           response_payload = $3,
           completed_at = $4
       WHERE actor_id = $5 AND operation = $6 AND idempotency_key = $7`,
      [
        resourceId,
        responseStatus,
        responsePayload ? JSON.stringify(responsePayload) : null,
        now,
        identity.actorId,
        identity.operation,
        identity.key,
      ],
    );
  }
}
