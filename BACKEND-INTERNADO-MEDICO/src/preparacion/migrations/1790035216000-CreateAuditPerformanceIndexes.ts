import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';
import { migrationEnvironment } from '../config/migration-context';

export class CreateAuditPerformanceIndexes1790035216000 implements MigrationInterface {
  name = 'CreateAuditPerformanceIndexes1790035216000';

  async up(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'run');

    // 1. Keyset pagination index (ocurrido_at DESC, id DESC) for constant time cursor traversal
    await runner.query(`
      CREATE INDEX ix_auditoria_keyset
      ON preparacion.evento_auditoria (ocurrido_at DESC, id DESC)
    `);

    // 2. Request correlation index for instant lookup by HTTP request UUID
    await runner.query(`
      CREATE INDEX ix_auditoria_request_id
      ON preparacion.evento_auditoria (request_id)
    `);

    // 3. Action and date index for filtering by event action type chronologically
    await runner.query(`
      CREATE INDEX ix_auditoria_accion_fecha
      ON preparacion.evento_auditoria (accion, ocurrido_at DESC)
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await assertConnectedDatabaseTarget(runner, migrationEnvironment(runner), 'revert');

    await runner.query('DROP INDEX IF EXISTS preparacion.ix_auditoria_accion_fecha');
    await runner.query('DROP INDEX IF EXISTS preparacion.ix_auditoria_request_id');
    await runner.query('DROP INDEX IF EXISTS preparacion.ix_auditoria_keyset');
  }
}
