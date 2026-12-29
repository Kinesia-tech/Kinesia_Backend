import type { MembershipRole } from '../../../shared/domain/membership-role.js';
import type { PageRequest } from '../../../shared/domain/page.js';
import type {
  NewUser,
  PlatformRole,
  ProfileChanges,
  User,
  UserStatus,
} from './user.js';

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

export interface UserFilters {
  status?: UserStatus | undefined;
  platformRole?: PlatformRole | undefined;
  /** Has this role now in at least one institution that is not deleted. */
  membershipRole?: MembershipRole | undefined;
  /** Part of the full name, the email or the code. */
  search?: string | undefined;
}

export interface UserRepository {
  /** Throws EmailTakenError or PublicCodeTakenError on duplicates. */
  create(user: NewUser): Promise<User>;
  findById(id: string): Promise<User | null>;
  /** Ignores case. */
  findByEmail(email: string): Promise<User | null>;
  /** Exactly as stored: KIN- and capital letters. */
  findByCode(userCode: string): Promise<User | null>;
  /** Reads the user and makes other lockers wait until the transaction ends. */
  lockById(id: string): Promise<User | null>;
  /** Locks them always in the same order, so two operations cannot block each other. */
  lockActiveAdministrators(): Promise<User[]>;
  updatePasswordHash(id: string, passwordHash: string): Promise<void>;
  /** Absent fields keep their value. */
  updateProfile(id: string, changes: ProfileChanges): Promise<void>;
  updateStatus(
    id: string,
    status: UserStatus,
    deletedAt: Date | null,
  ): Promise<void>;
  /** Newest first. */
  search(
    filters: UserFilters,
    page: PageRequest,
  ): Promise<{ items: User[]; total: number }>;
}
