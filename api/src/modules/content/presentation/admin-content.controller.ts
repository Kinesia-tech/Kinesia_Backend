import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  AdminOnly,
  type AuthenticatedUser,
  CurrentUser,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { UploadUrlDto } from '../../../shared/presentation/image-upload.dto.js';
import { CatalogService } from '../application/catalog.service.js';
import { ContentAdministrationService } from '../application/content-administration.service.js';
import { ContentFilesService } from '../application/content-files.service.js';
import { DictionaryService } from '../application/dictionary.service.js';
import {
  AdminCategoryDto,
  AdminContentDto,
  AdminContentPageDto,
  CreateCategoryDto,
  CreateContentDto,
  ListAdminContentsDto,
  PublishContentDto,
  UpdateCategoryDto,
  UpdateContentDto,
  UploadFileDto,
} from './content.dto.js';
import { toAdminContentDto } from './content.presenter.js';

const errorBody = { type: ErrorResponseDto };

@ApiTags('admin: content')
@AdminOnly()
@ApiBadRequestResponse(errorBody)
@ApiServiceUnavailableResponse({
  ...errorBody,
  description: 'STORAGE_UNAVAILABLE',
})
@Controller('admin')
export class AdminContentController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly files: ContentFilesService,
    private readonly administration: ContentAdministrationService,
    private readonly dictionary: DictionaryService,
  ) {}

  @Get('categories')
  @ApiOperation({ summary: 'Categories, with how many contents they have' })
  @ApiOkResponse({ type: [AdminCategoryDto] })
  categories(): Promise<AdminCategoryDto[]> {
    return this.catalog.listForAdministrator();
  }

  @Post('categories')
  @ApiOperation({ summary: 'Create a category' })
  @ApiCreatedResponse({ type: AdminCategoryDto })
  @ApiConflictResponse({ ...errorBody, description: 'CATEGORY_TAKEN' })
  createCategory(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: CreateCategoryDto,
  ): Promise<AdminCategoryDto> {
    return this.catalog.createCategory(actor.id, body);
  }

  @Patch('categories/:id')
  @ApiOperation({ summary: 'Change a category. Its slug stays' })
  @ApiOkResponse({ type: AdminCategoryDto })
  @ApiNotFoundResponse(errorBody)
  updateCategory(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateCategoryDto,
  ): Promise<AdminCategoryDto> {
    return this.catalog.updateCategory(actor.id, id, body);
  }

  @Post('uploads')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get a URL to upload a video or a thumbnail' })
  @ApiCreatedResponse({ type: UploadUrlDto })
  upload(@Body() body: UploadFileDto): Promise<UploadUrlDto> {
    return this.files.startUpload(body.purpose, {
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
    });
  }

  @Get('contents')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Contents in any status' })
  @ApiOkResponse({ type: AdminContentPageDto })
  async contents(
    @Query() query: ListAdminContentsDto,
  ): Promise<AdminContentPageDto> {
    const page = await this.dictionary.searchAll(
      {
        status: query.status,
        levelCode: query.level,
        categoryId: query.categoryId,
        type: query.type,
        search: query.search || undefined,
      },
      { page: query.page, pageSize: query.pageSize },
    );
    return { ...page, items: page.items.map(toAdminContentDto) };
  }

  @Get('contents/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'One content in any status' })
  @ApiOkResponse({ type: AdminContentDto })
  @ApiNotFoundResponse(errorBody)
  content(@Param('id', ParseUUIDPipe) id: string): Promise<AdminContentDto> {
    return this.view(id);
  }

  @Post('contents')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create a content, as a draft' })
  @ApiCreatedResponse({ type: AdminContentDto })
  @ApiConflictResponse({ ...errorBody, description: 'SLUG_TAKEN' })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: CreateContentDto,
  ): Promise<AdminContentDto> {
    const { id } = await this.administration.create(actor.id, body);
    return this.view(id);
  }

  @Patch('contents/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Change a content. A new video sends it back to draft',
  })
  @ApiOkResponse({ type: AdminContentDto })
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description:
      'SLUG_TAKEN, SLUG_AND_TYPE_FIXED, CONTENT_IN_PUBLISHED_PHRASE or PHRASE_NOT_READY',
  })
  async update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateContentDto,
  ): Promise<AdminContentDto> {
    await this.administration.update(actor.id, id, body);
    return this.view(id);
  }

  @Post('contents/:id/publish')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Publish a draft, or an archived content again' })
  @ApiOkResponse({ type: AdminContentDto })
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'CONTENT_WITHOUT_VIDEO or PHRASE_NOT_READY',
  })
  async publish(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    // The body is optional.
    @Body() body?: PublishContentDto,
  ): Promise<AdminContentDto> {
    await this.administration.publish(actor.id, id, body?.reviewerName || null);
    return this.view(id);
  }

  @Post('contents/:id/archive')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Take it out of the dictionary and the games' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'CONTENT_IN_PUBLISHED_PHRASE',
  })
  async archive(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.administration.archive(actor.id, id);
  }

  private async view(id: string): Promise<AdminContentDto> {
    return toAdminContentDto(await this.dictionary.getAny(id));
  }
}
