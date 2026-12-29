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
import {
  ContentMotion,
  ContentStatus,
  ContentType,
} from '../domain/content.js';

export const CONTENTS_SLUG_UNIQUE = 'UQ_contents_slug';
export const CONTENTS_VIDEO_UNIQUE = 'UQ_contents_video_key';
export const CONTENTS_THUMBNAIL_UNIQUE = 'UQ_contents_thumbnail_key';

@Entity('contents')
@Unique(CONTENTS_SLUG_UNIQUE, ['slug'])
// Replacing a file deletes the previous one: two contents must not share it.
@Unique(CONTENTS_VIDEO_UNIQUE, ['videoKey'])
@Unique(CONTENTS_THUMBNAIL_UNIQUE, ['thumbnailKey'])
@Check('CHK_contents_slug', `"slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`)
@Check('CHK_contents_position', `"position" > 0`)
@Check(
  'CHK_contents_published',
  `"status" <> 'PUBLISHED' OR ("video_key" IS NOT NULL AND "published_at" IS NOT NULL)`,
)
@Index('IDX_contents_category_id_status', ['categoryId', 'status'])
export class ContentOrmEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_contents' })
  id: string;

  @ForeignKey('categories', {
    name: 'FK_contents_category_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @Column({ type: 'varchar', length: 100 })
  slug: string;

  @Column({ type: 'varchar', length: 150 })
  label: string;

  @Column({ type: 'enum', enum: ContentType, enumName: 'content_type' })
  type: ContentType;

  @Column({
    type: 'enum',
    enum: ContentMotion,
    enumName: 'content_motion',
    default: ContentMotion.Static,
  })
  motion: ContentMotion;

  @Column({ name: 'supports_camera', type: 'boolean', default: false })
  supportsCamera: boolean;

  @Column({ name: 'video_key', type: 'varchar', nullable: true })
  videoKey: string | null;

  @Column({ name: 'thumbnail_key', type: 'varchar', nullable: true })
  thumbnailKey: string | null;

  @Column({
    type: 'enum',
    enum: ContentStatus,
    enumName: 'content_status',
    default: ContentStatus.Draft,
  })
  status: ContentStatus;

  @Column({
    name: 'reviewer_name',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  reviewerName: string | null;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @ForeignKey('users', {
    name: 'FK_contents_published_by',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'published_by', type: 'uuid', nullable: true })
  publishedBy: string | null;

  @Column({ type: 'int' })
  position: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
