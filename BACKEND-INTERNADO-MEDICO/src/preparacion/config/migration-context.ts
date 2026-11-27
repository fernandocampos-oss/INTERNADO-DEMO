import type { QueryRunner } from 'typeorm';

// Runner-owned context: never populated from an HTTP request or global env mutation.
const environments = new WeakMap<QueryRunner, NodeJS.ProcessEnv>();

export function bindMigrationEnvironment(runner: QueryRunner, env: NodeJS.ProcessEnv): void {
  environments.set(runner, { ...env });
}

export function migrationEnvironment(runner: QueryRunner): NodeJS.ProcessEnv {
  return environments.get(runner) ?? process.env;
}
