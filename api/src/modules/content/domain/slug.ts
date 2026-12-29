import { ContentType } from './content.js';

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MAX_CONTENT_SLUG = 100;
export const MAX_CATEGORY_SLUG = 80;

/** `Buenos días` → `buenos-dias`, `Niño` → `ninio`. Empty when there is nothing to use. */
export function slugify(text: string, maxLength = MAX_CONTENT_SLUG): string {
  return (
    text
      .normalize('NFC')
      .toLowerCase()
      // Before removing accents, or it would become an `n` (INSTRUCTIONS §9).
      .replaceAll('ñ', 'ni')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, maxLength)
      .replace(/^-+|-+$/g, '')
  );
}

/** `Ñ` → `letra-enie`, `5` → `numero-5`. */
export function contentSlug(type: ContentType, label: string): string {
  const text = label.normalize('NFC').trim().toLowerCase();
  if (type === ContentType.Letter) {
    return `letra-${text === 'ñ' ? 'enie' : slugify(text)}`;
  }
  const slug = slugify(text);
  if (type !== ContentType.Number || !slug) return slug;
  return slug.startsWith('numero-') ? slug : `numero-${slug}`;
}

/** Spelling rounds need exactly one letter. */
export const isLetter = (label: string): boolean =>
  /^[a-zñ]$/i.test(label.normalize('NFC'));
