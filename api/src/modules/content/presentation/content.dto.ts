import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IMAGE_TYPES } from '../../../shared/domain/image.js';
import { MAX_VIDEO_BYTES, VIDEO_TYPE } from '../../../shared/domain/video.js';
import {
  IfNotCleared,
  IfPresent,
} from '../../../shared/presentation/optional.decorators.js';
import { PaginationQueryDto } from '../../../shared/presentation/pagination-query.dto.js';
import { Trim } from '../../../shared/presentation/trim.decorator.js';
import { VALIDATION_MESSAGES as M } from '../../../shared/presentation/validation-messages.js';
import type { FilePurpose } from '../application/content-files.service.js';
import { LevelCode } from '../domain/catalog.js';
import {
  ContentMotion,
  ContentStatus,
  ContentType,
  MAX_PHRASE_COMPONENTS,
} from '../domain/content.js';
import { MAX_CONTENT_SLUG, SLUG_PATTERN } from '../domain/slug.js';

const CATEGORY_NAME_MAX = 100;
const DESCRIPTION_MAX = 1000;
const LABEL_MAX = 150;
const REVIEWER_MAX = 120;
const KEY_MAX = 200;
const POSITION_MAX = 10_000;
const PURPOSES: FilePurpose[] = ['VIDEO', 'THUMBNAIL'];
const FILE_TYPES = [VIDEO_TYPE, ...IMAGE_TYPES];

const oneOf = (values: object, message: string) =>
  IsIn(Object.values(values), { message });
const IsPosition = () => (target: object, property: string) => {
  Max(POSITION_MAX, { message: M.max(POSITION_MAX) })(target, property);
  Min(1, { message: M.min(1) })(target, property);
  IsInt({ message: M.integer })(target, property);
};

// ---- Input

export class CreateCategoryDto {
  @ApiProperty({ enum: LevelCode })
  @oneOf(LevelCode, 'Nivel no válido.')
  levelCode: LevelCode;

  @ApiProperty({ maxLength: CATEGORY_NAME_MAX })
  @Trim()
  @MaxLength(CATEGORY_NAME_MAX, { message: M.maxLength(CATEGORY_NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  name: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: DESCRIPTION_MAX,
  })
  @Trim()
  @IfNotCleared()
  @MaxLength(DESCRIPTION_MAX, { message: M.maxLength(DESCRIPTION_MAX) })
  @IsString({ message: M.text })
  description?: string | null;

  @ApiPropertyOptional({ minimum: 1, description: 'Last when absent' })
  @IfPresent()
  @IsPosition()
  position?: number;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto, {
  skipNullProperties: false,
}) {}

export class UploadFileDto {
  @ApiProperty({ enum: PURPOSES })
  @IsIn(PURPOSES, { message: 'Debe ser VIDEO o THUMBNAIL.' })
  purpose: FilePurpose;

  @ApiProperty({
    enum: FILE_TYPES,
    description: 'MP4 for a video, JPG, PNG or WebP for a thumbnail',
  })
  @IsIn(FILE_TYPES, { message: 'Tipo de archivo no válido.' })
  contentType: string;

  @ApiProperty({
    minimum: 1,
    maximum: MAX_VIDEO_BYTES,
    description: '10 MB for a video, 2 MB for a thumbnail',
  })
  @Max(MAX_VIDEO_BYTES, { message: 'El video no puede pesar más de 10 MB.' })
  @Min(1, { message: M.min(1) })
  @IsInt({ message: M.integer })
  sizeBytes: number;
}

export class CreateContentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID(undefined, { message: 'Identificador no válido.' })
  categoryId: string;

  @ApiProperty({ maxLength: LABEL_MAX, example: 'Buenos días' })
  @Trim()
  @MaxLength(LABEL_MAX, { message: M.maxLength(LABEL_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  label: string;

  @ApiPropertyOptional({
    example: 'buenos-dias',
    description: 'Generated from the text when absent',
  })
  @IfPresent()
  @Matches(SLUG_PATTERN, {
    message: 'Usa minúsculas sin tilde, números y guiones, como buenos-dias.',
  })
  @MaxLength(MAX_CONTENT_SLUG, { message: M.maxLength(MAX_CONTENT_SLUG) })
  slug?: string;

  @ApiProperty({ enum: ContentType })
  @oneOf(ContentType, 'Tipo no válido.')
  type: ContentType;

  @ApiPropertyOptional({ enum: ContentMotion, default: ContentMotion.Static })
  @IfPresent()
  @oneOf(ContentMotion, 'Movimiento no válido.')
  motion?: ContentMotion;

  @ApiPropertyOptional({ default: false })
  @IfPresent()
  @IsBoolean({ message: M.boolean })
  supportsCamera?: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'The key returned by /admin/uploads. Needed to publish',
  })
  @IfNotCleared()
  @MaxLength(KEY_MAX, { message: M.maxLength(KEY_MAX) })
  @IsString({ message: M.text })
  videoKey?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IfNotCleared()
  @MaxLength(KEY_MAX, { message: M.maxLength(KEY_MAX) })
  @IsString({ message: M.text })
  thumbnailKey?: string | null;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'Signs of a phrase, in the order of the LSC. Can be repeated',
  })
  @IfPresent()
  @IsUUID(undefined, { each: true, message: 'Identificador no válido.' })
  @ArrayMaxSize(MAX_PHRASE_COMPONENTS, {
    message: `Una frase puede tener máximo ${MAX_PHRASE_COMPONENTS} señas.`,
  })
  @IsArray({ message: 'Debe ser una lista.' })
  componentIds?: string[];
}

export class UpdateContentDto extends PartialType(CreateContentDto, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional({
    minimum: 1,
    description: 'Order inside its category',
  })
  @IfPresent()
  @IsPosition()
  position?: number;
}

export class PublishContentDto {
  @ApiPropertyOptional({
    maxLength: REVIEWER_MAX,
    description: 'Who confirmed that the video shows the right sign',
  })
  @Trim()
  @IsOptional()
  @MaxLength(REVIEWER_MAX, { message: M.maxLength(REVIEWER_MAX) })
  @IsString({ message: M.text })
  reviewerName?: string;
}

export class ListCategoriesDto {
  @ApiPropertyOptional({ enum: LevelCode })
  @IsOptional()
  @oneOf(LevelCode, 'Nivel no válido.')
  level?: LevelCode;
}

export class ListContentsDto extends IntersectionType(
  PaginationQueryDto,
  ListCategoriesDto,
) {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID(undefined, { message: 'Identificador no válido.' })
  categoryId?: string;

  @ApiPropertyOptional({ enum: ContentType })
  @IsOptional()
  @oneOf(ContentType, 'Tipo no válido.')
  type?: ContentType;

  @ApiPropertyOptional({
    description: 'Part of the text, with or without accents',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.normalize('NFC').trim() : value,
  )
  @IsOptional()
  @MaxLength(100, { message: M.maxLength(100) })
  @IsString({ message: M.text })
  search?: string;
}

export class ListAdminContentsDto extends ListContentsDto {
  @ApiPropertyOptional({ enum: ContentStatus })
  @IsOptional()
  @oneOf(ContentStatus, 'Estado no válido.')
  status?: ContentStatus;
}

// ---- Output

class TotalsDto {
  @ApiProperty({ description: 'Only published contents' })
  totalContents: number;

  @ApiProperty()
  practicedContents: number;

  @ApiProperty()
  masteredContents: number;
}

export class LevelSummaryDto extends TotalsDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: LevelCode })
  code: LevelCode;

  @ApiProperty()
  name: string;

  @ApiProperty({ description: 'Rounded down' })
  masteredPercent: number;
}

class CategoryBaseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'abecedario' })
  slug: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty()
  position: number;

  @ApiProperty({ enum: LevelCode })
  levelCode: LevelCode;
}

export class CategoryDto extends IntersectionType(CategoryBaseDto, TotalsDto) {}

export class AdminCategoryDto extends CategoryBaseDto {
  @ApiProperty()
  draftCount: number;

  @ApiProperty()
  publishedCount: number;

  @ApiProperty()
  archivedCount: number;
}

class CategoryReferenceDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;
}

class PhraseComponentDto {
  @ApiProperty({ description: 'Order in LSC, from 1' })
  position: number;

  @ApiProperty({ format: 'uuid' })
  contentId: string;

  @ApiProperty()
  label: string;
}

class ContentProgressDto {
  @ApiProperty()
  practiced: boolean;

  @ApiProperty()
  mastered: boolean;
}

export class ContentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'buenos-dias' })
  slug: string;

  @ApiProperty()
  label: string;

  @ApiProperty({ enum: ContentType })
  type: ContentType;

  @ApiProperty({ enum: ContentMotion })
  motion: ContentMotion;

  @ApiProperty()
  supportsCamera: boolean;

  @ApiProperty({ enum: LevelCode })
  levelCode: LevelCode;

  @ApiProperty({ type: CategoryReferenceDto })
  category: CategoryReferenceDto;

  @ApiProperty({ description: 'Valid for 60 minutes: do not store it' })
  videoUrl: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Valid for 15 minutes: do not store it',
  })
  thumbnailUrl: string | null;

  @ApiProperty({ type: ContentProgressDto })
  progress: ContentProgressDto;

  @ApiPropertyOptional({
    type: [PhraseComponentDto],
    description: 'Only in phrases',
  })
  components?: PhraseComponentDto[];
}

export class AdminContentDto extends OmitType(ContentDto, [
  'progress',
  'videoUrl',
  'components',
]) {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Valid for 60 minutes: do not store it',
  })
  videoUrl: string | null;

  @ApiProperty({ type: [PhraseComponentDto] })
  components: PhraseComponentDto[];

  @ApiProperty({ enum: ContentStatus })
  status: ContentStatus;

  @ApiProperty({ type: String, nullable: true })
  reviewerName: string | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Not null: the slug and the type no longer change',
  })
  publishedAt: string | null;

  @ApiProperty()
  position: number;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}

class PageDto {
  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;

  @ApiProperty()
  total: number;
}

export class ContentPageDto extends PageDto {
  @ApiProperty({ type: [ContentDto] })
  items: ContentDto[];
}

export class AdminContentPageDto extends PageDto {
  @ApiProperty({ type: [AdminContentDto] })
  items: AdminContentDto[];
}
