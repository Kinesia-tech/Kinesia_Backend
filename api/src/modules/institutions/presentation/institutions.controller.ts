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
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import {
  type AuthenticatedUser,
  CurrentUser,
  InstitutionRoles,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import {
  ImageUploadDto,
  UploadUrlDto,
} from '../../../shared/presentation/image-upload.dto.js';
import { InstitutionProfileService } from '../application/institution-profile.service.js';
import { TeacherService } from '../application/teacher.service.js';
import {
  AppointTeacherDto,
  ChangeLogoDto,
  InstitutionDto,
  ListMembersDto,
  MemberDto,
  MemberPageDto,
} from './institutions.dto.js';
import { toInstitutionDto, toMemberDto } from './institutions.presenter.js';

const errorBody = { type: ErrorResponseDto };

// On the class, so a new route here is never open by mistake.
@InstitutionRoles(MembershipRole.InstitutionAdmin)
@ApiTags('institutions')
@ApiBadRequestResponse(errorBody)
@ApiNotFoundResponse({
  ...errorBody,
  description: 'Also when it belongs to other people',
})
@Controller('institutions/:id')
export class InstitutionsController {
  constructor(
    private readonly profile: InstitutionProfileService,
    private readonly teachers: TeacherService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Your institution' })
  @ApiOkResponse({ type: InstitutionDto })
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<InstitutionDto> {
    return toInstitutionDto(await this.profile.get(id));
  }

  @Patch()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Change the logo' })
  @ApiOkResponse({ type: InstitutionDto })
  @ApiServiceUnavailableResponse({
    ...errorBody,
    description: 'STORAGE_UNAVAILABLE',
  })
  async changeLogo(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeLogoDto,
  ): Promise<InstitutionDto> {
    return toInstitutionDto(
      await this.profile.changeLogo(actor.id, id, body.logoKey),
    );
  }

  @Post('uploads')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get a URL to upload the logo' })
  @ApiCreatedResponse({ type: UploadUrlDto })
  upload(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ImageUploadDto,
  ): Promise<UploadUrlDto> {
    return this.profile.startLogoUpload(id, {
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
    });
  }

  @Get('members')
  @ApiOperation({ summary: 'Active members, by name' })
  @ApiOkResponse({ type: MemberPageDto })
  async members(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListMembersDto,
  ): Promise<MemberPageDto> {
    const page = await this.profile.listMembers(
      id,
      { role: query.role, search: query.search || undefined },
      { page: query.page, pageSize: query.pageSize },
    );
    return { ...page, items: page.items.map(toMemberDto) };
  }

  @Post('teachers')
  @ApiOperation({ summary: 'Appoint a teacher with their KIN- code' })
  @ApiCreatedResponse({ type: MemberDto })
  @ApiConflictResponse({
    ...errorBody,
    description: 'ALREADY_MEMBER or ACTIVE_STUDENT',
  })
  async appoint(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AppointTeacherDto,
  ): Promise<MemberDto> {
    return toMemberDto(
      await this.teachers.appoint(actor.id, id, body.userCode),
    );
  }

  @Delete('teachers/:membershipId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a teacher from the institution' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ): Promise<void> {
    await this.teachers.remove(actor.id, id, membershipId);
  }
}
