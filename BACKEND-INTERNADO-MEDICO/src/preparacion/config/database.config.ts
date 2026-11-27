export interface PreparacionDatabaseConfig {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  schema: 'preparacion';
  logging: false | 'migration';
}

// Loading this module neither reads .env nor opens a connection.
export function readPreparacionDatabaseConfig(env: NodeJS.ProcessEnv = process.env): PreparacionDatabaseConfig {
  const host = (env.PREPARACION_DB_HOST || env.HOST_EVALUACION || 'localhost').trim();
  const portValue = String(env.PREPARACION_DB_PORT || env.PORT_EVALUACION || '5432').trim();
  if (!/^\d+$/.test(portValue) || Number(portValue) < 1 || Number(portValue) > 65535) {
    throw new Error('Invalid PREPARACION_DB_PORT: expected an integer from 1 to 65535');
  }

  const database = (env.PREPARACION_DB_NAME || env.BBDD_EVALUACION || 'evaluacion_universidad').trim();
  const username = (env.PREPARACION_DB_USER || env.USERNAME_EVALUACION || 'usr_essalud').trim();
  const password = env.PREPARACION_DB_PASSWORD !== undefined ? env.PREPARACION_DB_PASSWORD : (env.BBDD_PASSWORD_EVALUACION || '');
  const schema = (env.PREPARACION_DB_SCHEMA || 'preparacion').trim();
  if (schema !== 'preparacion') {
    throw new Error('Invalid PREPARACION_DB_SCHEMA: expected preparacion');
  }

  const logging = env.PREPARACION_DB_LOGGING ?? 'false';
  if (logging !== 'false' && logging !== 'migration') {
    throw new Error('Invalid PREPARACION_DB_LOGGING: expected false or migration');
  }

  return { host, port: Number(portValue), database, username, password, schema, logging: logging === 'false' ? false : logging };
}
