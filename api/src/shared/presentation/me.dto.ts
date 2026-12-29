import { ApiProperty } from '@nestjs/swagger';
import { MembershipRole } from '../domain/membership-role.js';

export class MembershipInstitutionDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'INS-4HT9WC' })
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Valid for 15 minutes: do not store it',
  })
  logoUrl: string | null;

  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED'] })
  status: 'ACTIVE' | 'SUSPENDED';
}

export class MembershipDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: MembershipRole })
  role: MembershipRole;

  @ApiProperty({ type: MembershipInstitutionDto })
  institution: MembershipInstitutionDto;
}

/** `Me` of FRONTEND_INTEGRATION §3. */
export class MeDto {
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

  @ApiProperty({ type: String, nullable: true })
  phone: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2013-05-20' })
  birthDate: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Valid for 15 minutes: do not store it',
  })
  avatarUrl: string | null;

  @ApiProperty({ enum: ['ADMIN', 'USER'] })
  platformRole: 'ADMIN' | 'USER';

  @ApiProperty({ type: [MembershipDto], description: 'Only the active ones' })
  memberships: MembershipDto[];

  @ApiProperty({ description: 'For the current camera notice' })
  cameraConsent: boolean;
}
