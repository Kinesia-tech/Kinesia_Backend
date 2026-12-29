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

@Entity('user_content_progress')
@Unique('UQ_user_content_progress_user_id_content_id', ['userId', 'contentId'])
@Check(
  'CHK_user_content_progress_attempts',
  `"correct_attempts" >= 0 AND "correct_attempts" <= "total_attempts"`,
)
export class UserContentProgressOrmEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_user_content_progress',
  })
  id: string;

  @ForeignKey('users', {
    name: 'FK_user_content_progress_user_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Index('IDX_user_content_progress_content_id')
  @ForeignKey('contents', {
    name: 'FK_user_content_progress_content_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'content_id', type: 'uuid' })
  contentId: string;

  @Column({ name: 'total_attempts', type: 'int', default: 0 })
  totalAttempts: number;

  @Column({ name: 'correct_attempts', type: 'int', default: 0 })
  correctAttempts: number;

  @Column({ name: 'mastered_at', type: 'timestamptz', nullable: true })
  masteredAt: Date | null;

  @Column({ name: 'last_practiced_at', type: 'timestamptz', nullable: true })
  lastPracticedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
