import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { LevelCode } from '../domain/catalog.js';

@Entity('levels')
@Unique('UQ_levels_code', ['code'])
@Unique('UQ_levels_position', ['position'])
@Check('CHK_levels_position', `"position" > 0`)
@Check('CHK_levels_unlock_threshold', `"unlock_threshold" BETWEEN 0 AND 100`)
export class LevelOrmEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_levels' })
  id: string;

  @Column({ type: 'enum', enum: LevelCode, enumName: 'level_code' })
  code: LevelCode;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Column({ type: 'int' })
  position: number;

  @Column({ name: 'unlock_threshold', type: 'int', default: 80 })
  unlockThreshold: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
