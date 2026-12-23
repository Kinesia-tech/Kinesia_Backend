import {
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { PasswordTokenPurpose } from '../domain/password-token.js';

@Entity('password_tokens')
@Unique('UQ_password_tokens_token_hash', ['tokenHash'])
export class PasswordTokenOrmEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_password_tokens',
  })
  id: string;

  @Index('IDX_password_tokens_user_id')
  @ForeignKey('users', {
    name: 'FK_password_tokens_user_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({
    type: 'enum',
    enum: PasswordTokenPurpose,
    enumName: 'password_token_purpose',
  })
  purpose: PasswordTokenPurpose;

  @Column({ name: 'token_hash', type: 'char', length: 64 })
  tokenHash: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
