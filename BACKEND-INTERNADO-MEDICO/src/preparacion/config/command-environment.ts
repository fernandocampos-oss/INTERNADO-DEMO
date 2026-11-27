import { readFileSync } from 'fs';
import { parse } from 'dotenv';

export function commandEnvironment(args: string[], base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  if (args.length === 0) return { ...base };
  if (args.length !== 2 || args[0] !== '--env-file') throw new Error('Expected only --env-file <explicit-path>');
  const file = parse(readFileSync(args[1]));
  // A file may never downgrade an already established environment, especially PROD.
  if (base.NODE_ENV && file.NODE_ENV && base.NODE_ENV !== file.NODE_ENV) throw new Error('Environment file cannot override NODE_ENV');
  for (const key of Object.keys(file)) {
    if (key !== 'NODE_ENV' && !key.startsWith('PREPARACION_DB_') && key !== 'PREPARACION_TEST_FIXTURE_PASSWORD') throw new Error('Environment file contains unsupported variables');
    if (base[key] !== undefined && base[key] !== file[key]) throw new Error(`Environment file conflicts with ${key}`);
  }
  return { ...base, ...file };
}
