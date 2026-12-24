import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../../shared/presentation/pagination-query.dto.js';
import { Trim } from '../../../shared/presentation/trim.decorator.js';
import { VALIDATION_MESSAGES as M } from '../../../shared/presentation/validation-messages.js';
import { PlatformRole, UserStatus } from '../domain/user.js';

const NAME_MAX = 80;
const REASON_MAX = 300;

/** Unlike IsOptional, an explicit null is still validated. */
const IfPresent = () =>
  ValidateIf((_object, value: unknown) => value !== undefined);
/** Null means "delete it". */
const IfNotCleared = () =>
  ValidateIf(
    (_object, value: unknown) => value !== undefined && value !== null,
  );

export class UpdateProfileDto {
  @ApiPropertyOptional({ maxLength: NAME_MAX })
  @Trim()
  @IfPresent()
  @MaxLength(NAME_MAX, { message: M.maxLength(NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  firstName?: string;

  @ApiPropertyOptional({ maxLength: NAME_MAX })
  @Trim()
  @IfPresent()
  @MaxLength(NAME_MAX, { message: M.maxLength(NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  lastName?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '+573001234567',
    description:
      'International format. Spaces, hyphens and parentheses are removed. Null deletes it',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s()-]/g, '') : value,
  )
  @IfNotCleared()
  @IsPhoneNumber(undefined, {
    message: 'Escribe el teléfono con el código del país, como +573001234567.',
  })
  phone?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'The key returned by /users/me/uploads. Null deletes the photo',
  })
  @IfNotCleared()
  @MaxLength(200, { message: M.maxLength(200) })
  @IsString({ message: M.text })
  avatarKey?: string | null;
}

export class DeleteAccountDto {
  @ApiProperty()
  @MaxLength(128, { message: M.maxLength(128) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  password: string;
}

export class ListUsersDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsIn(Object.values(UserStatus), { message: 'Estado no válido.' })
  status?: UserStatus;

  @ApiPropertyOptional({
    enum: PlatformRole,
    description: 'Stage 4 adds the roles in an institution',
  })
  @IsOptional()
  @IsIn(Object.values(PlatformRole), { message: 'Rol no válido.' })
  role?: PlatformRole;

  @ApiPropertyOptional({
    description: 'Part of the name, the email or the KIN- code',
  })
  @Trim()
  @IsOptional()
  @MaxLength(100, { message: M.maxLength(100) })
  @IsString({ message: M.text })
  search?: string;
}

const CHANGEABLE = [
  UserStatus.Active,
  UserStatus.Suspended,
  UserStatus.Banned,
] as const;

export class ReasonDto {
  @ApiPropertyOptional({
    maxLength: REASON_MAX,
    description: 'Kept in the audit log',
  })
  @Trim()
  @IsOptional()
  @MaxLength(REASON_MAX, { message: M.maxLength(REASON_MAX) })
  @IsString({ message: M.text })
  reason?: string;
}

export class ChangeStatusDto extends ReasonDto {
  @ApiProperty({ enum: CHANGEABLE })
  @IsIn(CHANGEABLE, { message: 'Estado no válido.' })
  status: (typeof CHANGEABLE)[number];
}

/** Without phone or birth date: managing an account does not need them. */
export class AdminUserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'KIN-7QX2MB' })
  userCode: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty({ type: String, nullable: true })
  lastName: string | null;

  @ApiProperty()
  email: string;

  @ApiProperty({ enum: PlatformRole })
  platformRole: PlatformRole;

  @ApiProperty({ enum: UserStatus })
  status: UserStatus;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deletedAt: string | null;
}

export class AdminUserPageDto {
  @ApiProperty({ type: [AdminUserDto] })
  items: AdminUserDto[];

  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;

  @ApiProperty()
  total: number;
}
