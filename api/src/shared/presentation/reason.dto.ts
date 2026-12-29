import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from './trim.decorator.js';
import { VALIDATION_MESSAGES as M } from './validation-messages.js';

const REASON_MAX = 300;

export class ReasonDto {
  @ApiPropertyOptional({
    maxLength: REASON_MAX,
    description: 'Kept in the audit log',
  })
  @Trim()
  @IsOptional()
  @MaxLength(REASON_MAX, { message: M.maxLength(REASON_MAX) })
  @IsString({ message: M.text })
  reason?: string;
}
