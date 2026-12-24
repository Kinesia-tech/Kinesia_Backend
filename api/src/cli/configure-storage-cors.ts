import { createS3Client } from '../shared/infrastructure/storage/s3-client.js';
import { configureStorageCors } from '../shared/infrastructure/storage/storage-cors.js';
import { loadStorageEnvironment } from './storage-environment.js';

// npm run storage:cors. Replaces the CORS rules of the real bucket.
// Backblaze does not let a key restricted to one bucket change its settings, so this needs a
// temporary key. It is read only from the terminal and must be deleted afterwards.
try {
  const { settings, origins } = loadStorageEnvironment();
  const accessKeyId = process.env.STORAGE_CORS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.STORAGE_CORS_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      'Set STORAGE_CORS_ACCESS_KEY_ID and STORAGE_CORS_SECRET_ACCESS_KEY in the terminal, with a temporary key for all buckets',
    );
  }
  const saved = await configureStorageCors(
    createS3Client({ ...settings, accessKeyId, secretAccessKey }),
    settings.bucket,
    origins,
  );
  console.log(`Bucket ${settings.bucket} accepts: ${saved.join(', ')}`);
  console.log('Now delete the temporary key in Backblaze.');
} catch (error) {
  console.error(
    error instanceof Error ? `${error.name}: ${error.message}` : 'CORS failed',
  );
  process.exitCode = 1;
}
