import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AdminContactMessagesController } from './admin-contact-messages.controller';
import { ContactMessagesController } from './contact-messages.controller';
import { ContactMessagesService } from './contact-messages.service';
import { ContactMessageEntity } from './models';

@Module({
  imports: [TypeOrmModule.forFeature([ContactMessageEntity]), AuthModule],
  controllers: [ContactMessagesController, AdminContactMessagesController],
  providers: [ContactMessagesService],
})
export class ContactModule {}
