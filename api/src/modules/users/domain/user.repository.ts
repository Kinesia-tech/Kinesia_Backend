import type { NewUser, User } from './user.js';

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

export interface UserRepository {
  /** Throws EmailTakenError or PublicCodeTakenError on duplicates. */
  create(user: NewUser): Promise<User>;
  findById(id: string): Promise<User | null>;
  /** Ignores case. */
  findByEmail(email: string): Promise<User | null>;
}
