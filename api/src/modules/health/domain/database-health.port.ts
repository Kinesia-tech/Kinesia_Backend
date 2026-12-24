export const DATABASE_HEALTH = Symbol('DATABASE_HEALTH');

export interface DatabaseHealthPort {
  /** Resolves to false, never rejects, when the database cannot answer. */
  isReachable(): Promise<boolean>;
}
