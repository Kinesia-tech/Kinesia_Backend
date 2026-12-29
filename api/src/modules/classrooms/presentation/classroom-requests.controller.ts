import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import {
  Authenticated,
  type AuthenticatedUser,
  CurrentUser,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { PaginationQueryDto } from '../../../shared/presentation/pagination-query.dto.js';
import { CLASSROOM_CODE_RATE_LIMIT } from '../../../shared/presentation/rate-limits.js';
import { UserRateLimit } from '../../../shared/presentation/user-rate-limit.js';
import { ClassroomRequestService } from '../application/classroom-request.service.js';
import { ClassroomRequestType } from '../domain/classroom-request.js';
import {
  CreateRequestDto,
  MyRequestDto,
  MyRequestPageDto,
  RequestForReviewDto,
} from './classrooms.dto.js';
import { toRequestDto } from './classrooms.presenter.js';

const errorBody = { type: ErrorResponseDto };
const REVIEW_CONFLICTS =
  'REQUEST_ALREADY_RESOLVED, ACCOUNT_NOT_ACTIVE or STAFF_CANNOT_JOIN';

/** The service checks who may see or answer each request. */
@Authenticated()
@ApiTags('classroom requests')
@ApiBadRequestResponse(errorBody)
@Controller('classroom-requests')
export class ClassroomRequestsController {
  constructor(private readonly requests: ClassroomRequestService) {}

  @UserRateLimit(CLASSROOM_CODE_RATE_LIMIT)
  @Post()
  @ApiOperation({ summary: 'Ask to join or leave a classroom' })
  @ApiCreatedResponse({ type: MyRequestDto })
  @ApiNotFoundResponse({
    ...errorBody,
    description: 'CLASSROOM_CODE_NOT_FOUND or NOT_FOUND',
  })
  @ApiConflictResponse({
    ...errorBody,
    description:
      'REQUEST_ALREADY_PENDING, ALREADY_ENROLLED or STAFF_CANNOT_JOIN',
  })
  @ApiTooManyRequestsResponse(errorBody)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateRequestDto,
  ): Promise<MyRequestDto> {
    const message = body.message ?? null;
    // The DTO requires the field that goes with each type.
    const request =
      body.type === ClassroomRequestType.Join
        ? this.requests.askToJoin(user.id, body.classroomCode ?? '', message)
        : this.requests.askToLeave(user.id, body.classroomId ?? '', message);
    return toRequestDto(await request);
  }

  @Get('me')
  @ApiOperation({ summary: 'Your requests, newest first' })
  @ApiOkResponse({ type: MyRequestPageDto })
  async listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ): Promise<MyRequestPageDto> {
    const page = await this.requests.listMine(user.id, {
      page: query.page,
      pageSize: query.pageSize,
    });
    return { ...page, items: page.items.map(toRequestDto) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cancel your own pending request' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'REQUEST_ALREADY_RESOLVED',
  })
  async cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.requests.cancel(user.id, id);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve it: its teachers and the institution' })
  @ApiOkResponse({ type: RequestForReviewDto })
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({ ...errorBody, description: REVIEW_CONFLICTS })
  async approve(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RequestForReviewDto> {
    return toRequestDto(await this.requests.approve(actor, id));
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject it. The person can ask again' })
  @ApiOkResponse({ type: RequestForReviewDto })
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'REQUEST_ALREADY_RESOLVED',
  })
  async reject(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RequestForReviewDto> {
    return toRequestDto(await this.requests.reject(actor, id));
  }
}
