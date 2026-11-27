import type { QueryRunner } from 'typeorm';
import { PreparacionDatabaseConfig, readPreparacionDatabaseConfig } from './database.config';

export type DatabaseOperation = 'status' | 'run' | 'revert' | 'test';

// Deployment up is not a destructive test operation. It needs separate opt-in.
export function assertSafeDatabaseTarget(env: NodeJS.ProcessEnv, operation: DatabaseOperation): PreparacionDatabaseConfig {
  const config = readPreparacionDatabaseConfig(env);
  const environment = env.NODE_ENV;
  if (!['test', 'development', 'qa', 'production'].includes(environment ?? '')) {
    throw new Error('Database safety: NODE_ENV must be explicit');
  }
  if (!['status', 'run', 'revert', 'test'].includes(operation)) {
    throw new Error('Database safety: unknown operation');
  }

  const expected = [
    ['PREPARACION_DB_EXPECTED_HOST', config.host],
    ['PREPARACION_DB_EXPECTED_PORT', String(config.port)],
    ['PREPARACION_DB_EXPECTED_NAME', config.database],
    ['PREPARACION_DB_EXPECTED_USER', config.username],
    ['PREPARACION_DB_EXPECTED_SCHEMA', config.schema],
  ];
  for (const [key, value] of expected) {
    if (!env[key] || env[key] !== value) {
      throw new Error(`Database safety: explicit target mismatch or missing ${key}`);
    }
  }
  // Reject connection strings, multiple hosts and libpq options in the host field.
  if (!/^[a-zA-Z0-9.-]+$/.test(config.host) || !/^[a-zA-Z0-9_]+$/.test(config.database)) {
    throw new Error('Database safety: ambiguous host or database');
  }
  if (Object.keys(env).some((key) => key.startsWith('PG') && env[key])) {
    throw new Error('Database safety: remove ambient PG variables; use dedicated configuration');
  }

  const destructive = operation === 'revert' || operation === 'test';
  if (destructive && (environment === 'production' || env.PREPARACION_DB_ALLOW_DESTRUCTIVE !== 'true')) {
    throw new Error('Database safety: destructive operation denied');
  }
  if (operation === 'test' && environment !== 'test') {
    throw new Error('Database safety: integration requires NODE_ENV=test');
  }
  if (operation === 'run' && env.PREPARACION_DB_ALLOW_MIGRATIONS !== 'true') {
    throw new Error('Database safety: migration run requires explicit deployment authorization');
  }
  if (environment !== 'production') {
    const suffix = environment === 'development' ? 'dev' : environment;
    if (!config.database.endsWith(`_${suffix}`) || /prod|production|institucional/i.test(config.database + ' ' + config.host)) {
      throw new Error('Database safety: target is not explicitly non-production');
    }
  }
  return config;
}

// Called after connecting but before any DDL. Configuration alone cannot prove identity.
export async function assertConnectedDatabaseTarget(
  runner: QueryRunner,
  env: NodeJS.ProcessEnv,
  operation: DatabaseOperation
): Promise<void> {
  const config = assertSafeDatabaseTarget(env, operation);
  const options = runner.connection.options;
  if (
    options.type !== 'postgres' || options.host !== config.host || options.port !== config.port ||
    options.database !== config.database || options.username !== config.username || options.schema !== 'preparacion' ||
    options.synchronize !== false || options.migrationsRun !== false || options.dropSchema !== false
  ) {
    throw new Error('Database safety: DataSource does not match the verified target');
  }
  const rows = await runner.query(
    "SELECT current_database() AS database, current_user AS username, shobj_description(oid, 'pg_database') AS marker FROM pg_database WHERE datname = current_database()"
  );
  const identity = rows[0];
  if (!identity || identity.database !== config.database || identity.username !== config.username) {
    throw new Error('Database safety: connected database identity mismatch');
  }
  if (env.NODE_ENV !== 'production' && identity.marker !== `preparacion:disposable:${env.NODE_ENV}`) {
    throw new Error('Database safety: disposable database marker missing');
  }
}
