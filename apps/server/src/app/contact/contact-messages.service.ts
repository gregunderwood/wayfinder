import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ApiErrorCode,
  type ContactMessage,
  type ReadableContactMessage,
  type SendContactMessagePayload,
  type UpdateContactMessagePayload,
} from '@wayfinder/domain';
import { Repository } from 'typeorm';
import { DataCipher, DecryptionError } from '../common/data-cipher';
import { ContactMessageEntity } from './models';

type TypedBySender = Pick<
  ReadableContactMessage,
  'name' | 'email' | 'phone' | 'message'
>;

@Injectable()
export class ContactMessagesService {
  private readonly logger = new Logger(ContactMessagesService.name);

  constructor(
    @InjectRepository(ContactMessageEntity)
    private readonly messages: Repository<ContactMessageEntity>,
    private readonly cipher: DataCipher,
  ) {}

  async receive(payload: SendContactMessagePayload): Promise<void> {
    if (isCaughtInSpamTrap(payload)) {
      return;
    }
    await this.messages.insert({
      encryptedName: this.cipher.encrypt(payload.name),
      encryptedEmail: this.cipher.encrypt(payload.email),
      encryptedPhone: payload.phone ? this.cipher.encrypt(payload.phone) : null,
      encryptedMessage: this.cipher.encrypt(payload.message),
    });
  }

  async listNewestFirst(): Promise<ContactMessage[]> {
    const messages = await this.messages.find({ order: { createdAt: 'DESC' } });
    return messages.map((message) => this.toContactMessage(message));
  }

  async update(
    id: string,
    { isRead, isArchived }: UpdateContactMessagePayload,
  ): Promise<ContactMessage> {
    if (isRead !== undefined || isArchived !== undefined) {
      await this.messages.update(id, { isRead, isArchived });
    }
    const message = await this.messages.findOneBy({ id });
    if (!message) {
      throw messageNotFound();
    }
    return this.toContactMessage(message);
  }

  async remove(id: string): Promise<void> {
    const { affected } = await this.messages.delete({ id });
    if (!affected) {
      throw messageNotFound();
    }
  }

  private toContactMessage(message: ContactMessageEntity): ContactMessage {
    const stored = {
      id: message.id,
      receivedAt: message.createdAt.toISOString(),
      isRead: message.isRead,
      isArchived: message.isArchived,
    };
    try {
      return { ...stored, isReadable: true, ...this.decryptTyped(message) };
    } catch (error) {
      if (!(error instanceof DecryptionError)) {
        throw error;
      }
      this.logger.error(
        `Contact message ${message.id} cannot be decrypted: ${error.failure}`,
      );
      return { ...stored, isReadable: false };
    }
  }

  private decryptTyped(message: ContactMessageEntity): TypedBySender {
    return {
      name: this.cipher.decrypt(message.encryptedName),
      email: this.cipher.decrypt(message.encryptedEmail),
      ...(message.encryptedPhone && {
        phone: this.cipher.decrypt(message.encryptedPhone),
      }),
      message: this.cipher.decrypt(message.encryptedMessage),
    };
  }
}

function isCaughtInSpamTrap({ subject }: SendContactMessagePayload): boolean {
  return !!subject;
}

function messageNotFound(): NotFoundException {
  return new NotFoundException({
    code: ApiErrorCode.NotFound,
    message: 'There is no such message',
  });
}
