import { randomInt } from 'node:crypto';

/** No 0, O, 1 or I: people copy these codes by hand. */
export const PUBLIC_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const PUBLIC_CODE_LENGTH = 6;
export const MAX_PUBLIC_CODE_ATTEMPTS = 5;

/** KIN: person, INS: institution, CLS: classroom. */
export type PublicCodePrefix = 'KIN' | 'INS' | 'CLS';

/** Thrown by a repository when the generated code already exists. */
export class PublicCodeTakenError extends Error {
  constructor(readonly publicCode: string) {
    super(`Public code already in use: ${publicCode}`);
    this.name = 'PublicCodeTakenError';
  }
}

export function generatePublicCode(prefix: PublicCodePrefix): string {
  const characters = Array.from(
    { length: PUBLIC_CODE_LENGTH },
    () => PUBLIC_CODE_ALPHABET[randomInt(PUBLIC_CODE_ALPHABET.length)],
  );
  return `${prefix}-${characters.join('')}`;
}

/** Runs `create` with a fresh code, and tries another one while the code is taken. */
export async function createWithPublicCode<T>(
  prefix: PublicCodePrefix,
  create: (publicCode: string) => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await create(generatePublicCode(prefix));
    } catch (error) {
      if (
        !(error instanceof PublicCodeTakenError) ||
        attempt === MAX_PUBLIC_CODE_ATTEMPTS
      ) {
        throw error;
      }
    }
  }
}
