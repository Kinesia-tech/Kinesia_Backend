import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  PickType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDefined,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import { IfPresent } from '../../../shared/presentation/optional.decorators.js';
import { PaginationQueryDto } from '../../../shared/presentation/pagination-query.dto.js';
import { ReasonDto } from '../../../shared/presentation/reason.dto.js';
import { Trim } from '../../../shared/presentation/trim.decorator.js';
import { VALIDATION_MESSAGES as M } from '../../../shared/presentation/validation-messages.js';
import { InstitutionStatus } from '../domain/institution.js';

const NAME_MAX = 150;
const PERSON_NAME_MAX = 80;
const EMAIL_MAX = 254;
const ACCOUNT_STATUSES = ['ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED'] as const;

export class CreateInstitutionDto {
  @ApiProperty({ maxLength: NAME_MAX })
  @Trim()
  @MaxLength(NAME_MAX, { message: M.maxLength(NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  name: string;

  @ApiProperty({ description: 'To contact the institution, not to log in' })
  @Trim()
  @MaxLength(EMAIL_MAX, { message: M.maxLength(EMAIL_MAX) })
  @IsEmail({}, { message: M.email })
  contactEmail: string;

  @ApiProperty({ description: 'Login of the person who will manage it' })
  @Trim()
  @MaxLength(EMAIL_MAX, { message: M.maxLength(EMAIL_MAX) })
  @IsEmail({}, { message: M.email })
  adminEmail: string;

  @ApiProperty({
    maxLength: PERSON_NAME_MAX,
    description: 'Not used if the email already has an account',
  })
  @Trim()
  @MaxLength(PERSON_NAME_MAX, { message: M.maxLength(PERSON_NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  adminName: string;
}

export class UpdateInstitutionDto {
  @ApiPropertyOptional({ maxLength: NAME_MAX })
  @Trim()
  @IfPresent()
  @MaxLength(NAME_MAX, { message: M.maxLength(NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  name?: string;

  @ApiPropertyOptional()
  @Trim()
  @IfPresent()
  @MaxLength(EMAIL_MAX, { message: M.maxLength(EMAIL_MAX) })
  @IsEmail({}, { message: M.email })
  contactEmail?: string;
}

const CHANGEABLE = [
  InstitutionStatus.Active,
  InstitutionStatus.Suspended,
] as const;

export class ChangeInstitutionStatusDto extends ReasonDto {
  @ApiProperty({ enum: CHANGEABLE })
  @IsIn(CHANGEABLE, { message: 'Estado no válido.' })
  status: (typeof CHANGEABLE)[number];
}

class SearchDto {
  @ApiPropertyOptional()
  @Trim()
  @IsOptional()
  @MaxLength(100, { message: M.maxLength(100) })
  @IsString({ message: M.text })
  search?: string;
}

export class ListInstitutionsDto extends IntersectionType(
  PaginationQueryDto,
  SearchDto,
) {
  @ApiPropertyOptional({ enum: InstitutionStatus })
  @IsOptional()
  @IsIn(Object.values(InstitutionStatus), { message: 'Estado no válido.' })
  status?: InstitutionStatus;
}

export class ListMembersDto extends IntersectionType(
  PaginationQueryDto,
  SearchDto,
) {
  @ApiPropertyOptional({ enum: MembershipRole })
  @IsOptional()
  @IsIn(Object.values(MembershipRole), { message: 'Rol no válido.' })
  role?: MembershipRole;
}

export class ChangeLogoDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The key returned by /institutions/:id/uploads. Null deletes the logo',
  })
  @ValidateIf((_object, value: unknown) => value !== null)
  @MaxLength(200, { message: M.maxLength(200) })
  @IsString({ message: M.text })
  @IsDefined({ message: M.required })
  logoKey: string | null;
}

export class AppointTeacherDto {
  @ApiProperty({
    example: 'KIN-7QX2MB',
    description: 'Lowercase is accepted',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^KIN-[2-9A-HJ-NP-Z]{6}$/, {
    message: 'Escribe un código con la forma KIN-XXXXXX.',
  })
  userCode: string;
}

export class InstitutionDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'INS-4HT9WC' })
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  contactEmail: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Valid for 15 minutes: do not store it',
  })
  logoUrl: string | null;

  @ApiProperty({ enum: InstitutionStatus })
  status: InstitutionStatus;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

export class AddAdministratorDto extends PickType(CreateInstitutionDto, [
  'adminEmail',
  'adminName',
]) {}

export class RenewLinkDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Required only when several administrators have not activated',
  })
  @IfPresent()
  @IsUUID(undefined, { message: 'Identificador no válido.' })
  membershipId?: string;
}

export class AdministratorDto {
  @ApiProperty({ format: 'uuid' })
  membershipId: string;

  @ApiProperty({ example: 'KIN-7QX2MB' })
  userCode: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty({ type: String, nullable: true })
  lastName: string | null;

  @ApiProperty()
  email: string;

  @ApiProperty({ enum: ACCOUNT_STATUSES })
  status: (typeof ACCOUNT_STATUSES)[number];

  @ApiProperty({ description: 'Has not used the activation link yet' })
  pendingActivation: boolean;

  @ApiProperty({ format: 'date-time' })
  joinedAt: string;
}

export class AddedAdministratorDto {
  @ApiProperty({ type: AdministratorDto })
  administrator: AdministratorDto;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Shown only once. Valid for 7 days. Null if the email already had an account',
  })
  activationUrl: string | null;
}

export class ActivationLinkDto {
  @ApiProperty({ description: 'Shown only once. Valid for 7 days' })
  activationUrl: string;
}

export class CreatedInstitutionDto {
  @ApiProperty({ type: InstitutionDto })
  institution: InstitutionDto;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Shown only once. Valid for 7 days. Null if the email already had an account',
  })
  activationUrl: string | null;
}

export class MemberDto {
  @ApiProperty({ format: 'uuid' })
  membershipId: string;

  @ApiProperty({ enum: MembershipRole })
  role: MembershipRole;

  @ApiProperty({ format: 'date-time' })
  joinedAt: string;

  @ApiProperty({ example: 'KIN-7QX2MB' })
  userCode: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty({ type: String, nullable: true })
  lastName: string | null;
}

class PageDto {
  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;

  @ApiProperty()
  total: number;
}

export class InstitutionPageDto extends PageDto {
  @ApiProperty({ type: [InstitutionDto] })
  items: InstitutionDto[];
}

export class MemberPageDto extends PageDto {
  @ApiProperty({ type: [MemberDto] })
  items: MemberDto[];
}
