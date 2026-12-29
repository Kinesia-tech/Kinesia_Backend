import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { InstitutionStatus } from '../domain/institution.js';

export const INSTITUTIONS_CODE_UNIQUE = 'UQ_institutions_code';

@Entity('institutions')
@Unique(INSTITUTIONS_CODE_UNIQUE, ['code'])
@Check(
  'CHK_institutions_contact_email_lowercase',
  `"contact_email" = lower("contact_email")`,
)
export class InstitutionOrmEntity {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_institutions',
  })
  id: string;

  @Column({ type: 'varchar', length: 10 })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ name: 'contact_email', type: 'varchar', length: 254 })
  contactEmail: string;

  @Column({ name: 'logo_key', type: 'varchar', nullable: true })
  logoKey: string | null;

  @Column({
    type: 'enum',
    enum: InstitutionStatus,
    enumName: 'institution_status',
    default: InstitutionStatus.Active,
  })
  status: InstitutionStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
