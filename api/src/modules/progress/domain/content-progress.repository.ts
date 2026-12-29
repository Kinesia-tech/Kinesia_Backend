export const CONTENT_PROGRESS_REPOSITORY = Symbol(
  'CONTENT_PROGRESS_REPOSITORY',
);

/** Personal progress of each person with each content (DEC-08). Stage 7 adds the attempts. */
export interface ContentProgressRepository {
  /** Does not count as an attempt, so it never helps to master the content. */
  markPracticed(userId: string, contentId: string, at: Date): Promise<void>;
}
