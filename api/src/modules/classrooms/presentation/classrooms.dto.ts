import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  IfNotCleared,
  IfPresent,
} from '../../../shared/presentation/optional.decorators.js';
import { PaginationQueryDto } from '../../../shared/presentation/pagination-query.dto.js';
import { Trim } from '../../../shared/presentation/trim.decorator.js';
import { VALIDATION_MESSAGES as M } from '../../../shared/presentation/validation-messages.js';
import { ClassroomStatus } from '../domain/classroom.js';
import {
  ClassroomRequestStatus,
  ClassroomRequestType,
} from '../domain/classroom-request.js';

const NAME_MAX = 120;
const DESCRIPTION_MAX = 1000;
const MESSAGE_MAX = 300;
const TEACHERS_MAX = 50;

/** An empty text is the same as none. */
const EmptyToNull = () =>
  Transform(({ value }: { value: unknown }) => {
    const text = typeof value === 'string' ? value.trim() : value;
    return text === '' ? null : text;
  });

export class CreateClassroomDto {
  @ApiProperty({ maxLength: NAME_MAX })
  @Trim()
  @MaxLength(NAME_MAX, { message: M.maxLength(NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  name: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: DESCRIPTION_MAX,
  })
  @EmptyToNull()
  @IfNotCleared()
  @MaxLength(DESCRIPTION_MAX, { message: M.maxLength(DESCRIPTION_MAX) })
  @IsString({ message: M.text })
  description?: string | null;
}

export class UpdateClassroomDto {
  @ApiPropertyOptional({ maxLength: NAME_MAX })
  @Trim()
  @IfPresent()
  @MaxLength(NAME_MAX, { message: M.maxLength(NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  name?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: DESCRIPTION_MAX,
    description: 'Null deletes it',
  })
  @EmptyToNull()
  @IfNotCleared()
  @MaxLength(DESCRIPTION_MAX, { message: M.maxLength(DESCRIPTION_MAX) })
  @IsString({ message: M.text })
  description?: string | null;
}

export class SetTeachersDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    maxItems: TEACHERS_MAX,
    description: 'Replaces the whole list. Empty leaves it without teachers',
  })
  @IsUUID(undefined, { each: true, message: 'Identificador no válido.' })
  @ArrayUnique({ message: 'Hay personas repetidas.' })
  @ArrayMaxSize(TEACHERS_MAX, {
    message: `Una clase puede tener máximo ${TEACHERS_MAX} docentes.`,
  })
  @IsArray({ message: 'Debe ser una lista.' })
  membershipIds: string[];
}

export class CreateRequestDto {
  @ApiProperty({ enum: ClassroomRequestType })
  @IsIn(Object.values(ClassroomRequestType), {
    message: 'Tipo de solicitud no válido.',
  })
  type: ClassroomRequestType;

  @ApiPropertyOptional({
    example: 'CLS-8KD3PW',
    description: 'Required to join. Lowercase is accepted',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @ValidateIf(
    (body: CreateRequestDto) => body.type === ClassroomRequestType.Join,
  )
  @Matches(/^CLS-[2-9A-HJ-NP-Z]{6}$/, {
    message: 'Escribe un código con la forma CLS-XXXXXX.',
  })
  classroomCode?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Required to leave' })
  @ValidateIf(
    (body: CreateRequestDto) => body.type === ClassroomRequestType.Leave,
  )
  @IsUUID(undefined, { message: 'Identificador no válido.' })
  classroomId?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MESSAGE_MAX,
  })
  @EmptyToNull()
  @IfNotCleared()
  @MaxLength(MESSAGE_MAX, { message: M.maxLength(MESSAGE_MAX) })
  @IsString({ message: M.text })
  message?: string | null;
}

class SearchDto {
  @ApiPropertyOptional()
  @Trim()
  @IsOptional()
  @MaxLength(100, { message: M.maxLength(100) })
  @IsString({ message: M.text })
  search?: string;
}

export class ListClassroomsDto extends IntersectionType(
  PaginationQueryDto,
  SearchDto,
) {
  @ApiPropertyOptional({ enum: ClassroomStatus })
  @IsOptional()
  @IsIn(Object.values(ClassroomStatus), { message: 'Estado no válido.' })
  status?: ClassroomStatus;
}

export class ListStudentsDto extends IntersectionType(
  PaginationQueryDto,
  SearchDto,
) {}

export class ListRequestsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ClassroomRequestStatus })
  @IsOptional()
  @IsIn(Object.values(ClassroomRequestStatus), { message: 'Estado no válido.' })
  status?: ClassroomRequestStatus;
}

class PersonNameDto {
  @ApiProperty()
  firstName: string;

  @ApiProperty({ type: String, nullable: true })
  lastName: string | null;
}

class PersonDto extends PersonNameDto {
  @ApiProperty({ example: 'KIN-7QX2MB' })
  userCode: string;
}

class ClassroomTeacherDto extends PersonDto {
  @ApiProperty({ format: 'uuid' })
  membershipId: string;
}

export class ClassroomDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  institutionId: string;

  @ApiProperty({ example: 'CLS-8KD3PW' })
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ enum: ClassroomStatus })
  status: ClassroomStatus;

  @ApiProperty({ type: [ClassroomTeacherDto] })
  teachers: ClassroomTeacherDto[];

  @ApiProperty()
  studentCount: number;

  @ApiProperty()
  pendingRequestCount: number;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

class ReferenceDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;
}

export class MyClassroomDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ enum: ['TEACHER', 'STUDENT'] })
  role: 'TEACHER' | 'STUDENT';

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null for students',
  })
  code: string | null;

  @ApiProperty({ type: ReferenceDto })
  institution: ReferenceDto;

  @ApiProperty({ type: [PersonNameDto] })
  teachers: PersonNameDto[];

  @ApiProperty({ description: 'Waiting for an answer to leave' })
  leaveRequested: boolean;
}

export class ClassroomStudentDto extends PersonDto {
  @ApiProperty({ format: 'uuid' })
  enrollmentId: string;

  @ApiProperty({ format: 'uuid' })
  membershipId: string;

  @ApiProperty({ format: 'date-time' })
  enrolledAt: string;
}

class RequestSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: ClassroomRequestType })
  type: ClassroomRequestType;

  @ApiProperty({ enum: ClassroomRequestStatus })
  status: ClassroomRequestStatus;

  @ApiProperty({ type: String, nullable: true })
  message: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  resolvedAt: string | null;
}

export class RequestForReviewDto extends RequestSummaryDto {
  @ApiProperty({ type: PersonDto })
  person: PersonDto;
}

export class MyRequestDto extends RequestSummaryDto {
  @ApiProperty({ type: ReferenceDto })
  classroom: ReferenceDto;

  @ApiProperty({ type: ReferenceDto })
  institution: ReferenceDto;
}

class PageDto {
  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;

  @ApiProperty()
  total: number;
}

export class ClassroomPageDto extends PageDto {
  @ApiProperty({ type: [ClassroomDto] })
  items: ClassroomDto[];
}

export class ClassroomStudentPageDto extends PageDto {
  @ApiProperty({ type: [ClassroomStudentDto] })
  items: ClassroomStudentDto[];
}

export class RequestForReviewPageDto extends PageDto {
  @ApiProperty({ type: [RequestForReviewDto] })
  items: RequestForReviewDto[];
}

export class MyRequestPageDto extends PageDto {
  @ApiProperty({ type: [MyRequestDto] })
  items: MyRequestDto[];
}
