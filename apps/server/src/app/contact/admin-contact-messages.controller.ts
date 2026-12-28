import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import type { ContactMessage } from '@wayfinder/domain';
import { AdminGuard } from '../auth/admin.guard';
import { ContactMessagesService } from './contact-messages.service';
import { UpdateContactMessageDto } from './dto/update-contact-message.dto';

@Controller('admin/contact-messages')
@UseGuards(AdminGuard)
export class AdminContactMessagesController {
  constructor(private readonly messages: ContactMessagesService) {}

  @Get()
  list(): Promise<ContactMessage[]> {
    return this.messages.listNewestFirst();
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() payload: UpdateContactMessageDto,
  ): Promise<ContactMessage> {
    return this.messages.update(id, payload);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.messages.remove(id);
  }
}
