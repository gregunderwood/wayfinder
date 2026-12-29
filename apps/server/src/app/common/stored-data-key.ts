import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import {
  DataCipher,
  STORED_KEY_ID_PATTERN,
  STORED_PREFIX_LENGTH,
  storedPrefixOf,
} from './data-cipher';

interface EncryptedColumn {
  tableName: string;
  columnName: string;
}

// Under the API's own query limit, so Postgres stops the query instead of the client abandoning it.
const STARTUP_TIME_LIMIT_MS = 3_000;
const VALUES_SAMPLED_FOR_KEY_IDS = 1_000;
const KEY_IDS_LISTED = 3;

const logger = new Logger('StoredDataKey');

export class StoredDataKeyMismatchError extends Error {
  constructor(currentKeyId: string, storedKeyIds: string[]) {
    super(
      `DATA_ENCRYPTION_KEY does not match the stored data: it is key ${currentKeyId}, and the data was encrypted with key ${listKeyIds(storedKeyIds)}`,
    );
  }
}

@Injectable()
export class StoredDataKeyCheck implements OnModuleInit {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly cipher: DataCipher,
  ) {}

  onModuleInit(): Promise<void> {
    return requireKeyMatchesStoredData(
      this.dataSource,
      this.cipher,
      STARTUP_TIME_LIMIT_MS,
    );
  }
}

export async function requireKeyMatchesStoredData(
  dataSource: DataSource,
  { keyId }: DataCipher,
  queryTimeLimitMs: number,
): Promise<void> {
  const unreadableKeyIds = await dataSource
    .transaction(async (manager) => {
      await manager.query(`SET LOCAL statement_timeout = ${queryTimeLimitMs}`);
      return findKeyIdsIfNoneIsCurrent(manager, keyId);
    })
    .catch(warnThatKeyWasNotChecked);
  if (unreadableKeyIds.length > 0) {
    throw new StoredDataKeyMismatchError(keyId, unreadableKeyIds);
  }
}

// Only a clear mismatch may stop the API: with the right key, a slow check would otherwise take the site down.
function warnThatKeyWasNotChecked(error: unknown): string[] {
  logger.warn(
    `Could not check DATA_ENCRYPTION_KEY against the stored data, going on without: ${String(error)}`,
  );
  return [];
}

// One readable value is enough: a damaged value can name a key that never existed.
async function findKeyIdsIfNoneIsCurrent(
  manager: EntityManager,
  currentKeyId: string,
): Promise<string[]> {
  const encryptedColumns = await findEncryptedColumns(manager);
  if (
    encryptedColumns.length === 0 ||
    (await isAnyValueUnderKey(manager, encryptedColumns, currentKeyId))
  ) {
    return [];
  }
  return findMostCommonKeyIds(manager, encryptedColumns);
}

// Asked of the database rather than the entities, because this also runs before migrations have.
function findEncryptedColumns(
  manager: EntityManager,
): Promise<EncryptedColumn[]> {
  return manager.query(
    `SELECT table_name AS "tableName", column_name AS "columnName"
     FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND data_type = 'text'
       AND starts_with(column_name, 'encrypted_')
     ORDER BY pg_relation_size(format('%I.%I', table_schema, table_name)::regclass), ordinal_position`,
  );
}

async function isAnyValueUnderKey(
  manager: EntityManager,
  encryptedColumns: EncryptedColumn[],
  keyId: string,
): Promise<boolean> {
  const matches: unknown[] = await manager.query(
    `SELECT 1 FROM (${selectPrefixes(manager, encryptedColumns)}) AS stored WHERE prefix = $1 LIMIT 1`,
    [storedPrefixOf(keyId)],
  );
  return matches.length > 0;
}

async function findMostCommonKeyIds(
  manager: EntityManager,
  encryptedColumns: EncryptedColumn[],
): Promise<string[]> {
  const rows: { keyId: string }[] = await manager.query(
    `SELECT substring(prefix FROM $1::text) AS "keyId"
     FROM (
       SELECT prefix FROM (${selectPrefixes(manager, encryptedColumns)}) AS stored
       WHERE prefix ~ $1::text
       LIMIT ${VALUES_SAMPLED_FOR_KEY_IDS}
     ) AS sampled
     GROUP BY "keyId"
     ORDER BY count(*) DESC, "keyId"`,
    [STORED_KEY_ID_PATTERN],
  );
  return rows.map(({ keyId }) => keyId);
}

// left() reads only the start of a long value, where comparing the whole column would read every message.
function selectPrefixes(
  { connection: { driver } }: EntityManager,
  encryptedColumns: EncryptedColumn[],
): string {
  return encryptedColumns
    .map(
      ({ tableName, columnName }) =>
        `SELECT left(${driver.escape(columnName)}, ${STORED_PREFIX_LENGTH}) AS prefix FROM ${driver.escape(tableName)}`,
    )
    .join(' UNION ALL ');
}

function listKeyIds(keyIds: string[]): string {
  const listed = keyIds.slice(0, KEY_IDS_LISTED).join(', ');
  const unlistedCount = keyIds.length - KEY_IDS_LISTED;
  return unlistedCount > 0 ? `${listed} and ${unlistedCount} more` : listed;
}
