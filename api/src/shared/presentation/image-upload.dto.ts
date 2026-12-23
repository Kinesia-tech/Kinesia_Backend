import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import {
  IMAGE_TYPES,
  type ImageType,
  MAX_IMAGE_BYTES,
} from '../domain/image.js';
import { VALIDATION_MESSAGES as M } from './validation-messages.js';

export class ImageUploadDto {
  @ApiProperty({ enum: IMAGE_TYPES })
  @IsIn(IMAGE_TYPES, { message: 'Debe ser una imagen JPG, PNG o WebP.' })
  contentType: ImageType;

  @ApiProperty({ minimum: 1, maximum: MAX_IMAGE_BYTES })
  @Max(MAX_IMAGE_BYTES, { message: 'La imagen no puede pesar más de 2 MB.' })
  @Min(1, { message: M.min(1) })
  @IsInt({ message: M.integer })
  sizeBytes: number;
}

export class UploadUrlDto {
  @ApiProperty({
    description:
      'PUT the file here within 5 minutes, with the same Content-Type and size, and without Authorization',
  })
  uploadUrl: string;

  @ApiProperty({ description: 'Send it back to save the file' })
  key: string;
}
