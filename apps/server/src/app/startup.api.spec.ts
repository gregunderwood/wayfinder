import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { stubTestEnvironment } from '../testing/test-app';
import { useTestDatabase } from '../testing/test-database';
import {
  OTHER_DATA_ENCRYPTION_KEY,
  TEST_DATA_ENCRYPTION_KEY,
} from '../testing/test-secrets';
import { AppModule } from './app.module';
import { AdminUserEntity } from './auth/models';
import { DataCipher } from './common/data-cipher';
import { configureApp } from './configure-app';
import { ContactMessageEntity } from './contact/models';

describe('starting the API', () => {
  const database = useTestDatabase();
  const cipher = new DataCipher(TEST_DATA_ENCRYPTION_KEY);
  let app: NestExpressApplication | undefined;

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    stubTestEnvironment(String(database.dataSource.options.database));
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.unstubAllEnvs();
  });

  async function startApi(): Promise<string> {
    app = await NestFactory.create<NestExpressApplication>(AppModule, {
      logger: false,
      abortOnError: false,
    });
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    return `${await app.getUrl()}/api`;
  }

  async function healthOf(baseUrl: string): Promise<unknown> {
    return (await fetch(`${baseUrl}/health`)).json();
  }

  async function storeAdmin(): Promise<void> {
    await database.dataSource.getRepository(AdminUserEntity).insert({
      encryptedEmail: cipher.encrypt('owner@example.com'),
      passwordHash: 'unused',
    });
  }

  it('starts on an empty database', async () => {
    expect(await healthOf(await startApi())).toEqual({
      status: 'ok',
      databaseReachable: true,
    });
  });

  it('starts with one damaged message beside readable data', async () => {
    await storeAdmin();
    await database.dataSource.getRepository(ContactMessageEntity).insert({
      encryptedName: 'damaged',
      encryptedEmail: 'damaged',
      encryptedMessage: 'damaged',
    });

    expect(await healthOf(await startApi())).toEqual({
      status: 'ok',
      databaseReachable: true,
    });
  });

  it('starts when the stored data cannot be checked in time', async () => {
    const warned = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    await storeAdmin();
    const lockHolder = database.dataSource.createQueryRunner();
    await lockHolder.startTransaction();
    await lockHolder.query(
      'LOCK TABLE contact_messages IN ACCESS EXCLUSIVE MODE',
    );
    try {
      expect(await healthOf(await startApi())).toEqual({
        status: 'ok',
        databaseReachable: true,
      });
    } finally {
      await lockHolder.rollbackTransaction();
      await lockHolder.release();
    }

    expect(warned).toHaveBeenCalledWith(
      expect.stringContaining('Could not check DATA_ENCRYPTION_KEY'),
    );
  });

  it('refuses to start, and never listens, with a key that cannot read the stored data', async () => {
    await storeAdmin();
    vi.stubEnv(
      'DATA_ENCRYPTION_KEY',
      OTHER_DATA_ENCRYPTION_KEY.toString('hex'),
    );

    await expect(startApi()).rejects.toThrow(
      'DATA_ENCRYPTION_KEY does not match the stored data',
    );
    expect(app?.getHttpServer().listening).toBe(false);
  });
});
