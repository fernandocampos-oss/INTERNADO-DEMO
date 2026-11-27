import { MigrationExecutor, QueryRunner } from 'typeorm';
import { createPreparacionDataSource } from './data-source';
import { bindMigrationEnvironment } from './config/migration-context';
import { assertConnectedDatabaseTarget, assertSafeDatabaseTarget } from './config/database-safety';
import { CreatePreparacionSchema1790035200000 } from './migrations/1790035200000-CreatePreparacionSchema';

const bootstrapMarker = 'preparacion:migrations:bootstrap:v1';
type Command = 'status' | 'run' | 'revert';

async function schemaState(runner: QueryRunner): Promise<{ exists: boolean; managed: boolean; history: boolean }> {
  const rows = await runner.query(
    "SELECT obj_description(oid, 'pg_namespace') AS marker FROM pg_namespace WHERE nspname = 'preparacion'"
  );
  const history = await runner.query("SELECT to_regclass('preparacion.migrations') IS NOT NULL AS present");
  return { exists: rows.length > 0, managed: rows[0]?.marker === bootstrapMarker, history: history[0].present };
}

export async function executePreparationMigrations(command: Command, input: NodeJS.ProcessEnv = process.env): Promise<string[]> {
  const env = { ...input };
  assertSafeDatabaseTarget(env, command);
  const source = createPreparacionDataSource(env);
  let runner: QueryRunner | undefined;
  try {
    await source.initialize();
    runner = source.createQueryRunner();
    await runner.connect();
    await assertConnectedDatabaseTarget(runner, env, command);
    bindMigrationEnvironment(runner, env);
    await runner.startTransaction();
    await runner.query("SET LOCAL lock_timeout = '5s'");
    const root = new CreatePreparacionSchema1790035200000();
    if (command === 'status') {
      // TypeORM showMigrations creates its history table. Status must remain read-only.
      await runner.query('SET TRANSACTION READ ONLY');
      const state = await schemaState(runner);
      if (state.exists && !state.managed) throw new Error('Unmanaged preparation schema; explicit adoption required');
      const rows: { name: string }[] = state.history ? await runner.query('SELECT name FROM "preparacion"."migrations" ORDER BY id') : [];
      const result = source.migrations.map((migration) => `${rows.some((row) => row.name === migration.name) ? 'APPLIED' : 'PENDING'} ${migration.name}`);
      await runner.commitTransaction();
      return result;
    }

    // Same transaction/connection serializes bootstrap, history, up and rollback.
    await runner.query('SELECT pg_advisory_xact_lock(1790035200, 1)');
    const state = await schemaState(runner);
    if (state.exists && !state.managed) throw new Error('Unmanaged preparation schema; explicit adoption required');
    const executor = new MigrationExecutor(source, runner);
    executor.transaction = 'all';
    let result: string[];
    if (command === 'run') {
      if (!state.exists) {
        // TypeORM needs a schema before creating its technical history table.
        await root.up(runner);
        await runner.query(`COMMENT ON SCHEMA "preparacion" IS '${bootstrapMarker}'`);
      }
      const applied = await executor.executePendingMigrations();
      result = applied.map((migration) => `APPLIED ${migration.name}`);
    } else if (!state.exists) {
      result = ['NOTHING TO REVERT'];
    } else {
      if (!state.history) throw new Error('Managed schema without migration history; refusing rollback');
      const history = await executor.getExecutedMigrations();
      if (history.length === 0) throw new Error('Empty migration history; refusing schema removal');
      if (history[0].name === root.name) {
        if (history.length !== 1) throw new Error('Unexpected history; refusing bootstrap rollback');
        // TypeORM normally deletes its history row AFTER down. Remove the record first
        // through its executor, then its table, then the empty schema, atomically.
        executor.fake = true;
        await executor.undoLastMigration();
        await runner.query('DROP TABLE "preparacion"."migrations" RESTRICT');
        await root.down(runner, env);
      } else {
        await executor.undoLastMigration();
      }
      result = [`REVERTED ${history[0].name}`];
    }
    await runner.commitTransaction();
    return result;
  } catch (error) {
    if (runner?.isTransactionActive) await runner.rollbackTransaction();
    throw error;
  } finally {
    try {
      if (runner) await runner.release();
    } finally {
      if (source.isInitialized) await source.destroy();
    }
  }
}
