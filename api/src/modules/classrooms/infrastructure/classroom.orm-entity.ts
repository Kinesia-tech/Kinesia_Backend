import {
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { ClassroomStatus } from '../domain/classroom.js';

export const CLASSROOMS_CODE_UNIQUE = 'UQ_classrooms_code';

@Entity('classrooms')
@Unique(CLASSROOMS_CODE_UNIQUE, ['code'])
// Target of the composite foreign keys of teachers and enrollments (DEC-61).
@Unique('UQ_classrooms_id_institution_id', ['id', 'institutionId'])
export class ClassroomOrmEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_classrooms' })
  id: string;

  @Index('IDX_classrooms_institution_id')
  @ForeignKey('institutions', {
    name: 'FK_classrooms_institution_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'institution_id', type: 'uuid' })
  institutionId: string;

  @Column({ type: 'varchar', length: 10 })
  code: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: ClassroomStatus,
    enumName: 'classroom_status',
    default: ClassroomStatus.Active,
  })
  status: ClassroomStatus;

  @ForeignKey('users', {
    name: 'FK_classrooms_created_by',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
