export enum LegalDocumentType {
  TermsAndPrivacy = 'TERMS_AND_PRIVACY',
  Camera = 'CAMERA',
}

export interface LegalDocument {
  id: string;
  type: LegalDocumentType;
  version: string;
  title: string;
  /** Markdown. */
  body: string;
  /** Null while it is a draft. From publication on, the document never changes (DEC-45). */
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type LegalDocumentDraft = Pick<
  LegalDocument,
  'type' | 'version' | 'title' | 'body'
>;

/** Finds texts still to be completed, such as "[nombre]". Markdown links are not placeholders. */
export function findPlaceholders(body: string): string[] {
  const matches = body.match(/\[[^\]\n]+\](?!\()/g) ?? [];
  return [...new Set(matches)];
}
