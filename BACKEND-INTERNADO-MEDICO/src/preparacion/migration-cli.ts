import { commandEnvironment } from './config/command-environment';
import { executePreparationMigrations } from './migration-runner';

export async function main(args: string[]): Promise<void> {
  const [command, ...rest] = args;
  if (command !== 'status' && command !== 'run' && command !== 'revert') throw new Error('Expected status, run or revert');
  const result = await executePreparationMigrations(command, commandEnvironment(rest));
  for (const line of result) console.log(line);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch(() => {
    // Driver errors can include connection details or SQL. Keep CLI output redacted.
    console.error('Preparation migration command failed. Check explicit environment, target safeguards and database availability.');
    process.exitCode = 1;
  });
}
