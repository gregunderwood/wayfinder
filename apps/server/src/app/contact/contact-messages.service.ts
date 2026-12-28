import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ApiErrorCode,
  type ContactMessage,
  type SendContactMessagePayload,
  type UpdateContactMessagePayload,
} from '@wayfinder/domain';
import { Repository } from 'typeorm';
import { DataCipher } from '../common/data-cipher';
import { ContactMessageEntity } from './models';

@Injectable()
export class ContactMessagesService {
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
    return {
      id: message.id,
      name: this.cipher.decrypt(message.encryptedName),
      email: this.cipher.decrypt(message.encryptedEmail),
      ...(message.encryptedPhone && {
        phone: this.cipher.decrypt(message.encryptedPhone),
      }),
      message: this.cipher.decrypt(message.encryptedMessage),
      receivedAt: message.createdAt.toISOString(),
      isRead: message.isRead,
      isArchived: message.isArchived,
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
