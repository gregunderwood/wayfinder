import { createInterface } from 'node:readline';
import { Logger } from '@nestjs/common';
import { SystemClock } from './app/common/clock';
import { ContactNoticesService } from './app/contact/contact-notices.service';
import { ContactMessageEntity } from './app/contact/models';
import { type EnvLookup, withDatabase } from './database';
import { SUCCESS_EXIT_CODE, USAGE_ERROR_EXIT_CODE } from './migrate';

export const CONTACT_NOTICE_COMMAND_PREFIX = 'contact-notice:';

const logger = new Logger('ContactNotice');

export interface CommandStreams {
  input: NodeJS.ReadableStream;
  output: NodeJS.WritableStream;
}

type ContactNoticeCommand = (
  notices: ContactNoticesService,
  streams: CommandStreams,
) => Promise<void>;

// The host sends the email between the two, so a message is marked only once its notice is accepted.
const CONTACT_NOTICE_COMMANDS: Record<string, ContactNoticeCommand> = {
  waiting: printMessagesToAnnounce,
  announced: markMessagesAnnounced,
};

export function isContactNoticeCommand(command: string): boolean {
  return command.startsWith(CONTACT_NOTICE_COMMAND_PREFIX);
}

export async function runContactNoticeCommand(
  command: string,
  env: EnvLookup,
  streams: CommandStreams,
): Promise<number> {
  const contactNoticeCommand =
    CONTACT_NOTICE_COMMANDS[
      command.slice(CONTACT_NOTICE_COMMAND_PREFIX.length)
    ];
  if (!contactNoticeCommand) {
    logger.error(
      `No such command; use ${Object.keys(CONTACT_NOTICE_COMMANDS)
        .map((name) => CONTACT_NOTICE_COMMAND_PREFIX + name)
        .join(' or ')}`,
    );
    return USAGE_ERROR_EXIT_CODE;
  }

  await withDatabase(env, (dataSource) =>
    contactNoticeCommand(
      new ContactNoticesService(
        dataSource.getRepository(ContactMessageEntity),
        new SystemClock(),
      ),
      streams,
    ),
  );
  return SUCCESS_EXIT_CODE;
}

async function printMessagesToAnnounce(
  notices: ContactNoticesService,
  { output }: CommandStreams,
): Promise<void> {
  for (const messageId of await notices.findMessagesToAnnounce()) {
    output.write(`${messageId}\n`);
  }
}

async function markMessagesAnnounced(
  notices: ContactNoticesService,
  { input }: CommandStreams,
): Promise<void> {
  const messageIds: string[] = [];
  for await (const messageId of createInterface({ input })) {
    messageIds.push(messageId);
  }
  await notices.markAnnounced(messageIds);
}
