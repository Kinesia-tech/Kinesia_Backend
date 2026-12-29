import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  type HeadObjectCommandOutput,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Logger } from '@nestjs/common';
import {
  type FileStorage,
  type StoredFile,
  StorageUnavailableError,
  type UploadRequest,
} from '../../domain/file-storage.port.js';

export const UPLOAD_URL_TTL_SECONDS = 5 * 60;
/** A key can hold several versions if its upload URL was used more than once. */
const MAX_VERSIONS = 20;

export class S3FileStorageAdapter implements FileStorage {
  private readonly logger = new Logger(S3FileStorageAdapter.name);

  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
  ) {}

  createUploadUrl(request: UploadRequest): Promise<string> {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: request.key,
        ContentType: request.contentType,
        ContentLength: request.sizeBytes,
      }),
      {
        expiresIn: UPLOAD_URL_TTL_SECONDS,
        // Signed, so the bucket rejects an upload with another type or size.
        signableHeaders: new Set(['host', 'content-type', 'content-length']),
      },
    );
  }

  createDownloadUrl(key: string, ttlSeconds: number): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: ttlSeconds },
    );
  }

  async stat(key: string): Promise<StoredFile | null> {
    const head = await this.attempt('stat', () => this.head(key));
    return (
      head && {
        sizeBytes: head.ContentLength ?? 0,
        contentType: head.ContentType ?? '',
      }
    );
  }

  read(key: string): Promise<Uint8Array> {
    return this.attempt('read', async () => {
      const { Body } = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      if (!Body) throw new Error('Empty response');
      return Body.transformToByteArray();
    });
  }

  async write(
    key: string,
    body: Uint8Array,
    contentType: string,
  ): Promise<void> {
    await this.attempt('write', () =>
      this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      ),
    );
  }

  async remove(key: string): Promise<boolean> {
    try {
      // Backblaze only hides a file deleted by name. Deleting each version removes it for real.
      for (let i = 0; i < MAX_VERSIONS; i++) {
        const head = await this.head(key);
        if (!head) return true;
        await this.client.send(
          new DeleteObjectCommand({
            Bucket: this.bucket,
            Key: key,
            VersionId: head.VersionId,
          }),
        );
      }
      return (await this.head(key)) === null;
    } catch (error) {
      this.logFailure('remove', error);
      return false;
    }
  }

  private async head(key: string): Promise<HeadObjectCommandOutput | null> {
    try {
      return await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (error) {
      if (statusOf(error) === 404) return null;
      throw error;
    }
  }

  private async attempt<T>(
    operation: string,
    work: () => Promise<T>,
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      this.logFailure(operation, error);
      throw new StorageUnavailableError();
    }
  }

  /** Only the kind of error: the message could include a signed URL. */
  private logFailure(operation: string, error: unknown): void {
    const name = error instanceof Error ? error.name : 'unknown';
    this.logger.error(
      `Storage ${operation} failed: ${name} (status ${statusOf(error) ?? 'none'})`,
    );
  }
}

function statusOf(error: unknown): number | undefined {
  return (error as { $metadata?: { httpStatusCode?: number } } | undefined)
    ?.$metadata?.httpStatusCode;
}
