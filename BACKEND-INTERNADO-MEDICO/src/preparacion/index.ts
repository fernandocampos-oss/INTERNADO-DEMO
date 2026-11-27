import { startPreparacionServer } from './server';
import { technicalLogger } from './http/errors';

export async function main(): Promise<void> {
  const service = await startPreparacionServer();
  const stop = () => {
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
    void service.close().catch(() => { technicalLogger.error('SHUTDOWN_FAILED'); process.exitCode = 1; });
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

if (require.main === module) void main().catch(() => { technicalLogger.error('START_FAILED'); process.exitCode = 1; });
