import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createS3Client } from '../../src/shared/infrastructure/storage/s3-client.js';
import { S3FileStorageAdapter } from '../../src/shared/infrastructure/storage/s3-file-storage.adapter.js';
import { checkStorage } from '../../src/shared/infrastructure/storage/storage-check.js';
import { configureStorageCors } from '../../src/shared/infrastructure/storage/storage-cors.js';
import {
  BUCKET_ADMIN_KEY,
  type FakeS3,
  startFakeS3,
} from '../support/fake-s3.js';

const ORIGINS = ['http://localhost:5173', 'https://app.example.com'];

describe('S3 storage against a local server', { timeout: 20_000 }, () => {
  let s3: FakeS3;
  let storage: S3FileStorageAdapter;
  const newKey = () => `avatars/user/${randomUUID()}.png`;
  const put = (url: string, body: string, type = 'image/png') =>
    fetch(url, { method: 'PUT', headers: { 'Content-Type': type }, body });

  beforeAll(async () => {
    s3 = await startFakeS3();
    storage = new S3FileStorageAdapter(
      createS3Client(s3.settings),
      s3.settings.bucket,
    );
  });
  afterEach(() => {
    s3.state.failing.clear();
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await s3.stop();
  });

  it('signs the type and the size, and adds no checksum', async () => {
    const key = newKey();
    const file = { key, contentType: 'image/png', sizeBytes: 5 };
    const url = await storage.createUploadUrl(file);
    const query = new URL(url).searchParams;
    expect(query.get('X-Amz-SignedHeaders')).toBe(
      'content-length;content-type;host',
    );
    expect(query.get('X-Amz-Expires')).toBe('300');
    expect(url).not.toMatch(/checksum|fake-secret/i);

    expect((await put(url, 'hello', 'text/html')).status).toBe(403);
    expect((await put(url, 'too long')).status).toBe(403);
    expect((await put(url.replace(key, newKey()), 'hello')).status).toBe(403);
    expect((await put(url, 'hello')).status).toBe(200);
    expect(await storage.stat(key)).toEqual({
      sizeBytes: 5,
      contentType: 'image/png',
    });
    expect(Buffer.from(await storage.read(key)).toString()).toBe('hello');
  });

  it('reads only with a signature', async () => {
    const key = newKey();
    s3.put(key, Buffer.from('x'), 'image/png');
    const url = await storage.createDownloadUrl(key, 900);
    expect(new URL(url).searchParams.get('X-Amz-Expires')).toBe('900');
    expect((await fetch(url)).status).toBe(200);
    expect((await fetch(url.split('?')[0])).status).toBe(401);
  });

  it('removes every version, not just the visible one', async () => {
    const key = newKey();
    s3.put(key, Buffer.from('old'), 'image/png');
    s3.put(key, Buffer.from('new'), 'image/png');
    expect(await storage.remove(key)).toBe(true);
    expect(s3.versionsOf(key)).toBe(0);
    expect(await storage.stat(key)).toBeNull();
    expect(await storage.remove(key)).toBe(true);
  });

  it('turns failures into a 503 or false, and logs no key or URL', async () => {
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const key = newKey();
    s3.put(key, Buffer.from('x'), 'image/png');
    s3.state.failing = new Set(['HEAD', 'GET']);
    await expect(storage.stat(key)).rejects.toMatchObject({
      kind: 'unavailable',
      code: 'STORAGE_UNAVAILABLE',
    });
    await expect(storage.read(key)).rejects.toMatchObject({
      code: 'STORAGE_UNAVAILABLE',
    });
    s3.state.failing = new Set(['DELETE']);
    expect(await storage.remove(key)).toBe(false);
    expect(log).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/avatars|http|secret/);
  });

  it('configures CORS with a bucket key, and the check then passes', async () => {
    const { bucket } = s3.settings;
    const failed = (steps: Awaited<ReturnType<typeof checkStorage>>) =>
      steps.filter((step) => !step.ok).map((step) => step.name);
    // Before CORS the check says exactly what is missing.
    expect(failed(await checkStorage(storage, ORIGINS))).toEqual(
      ORIGINS.map((origin) => `CORS allows uploads from ${origin}`),
    );
    await expect(
      configureStorageCors(createS3Client(s3.settings), bucket, ORIGINS),
    ).rejects.toMatchObject({ name: 'AccessDenied' });

    const admin = createS3Client({
      ...s3.settings,
      accessKeyId: BUCKET_ADMIN_KEY,
    });
    expect(await configureStorageCors(admin, bucket, ORIGINS)).toEqual(ORIGINS);
    const steps = await checkStorage(storage, ORIGINS);
    expect(failed(steps)).toEqual([]);
    expect(steps).toHaveLength(10);
  });

  it('the check reports what fails and still tries to delete', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    s3.state.failing = new Set(['GET']);
    const steps = await checkStorage(storage, []);
    expect(steps.filter((step) => !step.ok).map((step) => step.name)).toEqual([
      'Read the content from the API',
      'Download with a signed URL',
    ]);
    expect(steps.at(-1)).toEqual({ name: 'Delete', ok: true });
  });
});
