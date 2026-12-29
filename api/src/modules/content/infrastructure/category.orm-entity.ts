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

export const CATEGORIES_SLUG_UNIQUE = 'UQ_categories_slug';

@Entity('categories')
@Unique(CATEGORIES_SLUG_UNIQUE, ['slug'])
@Check('CHK_categories_slug', `"slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`)
@Check('CHK_categories_position', `"position" > 0`)
@Index('IDX_categories_level_id_position', ['levelId', 'position'])
export class CategoryOrmEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_categories' })
  id: string;

  @ForeignKey('levels', {
    name: 'FK_categories_level_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'level_id', type: 'uuid' })
  levelId: string;

  @Column({ type: 'varchar', length: 80 })
  slug: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'int' })
  position: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
