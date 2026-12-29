import { randomUUID } from 'node:crypto';
import { InvalidFieldError } from '../domain/domain-error.js';
import type { FileStorage } from '../domain/file-storage.port.js';
import {
  detectImageType,
  IMAGE_EXTENSIONS,
  MAX_IMAGE_BYTES,
} from '../domain/image.js';
import { isMp4Video, MAX_VIDEO_BYTES, VIDEO_TYPE } from '../domain/video.js';

/** What a kind of file must be, checked on the file itself and not on what the client says. */
export interface UploadRule {
  /** Extension of each type it accepts. */
  extensions: Readonly<Record<string, string>>;
  maxBytes: number;
  detectType: (bytes: Uint8Array) => string | null;
  messages: {
    type: string;
    foreign: string;
    missing: string;
    tooBig: string;
    invalid: string;
  };
}

export const IMAGE_RULE: UploadRule = {
  extensions: IMAGE_EXTENSIONS,
  maxBytes: MAX_IMAGE_BYTES,
  detectType: detectImageType,
  messages: {
    type: 'Debe ser una imagen JPG, PNG o WebP.',
    foreign: 'Esta imagen no te pertenece.',
    missing: 'La imagen no se terminó de subir.',
    tooBig: 'La imagen no puede pesar más de 2 MB.',
    invalid: 'El archivo no es una imagen JPG, PNG o WebP válida.',
  },
};

export const VIDEO_RULE: UploadRule = {
  extensions: { [VIDEO_TYPE]: 'mp4' },
  maxBytes: MAX_VIDEO_BYTES,
  detectType: (bytes) => (isMp4Video(bytes) ? VIDEO_TYPE : null),
  messages: {
    type: 'Debe ser un video MP4.',
    foreign: 'Este video no se subió desde la administración.',
    missing: 'El video no se terminó de subir.',
    tooBig: 'El video no puede pesar más de 10 MB.',
    invalid: 'El archivo no es un video MP4 válido.',
  },
};

const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';

export class UploadService {
  constructor(private readonly storage: FileStorage) {}

  newKey(prefix: string, contentType: string, rule: UploadRule): string {
    return `${prefix}/${randomUUID()}.${rule.extensions[contentType]}`;
  }

  async start(
    prefix: string,
    file: { contentType: string; sizeBytes: number },
    rule: UploadRule,
  ): Promise<{ uploadUrl: string; key: string }> {
    if (!Object.hasOwn(rule.extensions, file.contentType)) {
      throw new InvalidFieldError('contentType', rule.messages.type);
    }
    if (file.sizeBytes > rule.maxBytes) {
      throw new InvalidFieldError('sizeBytes', rule.messages.tooBig);
    }
    const key = this.newKey(prefix, file.contentType, rule);
    return {
      uploadUrl: await this.storage.createUploadUrl({ key, ...file }),
      key,
    };
  }

  /** Call it before saving a key sent by a client. Files that break the rules are deleted. */
  async verify(
    prefix: string,
    key: string,
    field: string,
    rule: UploadRule,
  ): Promise<void> {
    const { extensions, maxBytes, messages, detectType } = rule;
    const anyExtension = Object.values(extensions).join('|');
    if (!new RegExp(`^${prefix}/${UUID}\\.(?:${anyExtension})$`).test(key)) {
      // Never deleted: it may be someone else's file.
      throw new InvalidFieldError(field, messages.foreign);
    }
    const file = await this.storage.stat(key);
    if (!file) throw new InvalidFieldError(field, messages.missing);
    if (file.sizeBytes > maxBytes) {
      await this.reject(key, field, messages.tooBig);
    }
    const actual = detectType(await this.storage.read(key));
    if (
      !actual ||
      actual !== file.contentType ||
      !key.endsWith(`.${extensions[actual]}`)
    ) {
      await this.reject(key, field, messages.invalid);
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
