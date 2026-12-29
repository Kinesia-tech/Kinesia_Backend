import { describe, expect, it } from 'vitest';
import { IMAGES } from '../../../test/support/images.js';
import { mp4 } from '../../../test/support/videos.js';
import { isMp4Video } from './video.js';

const size = (value: number) => {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32BE(value);
  return buffer;
};

describe('isMp4Video', () => {
  it('accepts a video, with its data before or after the index', () => {
    const video = mp4();
    expect(isMp4Video(video)).toBe(true);
    const moov = video.indexOf('moov') - 4;
    const mdat = video.indexOf('mdat') - 4;
    const reordered = Buffer.concat([
      video.subarray(0, moov),
      video.subarray(mdat),
      video.subarray(moov, mdat),
    ]);
    expect(isMp4Video(reordered)).toBe(true);
  });

  it('accepts the other two ways of writing a size', () => {
    const video = mp4();
    const mdat = video.indexOf('mdat') - 4;
    const before = video.subarray(0, mdat);
    const untilTheEnd = [before, size(0), Buffer.from('mdat-frames')];
    expect(isMp4Video(Buffer.concat(untilTheEnd))).toBe(true);
    const long = Buffer.alloc(8);
    long.writeBigUInt64BE(22n);
    expect(
      isMp4Video(
        Buffer.concat([
          before,
          size(1),
          Buffer.from('mdat'),
          long,
          Buffer.from('frames'),
        ]),
      ),
    ).toBe(true);
    const cut = [before, size(1), Buffer.from('mdat')];
    expect(isMp4Video(Buffer.concat(cut))).toBe(false);
  });

  it.each([
    ['nothing', Buffer.alloc(0)],
    ['text', Buffer.from('<html>not a video</html>')],
    ['an image', IMAGES['image/png']],
    ['a cut file', mp4().subarray(0, -1)],
    ['only the header', mp4().subarray(0, 24)],
    ['a QuickTime file', mp4({ brand: 'qt  ' })],
    ['an audio file', mp4({ track: 'soun' })],
    ['a file without data', mp4().subarray(0, mp4().indexOf('mdat') - 4)],
  ])('rejects %s', (_name, file) => {
    expect(isMp4Video(file)).toBe(false);
  });
});
