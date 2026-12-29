import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateContactMessagesTable1798489561781 implements MigrationInterface {
  name = 'CreateContactMessagesTable1798489561781';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE contact_messages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        encrypted_name text NOT NULL,
        encrypted_email text NOT NULL,
        encrypted_phone text,
        encrypted_message text NOT NULL,
        is_read boolean NOT NULL DEFAULT false,
        is_archived boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE contact_messages');
  }
}
