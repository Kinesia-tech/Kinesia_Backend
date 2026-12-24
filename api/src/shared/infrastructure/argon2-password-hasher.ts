import { argon2id, hash, verify } from 'argon2';
import type { PasswordHasher } from '../domain/password-hasher.port.js';

export class Argon2PasswordHasher implements PasswordHasher {
  hash(plainPassword: string): Promise<string> {
    return hash(plainPassword, { type: argon2id });
  }

  verify(passwordHash: string, plainPassword: string): Promise<boolean> {
    return verify(passwordHash, plainPassword);
  }
}
