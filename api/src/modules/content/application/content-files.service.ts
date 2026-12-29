import {
  IMAGE_RULE,
  type UploadRule,
  type UploadService,
  VIDEO_RULE,
} from '../../../shared/application/upload.service.js';
import type { FileStorage } from '../../../shared/domain/file-storage.port.js';
import { VIDEO_TYPE } from '../../../shared/domain/video.js';

export type FilePurpose = 'VIDEO' | 'THUMBNAIL';

const KINDS: Record<
  FilePurpose,
  { prefix: string; field: string; rule: UploadRule }
> = {
  VIDEO: { prefix: 'contents/videos', field: 'videoKey', rule: VIDEO_RULE },
  THUMBNAIL: {
    prefix: 'contents/thumbnails',
    field: 'thumbnailKey',
    rule: {
      ...IMAGE_RULE,
      messages: {
        ...IMAGE_RULE.messages,
        foreign: 'Esta imagen no se subió desde la administración.',
      },
    },
  },
};

/** Videos and thumbnails of the catalog. They belong to no one: only the general administrator uploads them. */
export class ContentFilesService {
  constructor(
    private readonly uploads: UploadService,
    private readonly storage: FileStorage,
  ) {}

  startUpload(
    purpose: FilePurpose,
    file: { contentType: string; sizeBytes: number },
  ): Promise<{ uploadUrl: string; key: string }> {
    const { prefix, rule } = KINDS[purpose];
    return this.uploads.start(prefix, file, rule);
  }

  async verify(purpose: FilePurpose, key: string): Promise<void> {
    const { prefix, field, rule } = KINDS[purpose];
    await this.uploads.verify(prefix, key, field, rule);
  }

  /** For files that are already on this computer (content:import). */
  async storeVideo(body: Uint8Array): Promise<string> {
    const key = this.uploads.newKey(KINDS.VIDEO.prefix, VIDEO_TYPE, VIDEO_RULE);
    await this.storage.write(key, body, VIDEO_TYPE);
    return key;
  }

  async remove(keys: (string | null | undefined)[]): Promise<void> {
    for (const key of keys) if (key) await this.storage.remove(key);
  }
}
