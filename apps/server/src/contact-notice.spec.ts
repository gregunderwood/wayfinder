import { PassThrough, Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { Logger } from '@nestjs/common';
import { inject } from 'vitest';
import { ContactMessagesService } from './app/contact/contact-messages.service';
import { ContactMessageEntity } from './app/contact/models';
import { DataCipher } from './app/common/data-cipher';
import { runContactNoticeCommand } from './contact-notice';
import { SUCCESS_EXIT_CODE, USAGE_ERROR_EXIT_CODE } from './migrate';
import { useTestDatabase } from './testing/test-database';
import { TEST_DATA_ENCRYPTION_KEY } from './testing/test-secrets';

const ONE_MESSAGE_ID_PER_LINE =
  /^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\n)*$/;
const TYPED = {
  name: 'Ada Example',
  email: 'ada@example.com',
  message: 'Could you build a booking app for our hall?',
};

describe('contact-notice commands', () => {
  const database = useTestDatabase();

  function testEnv(name: string): string | undefined {
    const server = inject('testDatabaseServer');
    return {
      DATABASE_HOST: server.host,
      DATABASE_PORT: String(server.port),
      DATABASE_USER: server.username,
      DATABASE_PASSWORD: server.password,
      DATABASE_NAME: String(database.dataSource.options.database),
    }[name];
  }

  function receiveMessage(): Promise<void> {
    return new ContactMessagesService(
      database.dataSource.getRepository(ContactMessageEntity),
      new DataCipher(TEST_DATA_ENCRYPTION_KEY),
    ).receive(TYPED);
  }

  async function run(
    command: string,
    typedInput = '',
  ): Promise<{ exitCode: number; printed: string }> {
    const output = new PassThrough();
    const exitCode = await runContactNoticeCommand(command, testEnv, {
      input: Readable.from([typedInput]),
      output,
    });
    output.end();
    return { exitCode, printed: await text(output) };
  }

  it('prints one id per waiting message, and nothing the sender typed', async () => {
    await receiveMessage();
    await receiveMessage();

    const { exitCode, printed } = await run('contact-notice:waiting');

    expect(exitCode).toBe(SUCCESS_EXIT_CODE);
    expect(printed).toMatch(ONE_MESSAGE_ID_PER_LINE);
    expect(printed.trim().split('\n')).toHaveLength(2);
  });

  it('prints nothing once the messages it printed are marked announced', async () => {
    await receiveMessage();
    const waiting = await run('contact-notice:waiting');

    const marked = await run('contact-notice:announced', waiting.printed);

    expect(marked).toEqual({ exitCode: SUCCESS_EXIT_CODE, printed: '' });
    expect((await run('contact-notice:waiting')).printed).toBe('');
  });

  it('refuses a command it does not have', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    expect((await run('contact-notice:nope')).exitCode).toBe(
      USAGE_ERROR_EXIT_CODE,
    );
  });
});
