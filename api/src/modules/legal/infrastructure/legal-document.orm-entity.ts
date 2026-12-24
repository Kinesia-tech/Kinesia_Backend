import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { LegalDocumentType } from '../domain/legal-document.js';

@Entity('legal_documents')
@Unique('UQ_legal_documents_type_version', ['type', 'version'])
export class LegalDocumentOrmEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_legal_documents',
  })
  id: string;

  @Column({
    type: 'enum',
    enum: LegalDocumentType,
    enumName: 'legal_document_type',
  })
  type: LegalDocumentType;

  @Column({ type: 'varchar', length: 20 })
  version: string;

  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
