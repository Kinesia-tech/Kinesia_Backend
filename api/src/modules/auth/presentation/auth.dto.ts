import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { MeDto } from '../../../shared/presentation/me.dto.js';
import { Trim } from '../../../shared/presentation/trim.decorator.js';
import { VALIDATION_MESSAGES as M } from '../../../shared/presentation/validation-messages.js';

const NAME_MAX = 80;
const EMAIL_MAX = 254;
const PASSWORD_MIN = 8;
/** Protecting a password is expensive: a huge one would be an easy way to overload the server. */
const PASSWORD_MAX = 128;
const TOKEN_MAX = 200;

// class-validator reports the decorator closest to the property first.
export class RegisterDto {
  @ApiProperty({ maxLength: NAME_MAX, example: 'Ana' })
  @Trim()
  @MaxLength(NAME_MAX, { message: M.maxLength(NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  firstName: string;

  @ApiProperty({ maxLength: NAME_MAX, example: 'Pérez' })
  @Trim()
  @MaxLength(NAME_MAX, { message: M.maxLength(NAME_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  lastName: string;

  @ApiProperty({ example: 'ana@example.com' })
  @Trim()
  @MaxLength(EMAIL_MAX, { message: M.maxLength(EMAIL_MAX) })
  @IsEmail({}, { message: M.email })
  email: string;

  @ApiProperty({ minLength: PASSWORD_MIN, maxLength: PASSWORD_MAX })
  @MaxLength(PASSWORD_MAX, { message: M.maxLength(PASSWORD_MAX) })
  @MinLength(PASSWORD_MIN, { message: M.minLength(PASSWORD_MIN) })
  @IsString({ message: M.text })
  password: string;

  @ApiProperty({
    example: '2013-05-20',
    description: 'YYYY-MM-DD, not in the future (Colombian time)',
  })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  birthDate: string;

  @ApiProperty({ enum: [true] })
  @Equals(true, { message: M.acceptTerms })
  acceptTerms: true;

  @ApiPropertyOptional({
    description: 'Must be true when the person is under 18',
  })
  @IsOptional()
  @IsBoolean({ message: M.boolean })
  guardianDeclaration?: boolean;
}

export class LoginDto {
  @ApiProperty({ example: 'ana@example.com' })
  @Trim()
  @MaxLength(EMAIL_MAX, { message: M.maxLength(EMAIL_MAX) })
  @IsEmail({}, { message: M.email })
  email: string;

  @ApiProperty()
  @MaxLength(PASSWORD_MAX, { message: M.maxLength(PASSWORD_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  password: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'ana@example.com' })
  @Trim()
  @MaxLength(EMAIL_MAX, { message: M.maxLength(EMAIL_MAX) })
  @IsEmail({}, { message: M.email })
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'The token of the link' })
  @MaxLength(TOKEN_MAX, { message: M.maxLength(TOKEN_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  token: string;

  @ApiProperty({ minLength: PASSWORD_MIN, maxLength: PASSWORD_MAX })
  @MaxLength(PASSWORD_MAX, { message: M.maxLength(PASSWORD_MAX) })
  @MinLength(PASSWORD_MIN, { message: M.minLength(PASSWORD_MIN) })
  @IsString({ message: M.text })
  newPassword: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @MaxLength(PASSWORD_MAX, { message: M.maxLength(PASSWORD_MAX) })
  @IsNotEmpty({ message: M.required })
  @IsString({ message: M.text })
  currentPassword: string;

  @ApiProperty({ minLength: PASSWORD_MIN, maxLength: PASSWORD_MAX })
  @MaxLength(PASSWORD_MAX, { message: M.maxLength(PASSWORD_MAX) })
  @MinLength(PASSWORD_MIN, { message: M.minLength(PASSWORD_MIN) })
  @IsString({ message: M.text })
  newPassword: string;
}

export class ActivateAccountDto extends ResetPasswordDto {
  @ApiProperty({ enum: [true] })
  @Equals(true, { message: M.acceptTerms })
  acceptTerms: true;
}

export class AuthResponseDto {
  @ApiProperty({
    description: 'Valid for 15 minutes. Keep it in memory only',
  })
  accessToken: string;

  @ApiProperty({ type: MeDto })
  user: MeDto;
}
