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
  Post,
  Put,
  Query,
  UseGuards,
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
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import {
  Authenticated,
  type AuthenticatedUser,
  CurrentUser,
  InstitutionRoles,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { ClassroomRequestService } from '../application/classroom-request.service.js';
import { ClassroomService } from '../application/classroom.service.js';
import { ClassroomGuard, ManagersOnly } from './classroom.guard.js';
import {
  ClassroomDto,
  ClassroomPageDto,
  ClassroomStudentPageDto,
  CreateClassroomDto,
  ListClassroomsDto,
  ListRequestsDto,
  ListStudentsDto,
  MyClassroomDto,
  RequestForReviewPageDto,
  SetTeachersDto,
  UpdateClassroomDto,
} from './classrooms.dto.js';
import {
  toClassroomDto,
  toRequestDto,
  toStudentDto,
} from './classrooms.presenter.js';

const errorBody = { type: ErrorResponseDto };

@InstitutionRoles(MembershipRole.InstitutionAdmin, MembershipRole.Teacher)
@ApiTags('classrooms')
@ApiBadRequestResponse(errorBody)
@ApiNotFoundResponse(errorBody)
@Controller('institutions/:id/classrooms')
export class InstitutionClassroomsController {
  constructor(private readonly classrooms: ClassroomService) {}

  @Get()
  @ApiOperation({
    summary: 'Classrooms, newest first. A teacher gets only their own',
  })
  @ApiOkResponse({ type: ClassroomPageDto })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) institutionId: string,
    @Query() query: ListClassroomsDto,
  ): Promise<ClassroomPageDto> {
    const page = await this.classrooms.list(
      actor,
      {
        institutionId,
        status: query.status,
        search: query.search || undefined,
      },
      { page: query.page, pageSize: query.pageSize },
    );
    return { ...page, items: page.items.map(toClassroomDto) };
  }

  @Post()
  @ApiOperation({ summary: 'Create a classroom. A teacher starts teaching it' })
  @ApiCreatedResponse({ type: ClassroomDto })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) institutionId: string,
    @Body() body: CreateClassroomDto,
  ): Promise<ClassroomDto> {
    return toClassroomDto(
      await this.classrooms.create(actor, institutionId, {
        name: body.name,
        description: body.description ?? null,
      }),
    );
  }
}

@Authenticated()
@ApiTags('classrooms')
@Controller('classrooms/me')
export class MyClassroomsController {
  constructor(private readonly classrooms: ClassroomService) {}

  @Get()
  @ApiOperation({ summary: 'Classrooms where you teach or study' })
  @ApiOkResponse({ type: [MyClassroomDto] })
  list(@CurrentUser() user: AuthenticatedUser): Promise<MyClassroomDto[]> {
    return this.classrooms.listMine(user.id);
  }
}

// On the class, so a new route here is never open by mistake.
@UseGuards(ClassroomGuard)
@Authenticated()
@ApiTags('classrooms')
@ApiBadRequestResponse(errorBody)
@ApiNotFoundResponse({
  ...errorBody,
  description: 'Also when you may not see it',
})
@Controller('classrooms/:id')
export class ClassroomsController {
  constructor(
    private readonly classrooms: ClassroomService,
    private readonly requests: ClassroomRequestService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'One classroom' })
  @ApiOkResponse({ type: ClassroomDto })
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<ClassroomDto> {
    return toClassroomDto(await this.classrooms.get(id));
  }

  @Patch()
  @ApiOperation({ summary: 'Change the name or the description' })
  @ApiOkResponse({ type: ClassroomDto })
  @ApiConflictResponse({ ...errorBody, description: 'CLASSROOM_ARCHIVED' })
  async update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateClassroomDto,
  ): Promise<ClassroomDto> {
    return toClassroomDto(await this.classrooms.update(actor, id, body));
  }

  @Post('archive')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Archive it and cancel its pending requests' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ ...errorBody, description: 'CLASSROOM_HAS_STUDENTS' })
  async archive(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.classrooms.archive(actor, id);
  }

  @ManagersOnly()
  @Put('teachers')
  @ApiOperation({ summary: 'Replace its teachers. Only the institution' })
  @ApiOkResponse({ type: ClassroomDto })
  @ApiConflictResponse({ ...errorBody, description: 'CLASSROOM_ARCHIVED' })
  async setTeachers(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SetTeachersDto,
  ): Promise<ClassroomDto> {
    return toClassroomDto(
      await this.classrooms.setTeachers(actor, id, body.membershipIds),
    );
  }

  @Get('requests')
  @ApiOperation({ summary: 'Requests to join and leave, oldest first' })
  @ApiOkResponse({ type: RequestForReviewPageDto })
  async listRequests(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListRequestsDto,
  ): Promise<RequestForReviewPageDto> {
    const page = await this.requests.listOfClassroom(id, query.status, {
      page: query.page,
      pageSize: query.pageSize,
    });
    return { ...page, items: page.items.map(toRequestDto) };
  }

  @Get('students')
  @ApiOperation({ summary: 'Current students, by name' })
  @ApiOkResponse({ type: ClassroomStudentPageDto })
  async listStudents(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListStudentsDto,
  ): Promise<ClassroomStudentPageDto> {
    const page = await this.classrooms.listStudents(
      id,
      query.search || undefined,
      { page: query.page, pageSize: query.pageSize },
    );
    return { ...page, items: page.items.map(toStudentDto) };
  }

  @Delete('students/:enrollmentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a student from the classroom' })
  @ApiNoContentResponse()
  async removeStudent(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('enrollmentId', ParseUUIDPipe) enrollmentId: string,
  ): Promise<void> {
    await this.classrooms.removeStudent(actor, id, enrollmentId);
  }
}
