import { ApiProperty } from '@nestjs/swagger';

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

  @ApiProperty({
    type: 'array',
    items: { type: 'object' },
    description: 'Empty until stage 4',
  })
  memberships: never[];

  @ApiProperty({ description: 'For the current camera notice' })
  cameraConsent: boolean;
}
