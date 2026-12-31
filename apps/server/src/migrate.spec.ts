import { Logger } from '@nestjs/common';
import { PROJECT_TAGLINE_MAX_LENGTH } from '@wayfinder/domain';
import type { MigrationInterface } from 'typeorm';
import { inject } from 'vitest';
import { AdminUserEntity } from './app/auth/models';
import { DataCipher } from './app/common/data-cipher';
import {
  isMigrationCommand,
  runMigrationCommand,
  SUCCESS_EXIT_CODE,
  USAGE_ERROR_EXIT_CODE,
} from './migrate';
import * as migrations from './migrations';
import { useTestDatabase } from './testing/test-database';
import {
  OTHER_DATA_ENCRYPTION_KEY,
  TEST_DATA_ENCRYPTION_KEY,
} from './testing/test-secrets';

const LOCK_WAIT_TIMEOUT_MS = 4_000;
const COPY_TABLE = 'projects_before_refresh';
const PLACES_TABLE = 'project_places_before';
const COMPANY_PROJECT_SLUGS = [
  'access-control',
  'angular-migration',
  'service-messaging',
  'bmc-marketplace',
  'partner-marketplaces',
  'officepools',
  'vancouver-2010-event-guide',
  't-res',
  'surgical-case-log',
];
const VOLUNTEER_PROJECT_SLUGS = ['agenda-to-minutes', 'young-agrarians-map'];

describe('migration commands', () => {
  const database = useTestDatabase();

  function testDatabaseEnv(name: string): string | undefined {
    const server = inject('testDatabaseServer');
    return {
      DATABASE_HOST: server.host,
      DATABASE_PORT: String(server.port),
      DATABASE_USER: server.username,
      DATABASE_PASSWORD: server.password,
      DATABASE_NAME: String(database.dataSource.options.database),
      DATA_ENCRYPTION_KEY: TEST_DATA_ENCRYPTION_KEY.toString('hex'),
    }[name];
  }

  async function tableNames(): Promise<string[]> {
    const tables: { tablename: string }[] = await database.dataSource.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'migrations' ORDER BY tablename",
    );
    return tables.map(({ tablename }) => tablename);
  }

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('recognises only the migrate: prefix', () => {
    expect(isMigrationCommand('migrate:run')).toBe(true);
    expect(isMigrationCommand('serve')).toBe(false);
    expect(isMigrationCommand(undefined)).toBe(false);
  });

  it('refuses an unknown command without connecting', async () => {
    const exitCode = await runMigrationCommand('migrate:bogus', () => {
      throw new Error('should not read the environment');
    });
    expect(exitCode).toBe(USAGE_ERROR_EXIT_CODE);
  });

  it.each(['migrate:show', 'migrate:run'])(
    'runs %s against a real database',
    async (command) => {
      expect(await runMigrationCommand(command, testDatabaseEnv)).toBe(
        SUCCESS_EXIT_CODE,
      );
    },
  );

  describe('with a key that cannot read the stored data', () => {
    const wrongKeyEnv = (name: string): string | undefined =>
      name === 'DATA_ENCRYPTION_KEY'
        ? OTHER_DATA_ENCRYPTION_KEY.toString('hex')
        : testDatabaseEnv(name);

    async function storeAdmin(): Promise<void> {
      await database.dataSource.getRepository(AdminUserEntity).insert({
        encryptedEmail: new DataCipher(TEST_DATA_ENCRYPTION_KEY).encrypt(
          'owner@example.com',
        ),
        passwordHash: 'unused',
      });
    }

    function countAppliedMigrations(): Promise<[{ count: number }]> {
      return database.dataSource.query(
        'SELECT count(*)::int AS count FROM migrations',
      );
    }

    it('refuses to migrate, and leaves pending migrations unapplied', async () => {
      await runMigrationCommand('migrate:revert', testDatabaseEnv);
      const appliedBefore = await countAppliedMigrations();
      await storeAdmin();

      await expect(
        runMigrationCommand('migrate:run', wrongKeyEnv),
      ).rejects.toThrow('DATA_ENCRYPTION_KEY does not match the stored data');

      expect(await countAppliedMigrations()).toEqual(appliedBefore);
      await runMigrationCommand('migrate:run', testDatabaseEnv);
    });

    it('still reverts, so a rollback is never blocked', async () => {
      await storeAdmin();

      expect(await runMigrationCommand('migrate:revert', wrongKeyEnv)).toBe(
        SUCCESS_EXIT_CODE,
      );

      await runMigrationCommand('migrate:run', testDatabaseEnv);
    });

    it('migrates a database that has no tables yet', async () => {
      const migrationCount = Object.values(migrations).length;
      for (let reverted = 0; reverted < migrationCount; reverted++) {
        await runMigrationCommand('migrate:revert', testDatabaseEnv);
      }

      expect(await runMigrationCommand('migrate:run', wrongKeyEnv)).toBe(
        SUCCESS_EXIT_CODE,
      );
    });
  });

  it('reports a database it cannot reach as that, not as a wrong key', async () => {
    const unreachableEnv = (name: string): string | undefined =>
      name === 'DATABASE_PORT' ? '1' : testDatabaseEnv(name);

    await expect(
      runMigrationCommand('migrate:run', unreachableEnv),
    ).rejects.toThrow('ECONNREFUSED');
  });

  describe('the project content migrations', () => {
    interface ProjectRow {
      slug: string;
      status: string;
      tagline: string;
      [column: string]: unknown;
    }

    beforeEach(async () => {
      // Every test starts on emptied tables, so the seed is taken out and put back first.
      await revertProjectRefresh();
      await revertProjectSeed();
      await applySeedOnly();
    });

    afterEach(async () => {
      await runSuccessfully('migrate:run');
    });

    it('seeds the first projects as published, and takes only them back out', async () => {
      expect(await slugsAndStatuses()).toEqual([
        ['gateway', 'published'],
        ['lvcc', 'published'],
        ['tempestas', 'published'],
        ['wayfinder', 'published'],
      ]);

      await writeProject('written-later');
      await revertProjectSeed();

      expect(await slugsAndStatuses()).toEqual([['written-later', 'draft']]);
    });

    it('publishes today’s projects, and keeps the dropped one as a draft', async () => {
      await runSuccessfully('migrate:run');

      expect(await slugsAndStatuses()).toEqual([
        ['access-control', 'published'],
        ['gateway', 'published'],
        ['angular-migration', 'published'],
        ['service-messaging', 'published'],
        ['bmc-marketplace', 'published'],
        ['partner-marketplaces', 'published'],
        ['officepools', 'published'],
        ['vancouver-2010-event-guide', 'published'],
        ['t-res', 'published'],
        ['surgical-case-log', 'published'],
        ['agenda-to-minutes', 'published'],
        ['young-agrarians-map', 'published'],
        ['lvcc', 'draft'],
        ['tempestas', 'published'],
        ['nuwa', 'published'],
        ['ptah', 'published'],
        ['wayfinder', 'published'],
      ]);
    });

    it('writes only taglines the admin would accept', async () => {
      await runSuccessfully('migrate:run');

      for (const { tagline } of await readProjects()) {
        expect(tagline.length).toBeLessThanOrEqual(PROJECT_TAGLINE_MAX_LENGTH);
      }
    });

    it('leaves an edited Gateway alone, and reverts every other row to what the admin last saved', async () => {
      await editInTheAdmin('gateway', { name: 'Gateway, renamed' });
      await editInTheAdmin('tempestas', { tagline: 'Edited before.' });
      await editInTheAdmin('lvcc', { body_markdown: 'Edited before.' });
      await writeProject('nuwa');
      await writeProject('written-by-hand');
      const beforeRefresh = await readProjects();

      await applyRefreshOnly();

      const untouchedSlugs = ['gateway', 'written-by-hand'];
      expect(await readProjects(untouchedSlugs)).toEqual(
        beforeRefresh.filter(({ slug }) => untouchedSlugs.includes(slug)),
      );
      await revertProjectRefresh();
      expect(await readProjects()).toEqual(beforeRefresh);
    });

    it('reverts to the text before it, even over later admin changes, but never over Gateway', async () => {
      const beforeRefresh = await readProjects();
      await applyRefreshOnly();
      await editInTheAdmin('gateway', { tagline: 'Edited after.' });
      await editInTheAdmin('wayfinder', { tagline: 'Edited after.' });
      await editInTheAdmin('lvcc', { slug: 'community-centre' });
      await database.dataSource.query(
        "DELETE FROM projects WHERE slug = 'tempestas'",
      );
      const editedGateway = await readProjects(['gateway']);

      await revertProjectRefresh();

      expect(await readProjects()).toEqual([
        ...editedGateway,
        ...beforeRefresh.filter(({ slug }) => slug !== 'gateway'),
      ]);
    });

    it('runs again after a restored backup leaves the old copy behind, and reverts to the restored rows', async () => {
      await database.dataSource.query(
        'CREATE TABLE backed_up_projects AS SELECT * FROM projects',
      );
      await applyRefreshOnly();
      await restoreBackedUpProjects();
      await editInTheAdmin('tempestas', { tagline: 'Edited after.' });
      const restored = await readProjects();

      await applyRefreshOnly();
      await revertProjectRefresh();

      expect(await readProjects()).toEqual(restored);
    });

    it('lets only one of two waiting runs apply it', async () => {
      const lockHolder = database.dataSource.createQueryRunner();
      await lockHolder.startTransaction();
      await lockHolder.query('LOCK TABLE projects IN SHARE ROW EXCLUSIVE MODE');
      const bothRuns = Promise.allSettled([
        runMigrationCommand('migrate:run', testDatabaseEnv),
        runMigrationCommand('migrate:run', testDatabaseEnv),
      ]);
      try {
        await vi.waitFor(
          async () => expect(await countRunsWaitingForALock()).toBe(2),
          { timeout: LOCK_WAIT_TIMEOUT_MS },
        );
      } finally {
        await lockHolder.rollbackTransaction();
        await lockHolder.release();
      }

      const outcomes = await bothRuns;
      const refusals = outcomes.filter(
        (outcome) => outcome.status === 'rejected',
      );
      expect(refusals.map(({ reason }) => String(reason))).toEqual([
        expect.stringContaining('already applied by another run'),
      ]);
      expect(
        await isApplied(migrations.RefreshProjects1798488699579.name),
      ).toBe(true);
    });

    it('drops the copy of the earlier rows and nothing else, leaving every project as it was', async () => {
      await applyRefreshOnly();
      await editInTheAdmin('tempestas', { tagline: 'Edited after.' });
      await writeProject('written-by-hand');
      const projectsBefore = await readProjects();
      const tablesBefore = await tableNames();
      expect(tablesBefore).toContain(COPY_TABLE);

      await applyDropOfCopyOnly();

      expect(await readProjects()).toEqual(projectsBefore);
      expect(await tableNames()).toEqual(
        tablesBefore.filter((tableName) => tableName !== COPY_TABLE),
      );
    });

    it('leaves every project as it is when the drop, and then the refresh, is reverted', async () => {
      await applyRefreshOnly();
      await applyDropOfCopyOnly();
      await editInTheAdmin('gateway', { tagline: 'Edited after.' });
      await editInTheAdmin('tempestas', { tagline: 'Edited after.' });
      await editInTheAdmin('lvcc', { slug: 'community-centre' });
      await writeProject('written-by-hand');
      const projectsBefore = await readProjects();

      await revertDropOfCopy();
      expect(await readProjects()).toEqual(projectsBefore);
      await revertProjectRefresh();
      expect(await readProjects()).toEqual(projectsBefore);
      expect(await tableNames()).not.toContain(COPY_TABLE);
    });

    it('changes only where existing projects stand, never what they say', async () => {
      await migrateUpToCompanyProjects();
      await editInTheAdmin('gateway', { tagline: 'Edited before.' });
      await writeProject('written-by-hand');
      const textBefore = (await readProjects()).map(withoutPlace);

      await runSuccessfully('migrate:run');

      const existingProjects = (await readProjects()).filter(
        ({ slug }) =>
          ![...COMPANY_PROJECT_SLUGS, ...VOLUNTEER_PROJECT_SLUGS].includes(
            slug,
          ),
      );
      expect(existingProjects.map(withoutPlace)).toEqual(
        expect.arrayContaining(textBefore),
      );
      expect(existingProjects).toHaveLength(textBefore.length);
    });

    it('features the chosen four on the home page', async () => {
      await runSuccessfully('migrate:run');

      const featured = (await readProjects()).filter(
        (project) => project['featured'] && project.status === 'published',
      );

      expect(featured.map(({ slug }) => slug)).toEqual([
        'access-control',
        'angular-migration',
        'bmc-marketplace',
        'tempestas',
      ]);
    });

    it('takes the company out of the name the admin gave Gateway, and puts it back on a revert', async () => {
      const nameWithCompany = 'Sign in Solutions - Authentication Gateway';
      await migrateUpToCompanyProjects();
      await editInTheAdmin('gateway', { name: nameWithCompany });

      await runSuccessfully('migrate:run');
      const [renamed] = await readProjects(['gateway']);
      await revertCompanyProjects();
      const [reverted] = await readProjects(['gateway']);

      expect(renamed['name']).toBe('Authentication Gateway');
      expect(reverted['name']).toBe(nameWithCompany);
    });

    it('leaves the short name on a revert when the admin had already chosen it', async () => {
      const shortName = 'Authentication Gateway';
      await migrateUpToCompanyProjects();
      await editInTheAdmin('gateway', { name: shortName });

      await runSuccessfully('migrate:run');
      await revertCompanyProjects();

      const [reverted] = await readProjects(['gateway']);
      expect(reverted['name']).toBe(shortName);
    });

    it('reverts the company projects to the places before them, and keeps text edited since', async () => {
      await migrateUpToCompanyProjects();
      await editInTheAdmin('ptah', { featured: 'false', sort_order: '7' });
      await writeProject('written-by-hand');
      const projectsBefore = await readProjects();

      await runSuccessfully('migrate:run');
      await editInTheAdmin('tempestas', { tagline: 'Edited after.' });
      const [editedTempestas] = await readProjects(['tempestas']);
      await revertCompanyProjects();

      expect(await readProjects()).toEqual(
        projectsBefore.map((project) =>
          project.slug === 'tempestas'
            ? {
                ...project,
                tagline: 'Edited after.',
                updated_at: editedTempestas['updated_at'],
              }
            : project,
        ),
      );
      expect(await tableNames()).not.toContain(PLACES_TABLE);
    });

    it('adds the company projects again after a restored backup leaves the old places behind', async () => {
      await migrateUpToCompanyProjects();
      await database.dataSource.query(
        `CREATE TABLE ${PLACES_TABLE} AS SELECT id, featured, sort_order FROM projects LIMIT 1`,
      );
      const projectsBefore = await readProjects();

      await runSuccessfully('migrate:run');
      await revertCompanyProjects();

      expect(await readProjects()).toEqual(projectsBefore);
    });

    it('adds the volunteer projects without touching the others, and takes only them back out', async () => {
      await runSuccessfully('migrate:run');
      await revertVolunteerProjects();
      await editInTheAdmin('tempestas', {
        tagline: 'Edited before.',
        kind: 'volunteer',
      });
      const projectsBefore = await readProjects();

      await runSuccessfully('migrate:run');
      const projectsAfter = await readProjects();
      await revertVolunteerProjects();

      const isVolunteerProject = ({ slug }: ProjectRow): boolean =>
        VOLUNTEER_PROJECT_SLUGS.includes(slug);
      expect(
        projectsAfter
          .filter(isVolunteerProject)
          .map(({ slug, status, kind }) => [slug, status, kind]),
      ).toEqual([
        ['agenda-to-minutes', 'published', 'volunteer'],
        ['young-agrarians-map', 'published', 'volunteer'],
      ]);
      expect(
        projectsAfter.filter((project) => !isVolunteerProject(project)),
      ).toEqual(projectsBefore);
      expect(await readProjects()).toEqual(projectsBefore);
    });

    async function migrateUpToCompanyProjects(): Promise<void> {
      await runSuccessfully('migrate:run');
      await revertCompanyProjects();
    }

    function withoutPlace(project: ProjectRow): Partial<ProjectRow> {
      const placeColumns = ['company', 'featured', 'sort_order'];
      return Object.fromEntries(
        Object.entries(project).filter(
          ([column]) => !placeColumns.includes(column),
        ),
      );
    }

    async function countRunsWaitingForALock(): Promise<number> {
      const waiting: unknown[] = await database.dataSource.query(
        "SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
      );
      return waiting.length;
    }

    async function restoreBackedUpProjects(): Promise<void> {
      await database.dataSource.query('DELETE FROM projects');
      await database.dataSource.query(
        'INSERT INTO projects SELECT * FROM backed_up_projects',
      );
      await database.dataSource.query('DROP TABLE backed_up_projects');
      await database.dataSource.query(
        "DELETE FROM migrations WHERE name = 'RefreshProjects1798488699579'",
      );
    }

    async function runSuccessfully(command: string): Promise<void> {
      expect(await runMigrationCommand(command, testDatabaseEnv)).toBe(
        SUCCESS_EXIT_CODE,
      );
    }

    const revertVolunteerProjects = (): Promise<void> =>
      revertThrough(migrations.AddVolunteerProjects1798700000000.name);
    const revertCompanyProjects = (): Promise<void> =>
      revertThrough(migrations.AddProjectCompany1798669500000.name);
    const revertDropOfCopy = (): Promise<void> =>
      revertThrough(migrations.DropProjectsBeforeRefresh1798509900000.name);
    const revertProjectRefresh = (): Promise<void> =>
      revertThrough(migrations.RefreshProjects1798488699579.name);
    const revertProjectSeed = (): Promise<void> =>
      revertThrough(migrations.SeedProjects1793340727145.name);

    async function revertThrough(migrationName: string): Promise<void> {
      expect(await isApplied(migrationName)).toBe(true);
      while (await isApplied(migrationName)) {
        await runSuccessfully('migrate:revert');
      }
    }

    async function isApplied(migrationName: string): Promise<boolean> {
      const applied: unknown[] = await database.dataSource.query(
        'SELECT name FROM migrations WHERE name = $1',
        [migrationName],
      );
      return applied.length > 0;
    }

    const applySeedOnly = (): Promise<void> =>
      applyOnly(new migrations.SeedProjects1793340727145(), 1793340727145);
    const applyRefreshOnly = (): Promise<void> =>
      applyOnly(new migrations.RefreshProjects1798488699579(), 1798488699579);

    const applyDropOfCopyOnly = (): Promise<void> =>
      applyOnly(
        new migrations.DropProjectsBeforeRefresh1798509900000(),
        1798509900000,
      );

    async function applyOnly(
      migration: MigrationInterface & { name: string },
      timestamp: number,
    ): Promise<void> {
      const queryRunner = database.dataSource.createQueryRunner();
      try {
        await queryRunner.startTransaction();
        await migration.up(queryRunner);
        await queryRunner.query(
          'INSERT INTO migrations (timestamp, name) VALUES ($1, $2)',
          [timestamp, migration.name],
        );
        await queryRunner.commitTransaction();
      } finally {
        await queryRunner.release();
      }
    }

    function readProjects(slugs?: string[]): Promise<ProjectRow[]> {
      return database.dataSource.query(
        'SELECT * FROM projects WHERE $1::text[] IS NULL OR slug = ANY($1) ORDER BY sort_order, slug',
        [slugs ?? null],
      );
    }

    async function slugsAndStatuses(): Promise<[string, string][]> {
      return (await readProjects()).map(({ slug, status }) => [slug, status]);
    }

    async function editInTheAdmin(
      slug: string,
      changes: Record<string, string>,
    ): Promise<void> {
      await database.dataSource.query(
        `UPDATE projects SET ${Object.keys(changes)
          .map((column, index) => `${column} = $${index + 2}`)
          .join(', ')}, updated_at = now() WHERE slug = $1`,
        [slug, ...Object.values(changes)],
      );
    }

    async function writeProject(slug: string): Promise<void> {
      await database.dataSource.query(
        "INSERT INTO projects (slug, name, tagline, kind, role, period, body_markdown, sort_order) VALUES ($1, 'Later', 'Later.', 'personal', 'Sole developer', '2027', 'Later.', 9)",
        [slug],
      );
    }
  });

  it('gives everything a contact message’s sender types an encrypted column', async () => {
    const columns: { name: string; type: string }[] =
      await database.dataSource.query(
        "SELECT column_name AS name, data_type AS type FROM information_schema.columns WHERE table_name = 'contact_messages' ORDER BY ordinal_position",
      );

    expect(columns).toEqual([
      { name: 'id', type: 'uuid' },
      { name: 'encrypted_name', type: 'text' },
      { name: 'encrypted_email', type: 'text' },
      { name: 'encrypted_phone', type: 'text' },
      { name: 'encrypted_message', type: 'text' },
      { name: 'is_read', type: 'boolean' },
      { name: 'is_archived', type: 'boolean' },
      { name: 'created_at', type: 'timestamp with time zone' },
      { name: 'updated_at', type: 'timestamp with time zone' },
      { name: 'announced_at', type: 'timestamp with time zone' },
    ]);
  });

  it('reverts every migration and applies them all again', async () => {
    const tablesWhenMigrated = await tableNames();

    const migrationCount = Object.values(migrations).length;
    for (let reverted = 0; reverted < migrationCount; reverted++) {
      expect(await runMigrationCommand('migrate:revert', testDatabaseEnv)).toBe(
        SUCCESS_EXIT_CODE,
      );
    }
    expect(await tableNames()).toEqual([]);

    expect(await runMigrationCommand('migrate:run', testDatabaseEnv)).toBe(
      SUCCESS_EXIT_CODE,
    );
    expect(await tableNames()).toEqual(tablesWhenMigrated);
  });
});
