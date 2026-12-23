import {
  type LegalDocumentDraft,
  LegalDocumentType,
} from '../../modules/legal/domain/legal-document.js';

const TYPE_BY_NUMBER: Record<string, LegalDocumentType> = {
  '1': LegalDocumentType.TermsAndPrivacy,
  '2': LegalDocumentType.Camera,
};

/**
 * Reads the documents of docs/LEGAL_DRAFT.md: each one starts at "## Documento N: title"
 * and declares its version in a "**Versión X, ...**" line. Texts are kept exactly as written.
 */
export function parseLegalDraft(markdown: string): LegalDocumentDraft[] {
  // Windows checkouts may use CRLF, which would look like a different text.
  const sections = markdown
    .replaceAll('\r\n', '\n')
    .split(/^(?=## Documento \d+:)/m)
    .slice(1);

  const drafts = sections.map((section) => {
    const heading = /^## Documento (\d+): (.+)$/m.exec(section);
    const type = TYPE_BY_NUMBER[heading?.[1] ?? ''];
    const version = /^\*\*Versión (\d+(?:\.\d+)*)/m.exec(section)?.[1];
    if (!heading || !heading[2] || !type || !version) {
      throw new Error(
        `Legal draft section without a known number or version: "${section.split('\n')[0]}"`,
      );
    }
    const body = section
      .slice(heading[0].length)
      .replace(/\n---\s*$/, '')
      .trim();
    return { type, version, title: heading[2].trim(), body };
  });

  for (const type of Object.values(LegalDocumentType)) {
    if (drafts.filter((draft) => draft.type === type).length !== 1) {
      throw new Error(`The legal draft must contain exactly one ${type}`);
    }
  }
  return drafts;
}
