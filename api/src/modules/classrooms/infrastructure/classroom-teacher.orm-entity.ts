import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('classroom_teachers')
// Both keys share institution_id, so nobody teaches in another institution (DEC-61).
@ForeignKey(
  'classrooms',
  ['classroomId', 'institutionId'],
  ['id', 'institutionId'],
  { name: 'FK_classroom_teachers_classroom', onDelete: 'RESTRICT' },
)
@ForeignKey(
  'institution_memberships',
  ['membershipId', 'institutionId'],
  ['id', 'institutionId'],
  { name: 'FK_classroom_teachers_membership', onDelete: 'RESTRICT' },
)
@Index('UQ_classroom_teachers_active', ['classroomId', 'membershipId'], {
  unique: true,
  where: '"removed_at" IS NULL',
})
@Check(
  'CHK_classroom_teachers_dates',
  `"removed_at" IS NULL OR "removed_at" >= "assigned_at"`,
)
export class ClassroomTeacherOrmEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_classroom_teachers',
  })
  id: string;

  @Column({ name: 'classroom_id', type: 'uuid' })
  classroomId: string;

  @Index('IDX_classroom_teachers_membership_id')
  @Column({ name: 'membership_id', type: 'uuid' })
  membershipId: string;

  @Column({ name: 'institution_id', type: 'uuid' })
  institutionId: string;

  @Column({ name: 'assigned_at', type: 'timestamptz' })
  assignedAt: Date;

  @Column({ name: 'removed_at', type: 'timestamptz', nullable: true })
  removedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
