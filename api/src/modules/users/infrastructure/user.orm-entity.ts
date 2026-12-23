import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { PlatformRole, UserStatus } from '../domain/user.js';

export const USERS_EMAIL_UNIQUE = 'UQ_users_email';
export const USERS_USER_CODE_UNIQUE = 'UQ_users_user_code';

@Entity('users')
@Unique(USERS_USER_CODE_UNIQUE, ['userCode'])
@Unique(USERS_EMAIL_UNIQUE, ['email'])
// With the unique constraint, rejects duplicates that only differ in case (DEC-46).
@Check('CHK_users_email_lowercase', `"email" = lower("email")`)
export class UserOrmEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_users' })
  id: string;

  @Column({ name: 'user_code', type: 'varchar', length: 10 })
  userCode: string;

  @Column({ name: 'first_name', type: 'varchar', length: 80 })
  firstName: string;

  @Column({ name: 'last_name', type: 'varchar', length: 80, nullable: true })
  lastName: string | null;

  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', nullable: true })
  passwordHash: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ name: 'birth_date', type: 'date', nullable: true })
  birthDate: string | null;

  @Column({ name: 'avatar_key', type: 'varchar', nullable: true })
  avatarKey: string | null;

  @Column({
    name: 'platform_role',
    type: 'enum',
    enum: PlatformRole,
    enumName: 'platform_role',
    default: PlatformRole.User,
  })
  platformRole: PlatformRole;

  @Column({
    type: 'enum',
    enum: UserStatus,
    enumName: 'user_status',
    default: UserStatus.Active,
  })
  status: UserStatus;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
