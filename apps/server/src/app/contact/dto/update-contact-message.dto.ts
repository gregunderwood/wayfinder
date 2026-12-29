import type { UpdateContactMessagePayload } from '@wayfinder/domain';
import { IsBoolean } from 'class-validator';
import { IsOmittable } from '../../common/is-omittable';

export class UpdateContactMessageDto implements UpdateContactMessagePayload {
  @IsOmittable()
  @IsBoolean()
  isRead?: boolean;

  @IsOmittable()
  @IsBoolean()
  isArchived?: boolean;
}
