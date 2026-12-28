import { ValidateIf } from 'class-validator';

// Unlike IsOptional, lets an absent field through but still rejects null.
export const IsOmittable = (): PropertyDecorator =>
  ValidateIf((_payload, value) => value !== undefined);
