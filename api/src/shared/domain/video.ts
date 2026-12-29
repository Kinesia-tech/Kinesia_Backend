export const VIDEO_TYPE = 'video/mp4';
export const MAX_VIDEO_BYTES = 10 * 1024 * 1024;
/** Above this it still works, but loads slowly on mobile data (INSTRUCTIONS §9). */
export const RECOMMENDED_VIDEO_BYTES = 1.5 * 1024 * 1024;
export const VIDEO_URL_TTL_SECONDS = 60 * 60;

interface Box {
  type: string;
  start: number;
  end: number;
}

/**
 * Recognizes a complete MP4 with video by its structure, whatever its declared type: it starts with
 * `ftyp`, has a video track in `moov` and its data in `mdat`, and no part is cut.
 */
export function isMp4Video(bytes: Uint8Array): boolean {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const boxes = readBoxes(file, 0, file.length);
  // QuickTime (.mov) uses the same structure, but browsers do not all play it.
  if (boxes?.[0]?.type !== 'ftyp' || brandOf(file, boxes[0]) === 'qt  ') {
    return false;
  }
  const movie = boxes.find((box) => box.type === 'moov');
  return (
    movie !== undefined &&
    boxes.some((box) => box.type === 'mdat') &&
    hasVideoTrack(file, movie)
  );
}

const brandOf = (file: Buffer, box: Box) =>
  file.toString('latin1', box.start, box.start + 4);

function hasVideoTrack(file: Buffer, movie: Box): boolean {
  const inside = (box: Box, type: string) =>
    (readBoxes(file, box.start, box.end) ?? []).filter(
      (child) => child.type === type,
    );
  return inside(movie, 'trak')
    .flatMap((track) => inside(track, 'mdia'))
    .flatMap((media) => inside(media, 'hdlr'))
    .some(
      ({ start, end }) =>
        // Version and flags, a reserved field, and then the kind of track.
        end - start >= 12 &&
        file.toString('latin1', start + 8, start + 12) === 'vide',
    );
}

/** Null when a size does not fit: the file is cut or is something else. */
function readBoxes(file: Buffer, from: number, to: number): Box[] | null {
  const boxes: Box[] = [];
  let offset = from;
  while (offset + 8 <= to) {
    const type = file.toString('latin1', offset + 4, offset + 8);
    let header = 8;
    let size = file.readUInt32BE(offset);
    if (size === 1) {
      if (offset + 16 > to) return null;
      header = 16;
      size = Number(file.readBigUInt64BE(offset + 8));
    } else if (size === 0) {
      // Until the end of the file.
      size = to - offset;
    }
    if (size < header || offset + size > to) return null;
    boxes.push({ type, start: offset + header, end: offset + size });
    offset += size;
  }
  return boxes;
}
