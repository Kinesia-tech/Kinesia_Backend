import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { VideoFolder } from '../domain/video-folder.port.js';

/** Only reads. The use case asks just for names that `list` returned. */
export class LocalVideoFolder implements VideoFolder {
  constructor(private readonly path: string) {}

  async list(): Promise<string[]> {
    const entries = await readdir(this.path, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && /\.mp4$/i.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  }

  async sizeOf(name: string): Promise<number> {
    return (await stat(join(this.path, name))).size;
  }

  read(name: string): Promise<Uint8Array> {
    return readFile(join(this.path, name));
  }
}
