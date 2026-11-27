import type { MigrationInterface, QueryRunner } from 'typeorm';
import { assertConnectedDatabaseTarget } from '../config/database-safety';

export class CreatePreparacionSchema1790035200000 implements MigrationInterface {
  name = 'CreatePreparacionSchema1790035200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE SCHEMA IF NOT EXISTS "preparacion"');
  }

  async down(queryRunner: QueryRunner, env: NodeJS.ProcessEnv = process.env): Promise<void> {
    await assertConnectedDatabaseTarget(queryRunner, env, 'revert');
    // RESTRICT refuses to delete a nonempty schema, including a migration history table.
    // Never delete objects implicitly or use CASCADE.
    await queryRunner.query('DROP SCHEMA IF EXISTS "preparacion" RESTRICT');
  }
}