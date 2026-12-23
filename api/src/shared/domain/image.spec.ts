import { describe, expect, it } from 'vitest';
import { IMAGES } from '../../../test/support/images.js';
import { detectImageType, type ImageType } from './image.js';

const types = Object.keys(IMAGES) as ImageType[];

describe('detectImageType', () => {
  it.each(types)('recognizes a real %s', (type) => {
    expect(detectImageType(IMAGES[type])).toBe(type);
    // Also as a view over a larger buffer.
    const padded = Buffer.concat([Buffer.from('xx'), IMAGES[type]]);
    expect(detectImageType(padded.subarray(2))).toBe(type);
  });

  it.each(types)('rejects %s cut anywhere', (type) => {
    const image = IMAGES[type];
    for (let length = 0; length < image.length - 1; length++) {
      expect(detectImageType(image.subarray(0, length))).toBeNull();
    }
  });

  it.each(types)('rejects text that starts like %s', (type) => {
    const fake = Buffer.concat([
      IMAGES[type].subarray(0, 12),
      Buffer.from('<script>alert(1)</script>'.repeat(20)),
    ]);
    expect(detectImageType(fake)).toBeNull();
  });

  it('rejects other files', () => {
    for (const text of ['', 'hello', '%PDF-1.7', '<svg xmlns="x"></svg>']) {
      expect(detectImageType(Buffer.from(text))).toBeNull();
    }
    expect(detectImageType(Buffer.from('GIF89a'.padEnd(100, '\0')))).toBeNull();
  });

  it('rejects images without dimensions', () => {
    const png = Buffer.from(IMAGES['image/png']);
    png.writeUInt32BE(0, 16);
    expect(detectImageType(png)).toBeNull();
  });
});
