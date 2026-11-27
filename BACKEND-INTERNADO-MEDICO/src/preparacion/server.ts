import { createServer, Server } from 'http';
import { readAuthConfig } from './config/auth.config';
import { AuthService } from './auth/auth.service';
import { createLoginLimiter, LoginLimiter } from './auth/login-limiter';
import { persistAudit } from './services/audit-persistence';
import { UsersService } from './users/users.service';
import { UniversitiesService } from './universities/universities.service';
import { ContentsService } from './contents/contents.service';
import { CategoriesService } from './categories/categories.service';
import { ProcessesService } from './processes/processes.service';
import { SystemClock } from './services/clock';
import type { DataSource } from 'typeorm';
import { createPreparacionApp } from './app';
import { createPreparacionDataSource } from './data-source';
import { readPreparacionHttpConfig } from './config/http.config';
import { technicalLogger } from './http/errors';

import { CryptoService, DefaultKeyProvider } from './crypto';
import { AuditQueryService, AuditExportService } from './audit';

export interface ServerDependencies {
  loginLimiter?: LoginLimiter;
  createDataSource?: typeof createPreparacionDataSource;
  cryptoService?: CryptoService;
}

export async function startPreparacionServer(env: NodeJS.ProcessEnv = process.env, dependencies: ServerDependencies = {}): Promise<{
  server: Server;
  close(): Promise<void>;
}> {
  const config = readPreparacionHttpConfig(env);
  const authConfig = readAuthConfig(env);
  const clock = new SystemClock();
  const limiter = createLoginLimiter(authConfig, clock, dependencies.loginLimiter);
  const source = (dependencies.createDataSource ?? createPreparacionDataSource)(env);
  const cryptoService = dependencies.cryptoService ??
    (env.PREPARACION_CRYPTO_KEY ? new CryptoService(new DefaultKeyProvider(env.PREPARACION_CRYPTO_KEY)) : undefined);
  let server: Server | undefined;
  try {
    await source.initialize();
    const auth = await AuthService.create(source, authConfig, clock, persistAudit);
    const auditQuery = new AuditQueryService(source, auth, clock, persistAudit);
    const auditExport = new AuditExportService(source, auth, clock, persistAudit);

    const readinessCheck = async () => {
      const reasons: string[] = [];
      const dbOk = await databaseProbe(source)();
      if (!dbOk) reasons.push('DATABASE_UNAVAILABLE');

      let migrationsOk = false;
      try {
        if (source.isInitialized) {
          await source.query('SELECT 1 FROM preparacion.evento_auditoria LIMIT 1');
          migrationsOk = true;
        }
      } catch {
        migrationsOk = false;
      }
      if (!migrationsOk) reasons.push('MIGRATIONS_PENDING');

      if (cryptoService) {
        try {
          const provider = (cryptoService as any).keyProvider;
          if (provider && typeof provider.current === 'function') {
            await provider.current('QUESTION_CONTENT');
            if (env.PREPARACION_REQUIRE_CORRECT_ANSWER === 'true') {
              await provider.current('CORRECT_ANSWER');
            }
          }
        } catch {
          reasons.push('CRYPTO_UNAVAILABLE');
        }
      } else if (env.PREPARACION_REQUIRE_CRYPTO === 'true' || env.PREPARACION_REQUIRE_CORRECT_ANSWER === 'true') {
        reasons.push('CRYPTO_UNAVAILABLE');
      }

      return {
        ready: reasons.length === 0,
        reasons,
      };
    };

    server = createServer(
      createPreparacionApp({
        databaseReady: databaseProbe(source),
        readinessCheck,
        clock,
        auth: { service: auth, limiter },
        users: new UsersService(source, auth, clock),
        universities: new UniversitiesService(source, auth, clock),
        contents: new ContentsService(source, auth, clock),
        categories: new CategoriesService(source, auth, clock),
        processes: new ProcessesService(source, auth, clock, persistAudit, cryptoService),
        audit: { query: auditQuery, export: auditExport },
      }),
    );

    await new Promise<void>((resolve, reject) => {
      server!.once('error', reject);
      server!.listen(config.port, config.host, () => { server!.removeListener('error', reject); resolve(); });
    });
  } catch {
    try { if (source.isInitialized) await source.destroy(); } catch { technicalLogger.error('SHUTDOWN_FAILED'); }
    technicalLogger.error('START_FAILED');
    throw new Error('Preparation server initialization failed');
  }
  let closing: Promise<void> | undefined;
  const runningServer = server;
  return {
    server: runningServer,
    close: () => closing ?? (closing = (async () => {
      try {
        await new Promise<void>((resolve, reject) => runningServer.close((error) => error ? reject(error) : resolve()));
      } finally {
        if (source.isInitialized) await source.destroy();
      }
    })()),
  };
}

function databaseProbe(source: DataSource): () => Promise<boolean> {
  let inFlight: Promise<boolean> | undefined;
  return async () => {
    if (!source.isInitialized) return false;
    // Share an outstanding probe instead of accumulating queries on a stalled connection.
    if (!inFlight) inFlight = source.query('SELECT 1').then(() => true, () => false).finally(() => { inFlight = undefined; });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([inFlight, new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), 2000); })]);
    } finally { if (timer) clearTimeout(timer); }
  };
}