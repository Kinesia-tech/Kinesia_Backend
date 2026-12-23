import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  type PageRequest,
} from '../domain/page.js';
import { VALIDATION_MESSAGES } from './validation-messages.js';

export class PaginationQueryDto implements PageRequest {
  @ApiPropertyOptional({ minimum: 1, default: DEFAULT_PAGE })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: VALIDATION_MESSAGES.integer })
  @Min(1, { message: VALIDATION_MESSAGES.min(1) })
  page: number = DEFAULT_PAGE;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
    default: DEFAULT_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: VALIDATION_MESSAGES.integer })
  @Min(1, { message: VALIDATION_MESSAGES.min(1) })
  @Max(MAX_PAGE_SIZE, {
    message: VALIDATION_MESSAGES.max(MAX_PAGE_SIZE),
  })
  pageSize: number = DEFAULT_PAGE_SIZE;
}
