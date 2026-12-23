export const IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

export type ImageType = keyof typeof IMAGE_EXTENSIONS;
export const IMAGE_TYPES = Object.keys(IMAGE_EXTENSIONS) as ImageType[];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_URL_TTL_SECONDS = 15 * 60;

/** Recognizes an image by its structure (header, dimensions and end), whatever its declared type. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (isPng(file)) return 'image/png';
  if (isJpeg(file)) return 'image/jpeg';
  if (isWebp(file)) return 'image/webp';
  return null;
}

const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
const PNG_END = Buffer.from('0000000049454e44ae426082', 'hex');

function isPng(file: Buffer): boolean {
  return (
    file.length > 45 &&
    file.subarray(0, 8).equals(PNG_SIGNATURE) &&
    file.toString('latin1', 12, 16) === 'IHDR' &&
    file.readUInt32BE(16) > 0 &&
    file.readUInt32BE(20) > 0 &&
    file.includes(PNG_END, 33)
  );
}

function isJpeg(file: Buffer): boolean {
  if (file.length < 4 || file.readUInt16BE(0) !== 0xffd8) return false;
  // Walks the segments until the one with the dimensions.
  let offset = 2;
  while (offset + 9 <= file.length && file[offset] === 0xff) {
    const marker = file[offset + 1] ?? 0;
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      const hasSize =
        file.readUInt16BE(offset + 5) > 0 && file.readUInt16BE(offset + 7) > 0;
      return hasSize && file.includes(Buffer.from([0xff, 0xd9]), offset + 9);
    }
    const length = file.readUInt16BE(offset + 2);
    if (length < 2) return false;
    offset += 2 + length;
  }
  return false;
}

function isWebp(file: Buffer): boolean {
  return (
    file.length >= 30 &&
    file.toString('latin1', 0, 4) === 'RIFF' &&
    file.toString('latin1', 8, 12) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(file.toString('latin1', 12, 16)) &&
    // The declared size must fit: a cut file is not an image.
    file.readUInt32LE(4) + 8 <= file.length
  );
}
