import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  ClassroomRequestStatus,
  ClassroomRequestType,
} from '../domain/classroom-request.js';

@Entity('classroom_requests')
@Index('UQ_classroom_requests_pending', ['classroomId', 'userId', 'type'], {
  unique: true,
  where: `"status" = 'PENDING'`,
})
@Index('IDX_classroom_requests_classroom_id_status', ['classroomId', 'status'])
@Check(
  'CHK_classroom_requests_resolution',
  `("status" = 'PENDING') = ("resolved_at" IS NULL) AND ("resolved_by" IS NULL) = ("resolved_at" IS NULL)`,
)
export class ClassroomRequestOrmEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_classroom_requests',
  })
  id: string;

  @ForeignKey('classrooms', {
    name: 'FK_classroom_requests_classroom_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'classroom_id', type: 'uuid' })
  classroomId: string;

  @Index('IDX_classroom_requests_user_id')
  @ForeignKey('users', {
    name: 'FK_classroom_requests_user_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({
    type: 'enum',
    enum: ClassroomRequestType,
    enumName: 'classroom_request_type',
  })
  type: ClassroomRequestType;

  @Column({
    type: 'enum',
    enum: ClassroomRequestStatus,
    enumName: 'classroom_request_status',
    default: ClassroomRequestStatus.Pending,
  })
  status: ClassroomRequestStatus;

  @Column({ type: 'varchar', length: 300, nullable: true })
  message: string | null;

  @ForeignKey('users', {
    name: 'FK_classroom_requests_resolved_by',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'resolved_by', type: 'uuid', nullable: true })
  resolvedBy: string | null;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
