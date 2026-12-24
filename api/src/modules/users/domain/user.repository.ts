import type { NewUser, User } from './user.js';

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

export interface UserRepository {
  /** Throws EmailTakenError or PublicCodeTakenError on duplicates. */
  create(user: NewUser): Promise<User>;
  findById(id: string): Promise<User | null>;
  /** Ignores case. */
  findByEmail(email: string): Promise<User | null>;
  /** Reads the user and makes other lockers wait until the transaction ends. */
  lockById(id: string): Promise<User | null>;
  updatePasswordHash(id: string, passwordHash: string): Promise<void>;
}
