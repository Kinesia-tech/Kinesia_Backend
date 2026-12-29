import { describe, expect, it } from 'vitest';
import { ContentType } from './content.js';
import { contentSlug, isLetter, SLUG_PATTERN, slugify } from './slug.js';

const { Letter, Number: Num, Word, Phrase } = ContentType;

describe('slugs', () => {
  it.each([
    [Letter, 'A', 'letra-a'],
    [Letter, 'N', 'letra-n'],
    [Letter, 'Ñ', 'letra-enie'],
    // The same letter, written as N plus a tilde.
    [Letter, 'N\u0303', 'letra-enie'],
    [Num, '5', 'numero-5'],
    [Num, 'Número 5', 'numero-5'],
    [Num, 'Cinco', 'numero-cinco'],
    [Word, 'Buenos días', 'buenos-dias'],
    [Word, 'Niño', 'ninio'],
    [Word, ' ¿Cómo   estás? ', 'como-estas'],
    [Phrase, 'Mi mamá está bien.', 'mi-mama-esta-bien'],
    [Word, 'Pingüino', 'pinguino'],
    [Word, '¡!', ''],
    [Num, '¡!', ''],
  ])('%s %s → %s', (type, label, slug) => {
    expect(contentSlug(type, label)).toBe(slug);
    if (slug) expect(slug).toMatch(SLUG_PATTERN);
  });

  it('never ends in a hyphen when it is cut', () => {
    expect(slugify('uno dos', 4)).toBe('uno');
  });

  it('a letter is one character of the alphabet', () => {
    expect(['a', 'Z', 'ñ', 'N\u0303'].every(isLetter)).toBe(true);
    expect(['', 'LL', '5', 'á', '-'].some(isLetter)).toBe(false);
  });
});
