import { describe, expect, it } from 'vitest';
import { findPlaceholders } from './legal-document.js';

describe('findPlaceholders', () => {
  it('lists each blank once', () => {
    expect(
      findPlaceholders('Escribe a [correo], [ciudad]. Otra vez: [correo].'),
    ).toEqual(['[correo]', '[ciudad]']);
  });

  it('ignores Markdown links and complete texts', () => {
    expect(findPlaceholders('Ver [la ley](https://example.com).')).toEqual([]);
  });
});
