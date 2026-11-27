import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAvanzadoGeneralesToProcesoExperto1790035217000 implements MigrationInterface {
  name = 'AddAvanzadoGeneralesToProcesoExperto1790035217000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE preparacion.proceso_experto
      ADD COLUMN IF NOT EXISTS avanzado_generales_at timestamptz NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE preparacion.proceso_experto
      DROP COLUMN IF EXISTS avanzado_generales_at;
    `);
  }
}
