import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddContactMessageAnnouncedAt1798500000000 implements MigrationInterface {
  name = 'AddContactMessageAnnouncedAt1798500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE contact_messages ADD COLUMN announced_at timestamptz',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE contact_messages DROP COLUMN announced_at',
    );
  }
}
