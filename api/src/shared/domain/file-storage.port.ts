import { DomainError } from './domain-error.js';

export const FILE_STORAGE = Symbol('FILE_STORAGE');

export interface StoredFile {
  sizeBytes: number;
  contentType: string;
}

export interface UploadRequest extends StoredFile {
  key: string;
}

export class StorageUnavailableError extends DomainError {
  constructor() {
    super(
      'unavailable',
      'STORAGE_UNAVAILABLE',
      'No pudimos acceder a los archivos. Inténtalo más tarde.',
    );
  }
}

/** Private bucket: files are reached only through signed URLs. Failures are StorageUnavailableError. */
export interface FileStorage {
  /** The upload must use exactly this type and size. */
  createUploadUrl(request: UploadRequest): Promise<string>;
  createDownloadUrl(key: string, ttlSeconds: number): Promise<string>;
  /** Null when the file does not exist. */
  stat(key: string): Promise<StoredFile | null>;
  read(key: string): Promise<Uint8Array>;
  /** For files the server already has. Browsers use createUploadUrl. */
  write(key: string, body: Uint8Array, contentType: string): Promise<void>;
  /** Resolves to false when it fails, and never rejects: a leftover file must not undo anything. */
  remove(key: string): Promise<boolean>;
}
