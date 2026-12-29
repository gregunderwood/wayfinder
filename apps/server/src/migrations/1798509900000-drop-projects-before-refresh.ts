import type { MigrationInterface, QueryRunner } from 'typeorm';
import { keepProjectsAsTheyAre } from './1798488699579-refresh-projects';

export class DropProjectsBeforeRefresh1798509900000 implements MigrationInterface {
  name = 'DropProjectsBeforeRefresh1798509900000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE projects_before_refresh');
  }

  // The earlier text is gone. Reverting RefreshProjects deletes the rows it touched and puts this copy back, so an empty one would lose them.
  async down(queryRunner: QueryRunner): Promise<void> {
    await keepProjectsAsTheyAre(queryRunner);
  }
}
