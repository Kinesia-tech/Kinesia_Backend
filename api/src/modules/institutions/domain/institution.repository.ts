import type { PageRequest } from '../../../shared/domain/page.js';
import type {
  Institution,
  InstitutionChanges,
  InstitutionStatus,
  NewInstitution,
} from './institution.js';

export const INSTITUTION_REPOSITORY = Symbol('INSTITUTION_REPOSITORY');

export interface InstitutionFilters {
  status?: InstitutionStatus | undefined;
  /** Part of the name, the contact email or the code. */
  search?: string | undefined;
}

export interface InstitutionRepository {
  /** Throws PublicCodeTakenError on a duplicate code. */
  create(institution: NewInstitution): Promise<Institution>;
  findById(id: string): Promise<Institution | null>;
  /**
   * Reads them and makes other lockers wait until the transaction ends. Always in the same order,
   * and after the lock of the person when both are needed, so two operations cannot block each other.
   */
  lockByIds(ids: string[]): Promise<Institution[]>;
  /** Absent fields keep their value. */
  update(id: string, changes: InstitutionChanges): Promise<void>;
  updateStatus(id: string, status: InstitutionStatus): Promise<void>;
  /** Newest first. */
  search(
    filters: InstitutionFilters,
    page: PageRequest,
  ): Promise<{ items: Institution[]; total: number }>;
}
