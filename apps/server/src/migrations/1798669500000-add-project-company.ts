import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProjectCompany1798669500000 implements MigrationInterface {
  name = 'AddProjectCompany1798669500000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE projects ADD COLUMN company text');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE projects DROP COLUMN company');
  }
}
