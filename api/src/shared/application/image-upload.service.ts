import type { ImageType } from '../domain/image.js';
import { IMAGE_RULE, type UploadService } from './upload.service.js';

/** The folder and the owner give the key its prefix: `avatars/<user id>/<random>.jpg`. */
export interface ImageOwner {
  folder: 'avatars' | 'logos';
  ownerId: string;
}

const prefixOf = ({ folder, ownerId }: ImageOwner) => `${folder}/${ownerId}`;

/** Images that belong to a person or an institution. */
export class ImageUploadService {
  constructor(private readonly uploads: UploadService) {}

  start(
    owner: ImageOwner,
    file: { contentType: ImageType; sizeBytes: number },
  ): Promise<{ uploadUrl: string; key: string }> {
    return this.uploads.start(prefixOf(owner), file, IMAGE_RULE);
  }

  /** Call it before saving a key sent by a client. Files that break the rules are deleted. */
  verify(owner: ImageOwner, key: string, field: string): Promise<void> {
    return this.uploads.verify(prefixOf(owner), key, field, IMAGE_RULE);
  }
}
