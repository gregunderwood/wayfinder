import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  CONTACT_MESSAGES_PER_WINDOW,
  CONTACT_RATE_WINDOW_MINUTES,
} from '@wayfinder/domain';
import { ContactMessagesService } from './contact-messages.service';
import { SendContactMessageDto } from './dto/send-contact-message.dto';

const MINUTE_MS = 60_000;
const CONTACT_RATE_LIMIT = {
  limit: CONTACT_MESSAGES_PER_WINDOW,
  ttl: CONTACT_RATE_WINDOW_MINUTES * MINUTE_MS,
};

@Controller('contact-messages')
export class ContactMessagesController {
  constructor(private readonly messages: ContactMessagesService) {}

  @Post()
  @Throttle({ default: CONTACT_RATE_LIMIT })
  send(@Body() payload: SendContactMessageDto): Promise<void> {
    return this.messages.receive(payload);
  }
}
