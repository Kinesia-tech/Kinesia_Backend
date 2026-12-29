import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  AdminOnly,
  type AuthenticatedUser,
  CurrentUser,
} from '../../../shared/presentation/access.decorators.js';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { ReasonDto } from '../../../shared/presentation/reason.dto.js';
import { AccountService } from '../application/account.service.js';
import { ListUsersUseCase } from '../application/list-users.use-case.js';
import { PlatformRole, type User, UserStatus } from '../domain/user.js';
import {
  AdminUserDto,
  AdminUserPageDto,
  ChangeStatusDto,
  ListUsersDto,
} from './users.dto.js';

const errorBody = { type: ErrorResponseDto };

@ApiTags('admin: users')
@AdminOnly()
@ApiBadRequestResponse(errorBody)
@Controller('admin/users')
export class AdminUsersController {
  constructor(
    private readonly listUsers: ListUsersUseCase,
    private readonly accounts: AccountService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List accounts, newest first' })
  @ApiOkResponse({ type: AdminUserPageDto })
  async list(@Query() query: ListUsersDto): Promise<AdminUserPageDto> {
    const page = await this.listUsers.execute(
      {
        status: query.status,
        platformRole: Object.values(PlatformRole).find(
          (role) => role === query.role,
        ),
        membershipRole: Object.values(MembershipRole).find(
          (role) => role === query.role,
        ),
        search: query.search || undefined,
      },
      { page: query.page, pageSize: query.pageSize },
    );
    return { ...page, items: page.items.map(toAdminUser) };
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Suspend, ban or reactivate an account' })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'OWN_ACCOUNT or ACCOUNT_DELETED',
  })
  async changeStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeStatusDto,
  ): Promise<AdminUserDto> {
    return toAdminUser(
      await this.accounts.changeAsAdministrator({
        actorId: actor.id,
        userId: id,
        status: body.status,
        reason: body.reason || null,
      }),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an account. It can be reactivated' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'OWN_ACCOUNT or LAST_INSTITUTION_ADMIN',
  })
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    // The body is optional.
    @Body() body?: ReasonDto,
  ): Promise<void> {
    await this.accounts.changeAsAdministrator({
      actorId: actor.id,
      userId: id,
      status: UserStatus.Deleted,
      reason: body?.reason || null,
    });
  }
}

function toAdminUser(user: User): AdminUserDto {
  return {
    id: user.id,
    userCode: user.userCode,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    platformRole: user.platformRole,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
    deletedAt: user.deletedAt?.toISOString() ?? null,
  };
}
