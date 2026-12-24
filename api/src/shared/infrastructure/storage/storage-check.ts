import { randomUUID } from 'node:crypto';
import type { FileStorage } from '../../domain/file-storage.port.js';

/** A real 1x1 PNG. */
const SAMPLE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const TYPE = 'image/png';

export interface CheckStep {
  name: string;
  ok: boolean;
  detail?: string;
}

/** Repeats what the browser and the API do, with a temporary file it always tries to delete. */
export async function checkStorage(
  storage: FileStorage,
  origins: string[],
): Promise<CheckStep[]> {
  const steps: CheckStep[] = [];
  const key = `checks/${randomUUID()}.png`;
  const step = async (name: string, work: () => Promise<string | null>) => {
    try {
      const problem = await work();
      steps.push(
        problem ? { name, ok: false, detail: problem } : { name, ok: true },
      );
    } catch (error) {
      // Not the message: it could include the signed URL.
      const detail = error instanceof Error ? error.name : 'unknown error';
      steps.push({ name, ok: false, detail });
    }
  };
  const uploadUrl = () =>
    storage.createUploadUrl({
      key,
      contentType: TYPE,
      sizeBytes: SAMPLE.length,
    });
  const put = async (contentType: string, body: Buffer) =>
    (
      await fetch(await uploadUrl(), {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: new Uint8Array(body),
      })
    ).status;

  for (const origin of origins) {
    await step(`CORS allows uploads from ${origin}`, async () => {
      const response = await fetch(await uploadUrl(), {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'PUT',
          'Access-Control-Request-Headers': 'content-type',
        },
      });
      const allowed = response.headers.get('access-control-allow-origin');
      return response.ok && allowed === origin
        ? null
        : `status ${response.status}, allowed origin ${allowed ?? 'none'}`;
    });
  }
  await step('An upload with another type is rejected', async () => {
    const status = await put('text/plain', SAMPLE);
    return status === 403 ? null : `status ${status}, expected 403`;
  });
  await step('An upload with another size is rejected', async () => {
    const status = await put(TYPE, Buffer.concat([SAMPLE, Buffer.from('x')]));
    return status === 403 ? null : `status ${status}, expected 403`;
  });
  await step('Upload with a signed URL', async () => {
    const status = await put(TYPE, SAMPLE);
    return status === 200 ? null : `status ${status}`;
  });
  await step('Read size and type', async () => {
    const file = await storage.stat(key);
    return file?.sizeBytes === SAMPLE.length && file.contentType === TYPE
      ? null
      : 'they do not match what was uploaded';
  });
  await step('Read the content from the API', async () =>
    SAMPLE.equals(await storage.read(key)) ? null : 'the content is different',
  );
  await step('Download with a signed URL', async () => {
    const url = await storage.createDownloadUrl(key, 60);
    const response = await fetch(url);
    return SAMPLE.equals(Buffer.from(await response.arrayBuffer()))
      ? null
      : `status ${response.status}`;
  });
  await step('The bucket is private', async () => {
    const url = new URL(await storage.createDownloadUrl(key, 60));
    url.search = '';
    const { status } = await fetch(url);
    return status === 401 || status === 403
      ? null
      : `status ${status} without a signature`;
  });
  await step('Delete', async () => {
    const removed = await storage.remove(key);
    return removed && (await storage.stat(key)) === null
      ? null
      : `the file is still there: ${key}`;
  });
  return steps;
}
