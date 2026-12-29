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
import { EnrollmentStatus } from '../domain/enrollment.js';

@Entity('classroom_enrollments')
@Unique('UQ_classroom_enrollments_classroom_id_membership_id', [
  'classroomId',
  'membershipId',
])
// Both keys share institution_id, so nobody studies in another institution (DEC-61).
@ForeignKey(
  'classrooms',
  ['classroomId', 'institutionId'],
  ['id', 'institutionId'],
  { name: 'FK_classroom_enrollments_classroom', onDelete: 'RESTRICT' },
)
@ForeignKey(
  'institution_memberships',
  ['membershipId', 'institutionId'],
  ['id', 'institutionId'],
  { name: 'FK_classroom_enrollments_membership', onDelete: 'RESTRICT' },
)
@Check(
  'CHK_classroom_enrollments_dates',
  `"ended_at" IS NULL OR "ended_at" >= "enrolled_at"`,
)
@Check(
  'CHK_classroom_enrollments_status',
  `("status" = 'ACTIVE') = ("ended_at" IS NULL)`,
)
export class ClassroomEnrollmentOrmEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_classroom_enrollments',
  })
  id: string;

  @Column({ name: 'classroom_id', type: 'uuid' })
  classroomId: string;

  @Index('IDX_classroom_enrollments_membership_id')
  @Column({ name: 'membership_id', type: 'uuid' })
  membershipId: string;

  @Column({ name: 'institution_id', type: 'uuid' })
  institutionId: string;

  @Column({
    type: 'enum',
    enum: EnrollmentStatus,
    enumName: 'enrollment_status',
    default: EnrollmentStatus.Active,
  })
  status: EnrollmentStatus;

  @Column({ name: 'enrolled_at', type: 'timestamptz' })
  enrolledAt: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
