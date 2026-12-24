import { createS3Client } from '../shared/infrastructure/storage/s3-client.js';
import { S3FileStorageAdapter } from '../shared/infrastructure/storage/s3-file-storage.adapter.js';
import { checkStorage } from '../shared/infrastructure/storage/storage-check.js';
import { loadStorageEnvironment } from './storage-environment.js';

// npm run storage:check. Works on the real bucket, with one temporary file.
try {
  const { settings, origins } = loadStorageEnvironment();
  console.log(`Checking bucket ${settings.bucket}`);
  const steps = await checkStorage(
    new S3FileStorageAdapter(createS3Client(settings), settings.bucket),
    origins,
  );
  for (const { name, ok, detail } of steps) {
    console.log(
      `${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`,
    );
  }
  if (steps.some((step) => !step.ok)) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Check failed');
  process.exitCode = 1;
}
