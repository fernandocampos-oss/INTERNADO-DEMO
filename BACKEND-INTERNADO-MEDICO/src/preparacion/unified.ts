import type { Express } from 'express';
import type { DataSource } from 'typeorm';
import { createPreparacionDataSource } from './data-source';
import { readAuthConfig } from './config/auth.config';
import { AuthService } from './auth/auth.service';
import { createLoginLimiter } from './auth/login-limiter';
import { persistAudit } from './services/audit-persistence';
import { UsersService } from './users/users.service';
import { UniversitiesService } from './universities/universities.service';
import { ContentsService } from './contents/contents.service';
import { CategoriesService } from './categories/categories.service';
import { ProcessesService } from './processes/processes.service';
import { CryptoService, DefaultKeyProvider } from './crypto';
import { AuditQueryService, AuditExportService } from './audit';
import { SystemClock } from './services/clock';
import { createPreparacionRouter } from './app';
import { technicalLogger } from './http/errors';

export interface UnifiedPreparacionContext {
  dataSource: DataSource;
  authService: AuthService;
}

let preparacionContext: UnifiedPreparacionContext | undefined;

export async function setupPreparacionModule(
  mainApp: Express,
  env: NodeJS.ProcessEnv = process.env
): Promise<UnifiedPreparacionContext> {
  if (preparacionContext) {
    return preparacionContext;
  }

  const clock = new SystemClock();
  const authConfig = readAuthConfig(env);
  const limiter = createLoginLimiter(authConfig, clock);
  const dataSource = createPreparacionDataSource(env);

  await dataSource.initialize();

  const authService = await AuthService.create(dataSource, authConfig, clock, persistAudit);
  const auditQuery = new AuditQueryService(dataSource, authService, clock, persistAudit);
  const auditExport = new AuditExportService(dataSource, authService, clock, persistAudit);

  const users = new UsersService(dataSource, authService, clock);
  const universities = new UniversitiesService(dataSource, authService, clock);
  const contents = new ContentsService(dataSource, authService, clock);
  const categories = new CategoriesService(dataSource, authService, clock);
  const cryptoService = new CryptoService(new DefaultKeyProvider(env.PREPARACION_CRYPTO_KEY));
  const processes = new ProcessesService(dataSource, authService, clock, persistAudit, cryptoService);

  const readinessCheck = async () => {
    const reasons: string[] = [];
    if (!dataSource.isInitialized) {
      reasons.push('DATABASE_UNAVAILABLE');
    }
    return { ready: reasons.length === 0, reasons };
  };

  const router = createPreparacionRouter({
    standalone: false,
    databaseReady: async () => dataSource.isInitialized,
    readinessCheck,
    clock,
    auth: { service: authService, limiter },
    users,
    universities,
    contents,
    categories,
    processes,
    audit: { query: auditQuery, export: auditExport },
    logger: technicalLogger,
  });

  mainApp.use('/api/preparacion/v1', router);

  preparacionContext = { dataSource, authService };
  return preparacionContext;
}

export function getPreparacionContext(): UnifiedPreparacionContext | undefined {
  return preparacionContext;
}
