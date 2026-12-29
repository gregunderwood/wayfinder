import {
  CONTACT_EMAIL_MAX_LENGTH,
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_NAME_MAX_LENGTH,
  CONTACT_PHONE_MAX_LENGTH,
  type SendContactMessagePayload,
} from '@wayfinder/domain';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const HAS_VISIBLE_TEXT = /\S/;

export class SendContactMessageDto implements SendContactMessagePayload {
  @IsString()
  @Matches(HAS_VISIBLE_TEXT, { message: 'name must not be blank' })
  @MaxLength(CONTACT_NAME_MAX_LENGTH)
  name!: string;

  @IsEmail()
  @MaxLength(CONTACT_EMAIL_MAX_LENGTH)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(CONTACT_PHONE_MAX_LENGTH)
  phone?: string;

  @IsString()
  @Matches(HAS_VISIBLE_TEXT, { message: 'message must not be blank' })
  @MaxLength(CONTACT_MESSAGE_MAX_LENGTH)
  message!: string;

  @IsOptional()
  @IsString()
  subject?: string;
}
