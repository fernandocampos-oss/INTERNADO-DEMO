import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { readPreparacionDatabaseConfig } from './config/database.config';
import { preparacionEntities } from './entities';
import { preparacionMigrations } from './migrations';

// Creation and initialization are separate: the future entrypoint owns initialize().
export function createPreparacionDataSource(env: NodeJS.ProcessEnv = process.env): DataSource {
  const config = readPreparacionDatabaseConfig(env);

  return new DataSource({
    type: 'postgres',
    host: config.host,
    port: config.port,
    database: config.database,
    username: config.username,
    password: config.password,
    schema: config.schema,
    synchronize: false,
    migrationsRun: false,
    dropSchema: false,
    entities: [...preparacionEntities],
    migrations: [...preparacionMigrations],
    migrationsTableName: 'migrations',
    // No SQL/parameter logging. Migration diagnostics may be enabled explicitly.
    logging: config.logging === false ? false : ['migration'],
  });
}
