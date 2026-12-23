export interface StorageSettings {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export const STORAGE_VARIABLES = [
  'STORAGE_ENDPOINT',
  'STORAGE_REGION',
  'STORAGE_BUCKET_NAME',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
] as const;
export type StorageVariable = (typeof STORAGE_VARIABLES)[number];

/** Value of .env.example: lets the API start without a bucket, but never in production. */
export const EXAMPLE_STORAGE_VALUE = 'replace-me';

export function readStorageSettings(
  read: (name: StorageVariable) => string,
): StorageSettings {
  return {
    endpoint: read('STORAGE_ENDPOINT'),
    region: read('STORAGE_REGION'),
    bucket: read('STORAGE_BUCKET_NAME'),
    accessKeyId: read('STORAGE_ACCESS_KEY_ID'),
    secretAccessKey: read('STORAGE_SECRET_ACCESS_KEY'),
  };
}

/** Problems that would only show up later as confusing signature errors. */
export function findStorageProblems(settings: StorageSettings): string[] {
  const { endpoint, region } = settings;
  if (!URL.canParse(endpoint) || new URL(endpoint).origin !== endpoint) {
    return ['STORAGE_ENDPOINT must be a URL without a path or trailing slash'];
  }
  const { hostname } = new URL(endpoint);
  return hostname.endsWith('.backblazeb2.com') &&
    hostname !== `s3.${region}.backblazeb2.com`
    ? ['STORAGE_REGION must be the region that appears in STORAGE_ENDPOINT']
    : [];
}
