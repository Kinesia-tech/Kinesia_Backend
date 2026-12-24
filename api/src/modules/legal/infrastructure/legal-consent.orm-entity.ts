import {
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ConsentAcceptedAs } from '../domain/legal-consent.js';

@Entity('legal_consents')
// One active consent per document; revoked ones stay as history.
@Index('UQ_legal_consents_active', ['userId', 'documentId'], {
  unique: true,
  where: '"revoked_at" IS NULL',
})
export class LegalConsentOrmEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_legal_consents',
  })
  id: string;

  @ForeignKey('users', {
    name: 'FK_legal_consents_user_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ForeignKey('legal_documents', {
    name: 'FK_legal_consents_document_id',
    onDelete: 'RESTRICT',
  })
  @Column({ name: 'document_id', type: 'uuid' })
  documentId: string;

  @Column({
    name: 'accepted_as',
    type: 'enum',
    enum: ConsentAcceptedAs,
    enumName: 'consent_accepted_as',
  })
  acceptedAs: ConsentAcceptedAs;

  @Column({ name: 'accepted_at', type: 'timestamptz' })
  acceptedAt: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
