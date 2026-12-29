import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryColumn,
} from 'typeorm';

@Entity('content_components')
@Check('CHK_content_components_position', `"position" > 0`)
@Check('CHK_content_components_not_itself', `"phrase_id" <> "component_id"`)
export class ContentComponentOrmEntity {
  @ForeignKey('contents', {
    name: 'FK_content_components_phrase_id',
    onDelete: 'RESTRICT',
  })
  @PrimaryColumn({
    name: 'phrase_id',
    type: 'uuid',
    primaryKeyConstraintName: 'PK_content_components',
  })
  phraseId: string;

  /** Order in LSC, which can differ from Spanish. */
  @PrimaryColumn({
    type: 'int',
    primaryKeyConstraintName: 'PK_content_components',
  })
  position: number;

  /** Can be repeated in the same phrase. */
  @Index('IDX_content_components_component_id')
  @ForeignKey('contents', {
    name: 'FK_content_components_component_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'component_id', type: 'uuid' })
  componentId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
