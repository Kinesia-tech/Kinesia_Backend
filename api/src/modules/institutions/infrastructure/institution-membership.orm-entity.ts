import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import { MembershipStatus } from '../domain/membership.js';

@Entity('institution_memberships')
@Unique('UQ_institution_memberships_institution_id_user_id', [
  'institutionId',
  'userId',
])
// Target of the composite foreign keys that keep classrooms inside one institution (DEC-61).
@Unique('UQ_institution_memberships_id_institution_id', ['id', 'institutionId'])
@Check(
  'CHK_institution_memberships_dates',
  `"ended_at" IS NULL OR "ended_at" >= "joined_at"`,
)
@Check(
  'CHK_institution_memberships_status',
  `("status" = 'ACTIVE') = ("ended_at" IS NULL)`,
)
@Index('IDX_institution_memberships_user_id_status', ['userId', 'status'])
export class InstitutionMembershipOrmEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_institution_memberships',
  })
  id: string;

  @ForeignKey('institutions', {
    name: 'FK_institution_memberships_institution_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'institution_id', type: 'uuid' })
  institutionId: string;

  @ForeignKey('users', {
    name: 'FK_institution_memberships_user_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'enum', enum: MembershipRole, enumName: 'membership_role' })
  role: MembershipRole;

  @Column({
    type: 'enum',
    enum: MembershipStatus,
    enumName: 'membership_status',
    default: MembershipStatus.Active,
  })
  status: MembershipStatus;

  @Column({ name: 'joined_at', type: 'timestamptz' })
  joinedAt: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
