import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  findPlaceholders,
  LegalDocumentType,
} from '../../modules/legal/domain/legal-document.js';
import { parseLegalDraft } from './legal-draft.js';

const markdown = readFileSync(
  new URL('../../../docs/LEGAL_DRAFT.md', import.meta.url),
  'utf8',
);

describe('parseLegalDraft', () => {
  it('reads both documents of docs/LEGAL_DRAFT.md', () => {
    const [terms, camera] = parseLegalDraft(markdown);
    expect(terms).toMatchObject({
      type: LegalDocumentType.TermsAndPrivacy,
      title: 'Términos, condiciones y política de privacidad',
    });
    expect(terms?.body).toMatch(/^\*\*Versión /);
    expect(terms?.body).toContain('### 10. Cambios');
    // The separator and the next document are not part of the text.
    expect(terms?.body).not.toMatch(/---$|Documento 2/);
    expect(camera).toMatchObject({
      type: LegalDocumentType.Camera,
      title: 'Aviso de uso de la cámara',
    });
    expect(camera?.body).toContain('Acepto usar la cámara');
  });

  it('keeps blanks exactly as written', () => {
    const inDraft = markdown.slice(markdown.indexOf('## Documento 1'));
    const loaded = parseLegalDraft(markdown).map((draft) => draft.body);
    expect(findPlaceholders(loaded.join('\n'))).toEqual(
      findPlaceholders(inDraft),
    );
  });

  it('gives the same text for Windows line endings', () => {
    const unix = markdown.replaceAll('\r\n', '\n');
    expect(parseLegalDraft(unix.replaceAll('\n', '\r\n'))).toEqual(
      parseLegalDraft(unix),
    );
  });

  it.each([
    ['a missing version', markdown.replaceAll('**Versión', '**Edición')],
    ['a missing document', markdown.split('## Documento 2')[0] ?? ''],
    ['an unknown document', `${markdown}\n## Documento 3: X\n**Versión 1.0**`],
  ])('fails with %s', (_case, broken) => {
    expect(() => parseLegalDraft(broken)).toThrow();
  });
});
