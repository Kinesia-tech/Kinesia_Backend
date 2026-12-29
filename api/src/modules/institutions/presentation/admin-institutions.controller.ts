import {
  Body,
  Controller,
  Delete,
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
  ApiTags,
} from '@nestjs/swagger';
import {
  AdminOnly,
  type AuthenticatedUser,
  CurrentUser,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { InstitutionAdministrationService } from '../application/institution-administration.service.js';
import { InstitutionAdministratorsService } from '../application/institution-administrators.service.js';
import { InstitutionProfileService } from '../application/institution-profile.service.js';
import { type Institution, InstitutionStatus } from '../domain/institution.js';
import {
  ActivationLinkDto,
  AddAdministratorDto,
  AddedAdministratorDto,
  AdministratorDto,
  ChangeInstitutionStatusDto,
  CreatedInstitutionDto,
  CreateInstitutionDto,
  InstitutionDto,
  InstitutionPageDto,
  ListInstitutionsDto,
  RenewLinkDto,
  UpdateInstitutionDto,
} from './institutions.dto.js';
import {
  toAdministratorDto,
  toInstitutionDto,
} from './institutions.presenter.js';

const errorBody = { type: ErrorResponseDto };

@ApiTags('admin: institutions')
@AdminOnly()
@ApiBadRequestResponse(errorBody)
@Controller('admin/institutions')
export class AdminInstitutionsController {
  constructor(
    private readonly administration: InstitutionAdministrationService,
    private readonly administrators: InstitutionAdministratorsService,
    private readonly profile: InstitutionProfileService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List institutions, newest first' })
  @ApiOkResponse({ type: InstitutionPageDto })
  async list(@Query() query: ListInstitutionsDto): Promise<InstitutionPageDto> {
    const page = await this.profile.list(
      { status: query.status, search: query.search || undefined },
      { page: query.page, pageSize: query.pageSize },
    );
    return { ...page, items: page.items.map(toInstitutionDto) };
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create an institution and its account' })
  @ApiCreatedResponse({ type: CreatedInstitutionDto })
  @ApiConflictResponse({ ...errorBody, description: 'ACCOUNT_NOT_ACTIVE' })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: CreateInstitutionDto,
  ): Promise<CreatedInstitutionDto> {
    const { institution, activationUrl } = await this.administration.create({
      actorId: actor.id,
      name: body.name,
      contactEmail: body.contactEmail,
      adminEmail: body.adminEmail,
      adminName: body.adminName,
    });
    return { institution: await this.toDto(institution), activationUrl };
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Change the name or the contact email' })
  @ApiOkResponse({ type: InstitutionDto })
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({ ...errorBody, description: 'INSTITUTION_DELETED' })
  async update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateInstitutionDto,
  ): Promise<InstitutionDto> {
    return this.toDto(await this.administration.update(actor.id, id, body));
  }

  @Post(':id/activation-link')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Get a new activation link. Earlier ones stop working',
  })
  @ApiCreatedResponse({ type: ActivationLinkDto })
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description:
      'ALREADY_ACTIVATED, SEVERAL_PENDING_ADMINISTRATORS or INSTITUTION_DELETED',
  })
  async renewLink(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    // The body is optional.
    @Body() body?: RenewLinkDto,
  ): Promise<ActivationLinkDto> {
    return {
      activationUrl: await this.administrators.renewActivationLink(
        actor.id,
        id,
        body?.membershipId,
      ),
    };
  }

  @Get(':id/administrators')
  @ApiOperation({ summary: 'Who manages an institution, oldest first' })
  @ApiOkResponse({ type: [AdministratorDto] })
  @ApiNotFoundResponse(errorBody)
  async listAdministrators(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AdministratorDto[]> {
    return (await this.administrators.list(id)).map(toAdministratorDto);
  }

  @Post(':id/administrators')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Add someone who manages the institution' })
  @ApiCreatedResponse({ type: AddedAdministratorDto })
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'ALREADY_MEMBER, ACTIVE_STUDENT or ACCOUNT_NOT_ACTIVE',
  })
  async addAdministrator(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AddAdministratorDto,
  ): Promise<AddedAdministratorDto> {
    const { administrator, activationUrl } = await this.administrators.add({
      actorId: actor.id,
      institutionId: id,
      email: body.adminEmail,
      name: body.adminName,
    });
    return { administrator: toAdministratorDto(administrator), activationUrl };
  }

  @Delete(':id/administrators/:membershipId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove someone who manages the institution' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'LAST_INSTITUTION_ADMIN or INSTITUTION_DELETED',
  })
  async removeAdministrator(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ): Promise<void> {
    await this.administrators.remove(actor.id, id, membershipId);
  }

  @Patch(':id/status')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Suspend or reactivate an institution' })
  @ApiOkResponse({ type: InstitutionDto })
  @ApiNotFoundResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'INSTITUTION_DELETED or INSTITUTION_WITHOUT_ADMIN',
  })
  async changeStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeInstitutionStatusDto,
  ): Promise<InstitutionDto> {
    return this.toDto(
      await this.administration.changeStatus({
        actorId: actor.id,
        institutionId: id,
        status: body.status,
        reason: body.reason || null,
      }),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an institution. It can be reactivated' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse(errorBody)
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.administration.changeStatus({
      actorId: actor.id,
      institutionId: id,
      status: InstitutionStatus.Deleted,
      reason: null,
    });
  }

  private async toDto(institution: Institution): Promise<InstitutionDto> {
    return toInstitutionDto(await this.profile.toView(institution));
  }
}
