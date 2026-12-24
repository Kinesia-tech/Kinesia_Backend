import { createHash, createHmac, randomUUID } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import type { StorageSettings } from '../../src/config/storage-settings.js';

export interface Version {
  id: string;
  /** Null is a delete marker, as Backblaze adds when a file is deleted by name. */
  body: Buffer | null;
  type: string;
}

const REGION = 'test-region';
const SECRET = 'fake-secret';
/** Only this key may change bucket settings: a key restricted to a bucket cannot. */
export const BUCKET_ADMIN_KEY = 'bucket-admin';

const hmac = (key: string | Buffer, data: string) =>
  createHmac('sha256', key).update(data).digest();
const encode = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/** Checks a signed URL as the real service does, with the headers that actually arrived. */
function isSignedUrlValid(request: IncomingMessage, url: URL): boolean {
  const query = url.searchParams;
  const date = query.get('X-Amz-Date') ?? '';
  const signedHeaders = query.get('X-Amz-SignedHeaders') ?? '';
  const scope = `${date.slice(0, 8)}/${REGION}/s3/aws4_request`;
  const canonical = [
    request.method,
    url.pathname,
    [...query]
      .filter(([name]) => name !== 'X-Amz-Signature')
      .map(([name, value]) => `${encode(name)}=${encode(value)}`)
      .sort()
      .join('&'),
    ...signedHeaders
      .split(';')
      .map((name) => `${name}:${String(request.headers[name] ?? '')}`),
    '',
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');
  const toSign = [
    'AWS4-HMAC-SHA256',
    date,
    scope,
    createHash('sha256').update(canonical).digest('hex'),
  ].join('\n');
  const key = [REGION, 's3', 'aws4_request'].reduce<Buffer>(
    hmac,
    hmac(`AWS4${SECRET}`, date.slice(0, 8)),
  );
  return hmac(key, toSign).toString('hex') === query.get('X-Amz-Signature');
}

/** A local stand-in for Backblaze: versions, delete markers, signatures and CORS. */
export async function startFakeS3() {
  const files = new Map<string, Version[]>();
  const state = {
    /** Methods that answer 500. */
    failing: new Set<string>(),
    corsXml: '',
    requests: [] as string[],
  };
  const allowedOrigins = () =>
    [...state.corsXml.matchAll(/<AllowedOrigin>([^<]+)</g)].map((m) => m[1]);

  const handle = async (
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> => {
    const method = request.method ?? '';
    const url = new URL(request.url ?? '/', 'http://local');
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const end = (status: number, headers = {}, content?: Buffer | string) =>
      response.writeHead(status, headers).end(content);
    state.requests.push(`${method} ${url.pathname}`);

    if (method === 'OPTIONS') {
      const origin = request.headers.origin ?? '';
      return void (allowedOrigins().includes(origin)
        ? end(200, { 'access-control-allow-origin': origin })
        : end(403));
    }
    const authorization = request.headers.authorization ?? '';
    if (url.searchParams.has('X-Amz-Signature')) {
      if (!isSignedUrlValid(request, url)) return void end(403);
    } else if (!authorization) {
      return void end(401);
    }
    if (state.failing.has(method)) return void end(500);

    if (url.searchParams.has('cors')) {
      if (!authorization.includes(`Credential=${BUCKET_ADMIN_KEY}/`)) {
        return void end(
          403,
          { 'content-type': 'application/xml' },
          '<Error><Code>AccessDenied</Code><Message>not entitled</Message></Error>',
        );
      }
      if (method === 'PUT') state.corsXml = body.toString();
      return void end(
        200,
        { 'content-type': 'application/xml' },
        state.corsXml,
      );
    }

    const key = decodeURIComponent(url.pathname.split('/').slice(2).join('/'));
    const versions = files.get(key) ?? [];
    const latest = versions.at(-1);
    if (method === 'PUT') {
      const type = request.headers['content-type'] ?? '';
      files.set(key, [...versions, { id: randomUUID(), body, type }]);
      return void end(200);
    }
    if (method === 'DELETE') {
      const id = url.searchParams.get('versionId');
      files.set(
        key,
        id
          ? versions.filter((version) => version.id !== id)
          : [...versions, { id: randomUUID(), body: null, type: '' }],
      );
      return void end(204);
    }
    if (!latest?.body) return void end(404);
    end(
      200,
      {
        'content-type': latest.type,
        'content-length': latest.body.length,
        'x-amz-version-id': latest.id,
      },
      method === 'HEAD' ? undefined : latest.body,
    );
  };

  const server = createServer((request, response) => {
    handle(request, response).catch(() => response.writeHead(500).end());
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const settings: StorageSettings = {
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    region: REGION,
    bucket: 'kinesia-test',
    accessKeyId: 'restricted',
    secretAccessKey: SECRET,
  };
  return {
    settings,
    state,
    /** Versions kept in the bucket, including the hidden ones. */
    versionsOf: (key: string) => files.get(key)?.length ?? 0,
    put: (key: string, body: Buffer, type: string) =>
      files.set(key, [
        ...(files.get(key) ?? []),
        { id: randomUUID(), body, type },
      ]),
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

export type FakeS3 = Awaited<ReturnType<typeof startFakeS3>>;
