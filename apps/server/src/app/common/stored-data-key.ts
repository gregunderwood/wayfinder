import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DataCipher, STORED_KEY_ID_PATTERN } from './data-cipher';

interface EncryptedColumn {
  tableName: string;
  columnName: string;
}

const logger = new Logger('StoredDataKey');

export class StoredDataKeyMismatchError extends Error {
  constructor(currentKeyId: string, storedKeyIds: string[]) {
    super(
      `DATA_ENCRYPTION_KEY does not match the stored data: it is key ${currentKeyId}, and the data was encrypted with key ${storedKeyIds.join(', ')}`,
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
    return requireKeyMatchesStoredData(this.dataSource, this.cipher);
  }
}

export async function requireKeyMatchesStoredData(
  dataSource: DataSource,
  { keyId }: DataCipher,
): Promise<void> {
  const storedKeyIds = await findStoredKeyIds(dataSource);
  if (isWrongKey(keyId, storedKeyIds)) {
    throw new StoredDataKeyMismatchError(keyId, storedKeyIds);
  }
  warnAboutOtherKeys(keyId, storedKeyIds);
}

// Reading any value is enough: one damaged value can name a key that never existed.
export function isWrongKey(
  currentKeyId: string,
  storedKeyIds: string[],
): boolean {
  return storedKeyIds.length > 0 && !storedKeyIds.includes(currentKeyId);
}

function warnAboutOtherKeys(
  currentKeyId: string,
  storedKeyIds: string[],
): void {
  const otherKeyIds = storedKeyIds.filter((keyId) => keyId !== currentKeyId);
  if (otherKeyIds.length > 0) {
    logger.warn(
      `Some stored values name another key and cannot be read: ${otherKeyIds.join(', ')}`,
    );
  }
}

async function findStoredKeyIds(dataSource: DataSource): Promise<string[]> {
  const encryptedColumns = await findEncryptedColumns(dataSource);
  if (encryptedColumns.length === 0) {
    return [];
  }
  const keyIdsOfEachColumn = encryptedColumns
    .map((column) => selectKeyIds(dataSource, column))
    .join(' UNION ALL ');
  const rows: { keyId: string }[] = await dataSource.query(
    `SELECT DISTINCT "keyId" FROM (${keyIdsOfEachColumn}) AS stored WHERE "keyId" IS NOT NULL ORDER BY "keyId"`,
    [STORED_KEY_ID_PATTERN],
  );
  return rows.map(({ keyId }) => keyId);
}

// Asked of the database rather than the entities, because this also runs before migrations have.
function findEncryptedColumns(
  dataSource: DataSource,
): Promise<EncryptedColumn[]> {
  return dataSource.query(
    `SELECT table_name AS "tableName", column_name AS "columnName"
     FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND data_type = 'text'
       AND starts_with(column_name, 'encrypted_')`,
  );
}

function selectKeyIds(
  { driver }: DataSource,
  { tableName, columnName }: EncryptedColumn,
): string {
  return `SELECT substring(${driver.escape(columnName)} FROM CAST($1 AS text)) AS "keyId" FROM ${driver.escape(tableName)}`;
}
