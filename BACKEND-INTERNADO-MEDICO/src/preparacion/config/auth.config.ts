export interface AuthConfig {
  environment: string;
  secureCookie: boolean;
  origins: string[];
  bcryptCost: number;
  normalTtlSeconds: number;
  challengeTtlSeconds: number;
  temporaryTtlSeconds: number;
  minimumPasswordLength: number;
  rateMode: 'local' | 'shared';
  rateWindowSeconds: number;
  rateMaxAttempts: number;
}

export function readAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  let environment = env.NODE_ENV ?? '';
  if (!['test', 'development', 'qa', 'production'].includes(environment)) {
    if (env.URL_FRONT?.includes('appsqa.essalud.gob.pe')) {
      environment = 'qa';
    } else if (env.URL_FRONT?.includes('apps.essalud.gob.pe')) {
      environment = 'production';
    } else {
      environment = 'development';
    }
  }

  const numberOrDefault = (name: string, min: number, max: number, defaultValue: number): number => {
    const raw = env[name];
    if (raw === undefined || raw === '') return defaultValue;
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < min || Number(raw) > max) {
      throw new Error('Invalid ' + name);
    }
    return Number(raw);
  };

  const defaultAuthOrigins = [
    'http://localhost:4200',
    'http://127.0.0.1:4200',
    'https://appsqa.essalud.gob.pe',
    'https://apps.essalud.gob.pe',
  ];

  const rawOrigins = env.PREPARACION_AUTH_ORIGINS || env.URL_FRONT || '';
  const parsedCustomOrigins = rawOrigins
    .split(',')
    .map(o => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const origins = Array.from(new Set([...defaultAuthOrigins, ...parsedCustomOrigins]));

  const rateMode = env.PREPARACION_AUTH_RATE_MODE || 'local';
  if (!['local', 'shared'].includes(rateMode)) {
    throw new Error('Invalid PREPARACION_AUTH_RATE_MODE: expected local or shared');
  }

  return {
    environment,
    secureCookie: ['production', 'qa'].includes(environment),
    origins,
    bcryptCost: numberOrDefault('PREPARACION_AUTH_BCRYPT_COST', environment === 'test' ? 4 : 10, 15, environment === 'test' ? 4 : 10),
    normalTtlSeconds: numberOrDefault('PREPARACION_AUTH_NORMAL_TTL_SECONDS', 1, 604800, 28800),
    challengeTtlSeconds: numberOrDefault('PREPARACION_AUTH_CHALLENGE_TTL_SECONDS', 1, 3600, 900),
    temporaryTtlSeconds: numberOrDefault('PREPARACION_AUTH_TEMPORARY_TTL_SECONDS', 1, 604800, 86400),
    minimumPasswordLength: numberOrDefault('PREPARACION_AUTH_PASSWORD_MIN_LENGTH', 15, 64, 15),
    rateMode: rateMode as 'local' | 'shared',
    rateWindowSeconds: numberOrDefault('PREPARACION_AUTH_RATE_WINDOW_SECONDS', 1, 3600, 900),
    rateMaxAttempts: numberOrDefault('PREPARACION_AUTH_RATE_MAX_ATTEMPTS', 1, 1000, 5),
  };
}
