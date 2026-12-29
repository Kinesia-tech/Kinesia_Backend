import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  Authenticated,
  type AuthenticatedUser,
  CurrentUser,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { CatalogService } from '../application/catalog.service.js';
import { DictionaryService } from '../application/dictionary.service.js';
import {
  CategoryDto,
  ContentDto,
  ContentPageDto,
  LevelSummaryDto,
  ListCategoriesDto,
  ListContentsDto,
} from './content.dto.js';
import { toContentDto } from './content.presenter.js';

const errorBody = { type: ErrorResponseDto };

/** The dictionary is always open, whatever the level (DEC-13). */
@Authenticated()
@ApiTags('learning')
@ApiBadRequestResponse(errorBody)
@Controller()
export class ContentController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly dictionary: DictionaryService,
  ) {}

  @Get('levels')
  @ApiOperation({ summary: 'Levels with your progress' })
  @ApiOkResponse({ type: [LevelSummaryDto] })
  levels(@CurrentUser() user: AuthenticatedUser): Promise<LevelSummaryDto[]> {
    return this.catalog.listLevels(user.id);
  }

  @Get('categories')
  @ApiOperation({ summary: 'Categories with your progress' })
  @ApiOkResponse({ type: [CategoryDto] })
  categories(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListCategoriesDto,
  ): Promise<CategoryDto[]> {
    return this.catalog.listCategories(user.id, query.level);
  }

  @Get('contents')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Published contents, in the order of the catalog' })
  @ApiOkResponse({ type: ContentPageDto })
  async contents(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListContentsDto,
  ): Promise<ContentPageDto> {
    const page = await this.dictionary.searchPublished(
      user.id,
      {
        levelCode: query.level,
        categoryId: query.categoryId,
        type: query.type,
        search: query.search || undefined,
      },
      { page: query.page, pageSize: query.pageSize },
    );
    return { ...page, items: page.items.map(toContentDto) };
  }

  @Get('contents/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'One published content' })
  @ApiOkResponse({ type: ContentDto })
  @ApiNotFoundResponse(errorBody)
  async content(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ContentDto> {
    return toContentDto(await this.dictionary.getPublished(user.id, id));
  }

  @Post('contents/:id/practice')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark it as practiced. It does not give points' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse(errorBody)
  async practice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.dictionary.markPracticed(user.id, id);
  }
}
