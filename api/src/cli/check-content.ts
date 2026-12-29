import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { CheckContentFilesUseCase } from '../modules/content/application/check-content-files.use-case.js';

// npm run content:check. Only reads: the database and the bucket of your .env.
const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['error', 'warn'],
});
try {
  const { checked, missing } = await app
    .get(CheckContentFilesUseCase)
    .execute();
  for (const { slug, file } of missing) {
    console.log(`FALTA  ${slug}: ${file === 'video' ? 'video' : 'miniatura'}`);
  }
  console.log(
    `${checked} contenidos publicados, ${missing.length} archivos faltantes`,
  );
  if (missing.length > 0) process.exitCode = 1;
} catch (error) {
  // Only the message: a database error also carries the query parameters.
  console.error(error instanceof Error ? error.message : 'Check failed');
  process.exitCode = 1;
} finally {
  await app.close();
}
