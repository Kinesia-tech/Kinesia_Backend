import { randomUUID } from 'node:crypto';
import { InvalidFieldError } from '../domain/domain-error.js';
import type { FileStorage } from '../domain/file-storage.port.js';
import {
  detectImageType,
  IMAGE_EXTENSIONS,
  type ImageType,
  MAX_IMAGE_BYTES,
} from '../domain/image.js';

/** The folder and the owner give the key its prefix: `avatars/<user id>/<random>.jpg`. */
export interface ImageOwner {
  folder: 'avatars' | 'logos';
  ownerId: string;
}

const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';

export class ImageUploadService {
  constructor(private readonly storage: FileStorage) {}

  async start(
    owner: ImageOwner,
    file: { contentType: ImageType; sizeBytes: number },
  ): Promise<{ uploadUrl: string; key: string }> {
    const key = `${owner.folder}/${owner.ownerId}/${randomUUID()}.${IMAGE_EXTENSIONS[file.contentType]}`;
    return {
      uploadUrl: await this.storage.createUploadUrl({ key, ...file }),
      key,
    };
  }

  /** Call it before saving a key sent by a client. Files that break the rules are deleted. */
  async verify(owner: ImageOwner, key: string, field: string): Promise<void> {
    const pattern = new RegExp(
      `^${owner.folder}/${owner.ownerId}/${UUID}\\.(?:jpg|png|webp)$`,
    );
    if (!pattern.test(key)) {
      // Never deleted: it may be someone else's file.
      throw new InvalidFieldError(field, 'Esta imagen no te pertenece.');
    }
    const file = await this.storage.stat(key);
    if (!file) {
      throw new InvalidFieldError(field, 'La imagen no se terminó de subir.');
    }
    if (file.sizeBytes > MAX_IMAGE_BYTES) {
      await this.reject(key, field, 'La imagen no puede pesar más de 2 MB.');
    }
    const actual = detectImageType(await this.storage.read(key));
    if (
      !actual ||
      actual !== file.contentType ||
      !key.endsWith(`.${IMAGE_EXTENSIONS[actual]}`)
    ) {
      await this.reject(
        key,
        field,
        'El archivo no es una imagen JPG, PNG o WebP válida.',
      );
    }
  }

  private async reject(
    key: string,
    field: string,
    message: string,
  ): Promise<never> {
    await this.storage.remove(key);
    throw new InvalidFieldError(field, message);
  }
}
