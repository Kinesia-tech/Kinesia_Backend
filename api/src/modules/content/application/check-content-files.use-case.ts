import type { FileStorage } from '../../../shared/domain/file-storage.port.js';
import type { ContentRepository } from '../domain/content.repository.js';

export interface MissingFile {
  slug: string;
  file: 'video' | 'thumbnail';
}

/** Finds published contents that would show nothing. Only reads. */
export class CheckContentFilesUseCase {
  constructor(
    private readonly contents: ContentRepository,
    private readonly storage: FileStorage,
  ) {}

  async execute(): Promise<{ checked: number; missing: MissingFile[] }> {
    const published = await this.contents.listPublished();
    const missing: MissingFile[] = [];
    for (const { slug, videoKey, thumbnailKey } of published) {
      if (!videoKey || !(await this.storage.stat(videoKey))) {
        missing.push({ slug, file: 'video' });
      }
      if (thumbnailKey && !(await this.storage.stat(thumbnailKey))) {
        missing.push({ slug, file: 'thumbnail' });
      }
    }
    return { checked: published.length, missing };
  }
}
