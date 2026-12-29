const box = (type: string, ...content: (Buffer | string)[]): Buffer => {
  const body = Buffer.concat(
    content.map((part) =>
      typeof part === 'string' ? Buffer.from(part) : part,
    ),
  );
  const header = Buffer.alloc(8);
  header.writeUInt32BE(body.length + 8);
  header.write(type, 4, 'latin1');
  return Buffer.concat([header, body]);
};

export interface VideoOptions {
  brand?: string;
  /** `soun` makes an audio file. */
  track?: string;
  /** Makes each file different. */
  data?: string;
  bytes?: number;
}

/** The smallest file with the structure of an MP4. It does not play. */
export function mp4({
  brand = 'isom',
  track = 'vide',
  data = 'frames',
  bytes = 0,
}: VideoOptions = {}): Buffer {
  const handler = Buffer.concat([
    Buffer.alloc(8),
    Buffer.from(track),
    Buffer.alloc(12),
  ]);
  return Buffer.concat([
    box('ftyp', brand, Buffer.alloc(4), 'isommp42'),
    box(
      'moov',
      box('mvhd', 'x'),
      box('trak', box('mdia', box('hdlr', handler))),
    ),
    box('mdat', data, Buffer.alloc(bytes)),
  ]);
}
