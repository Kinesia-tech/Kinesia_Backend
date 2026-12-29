import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { readEmailSettings } from '../config/email-settings.js';
import type { EnvironmentVariables } from '../config/environment.js';
import {
  readStorageSettings,
  type StorageSettings,
} from '../config/storage-settings.js';
import { ImageUploadService } from './application/image-upload.service.js';
import { UploadService } from './application/upload.service.js';
import { CLOCK } from './domain/clock.port.js';
import { EMAIL_SENDER } from './domain/email-sender.port.js';
import { FILE_STORAGE, type FileStorage } from './domain/file-storage.port.js';
import { PASSWORD_HASHER } from './domain/password-hasher.port.js';
import { TRANSACTION_RUNNER } from './domain/transaction-runner.port.js';
import { Argon2PasswordHasher } from './infrastructure/argon2-password-hasher.js';
import { ConsoleEmailTransport } from './infrastructure/email/console-email.transport.js';
import {
  EMAIL_TRANSPORT,
  type EmailTransport,
} from './infrastructure/email/email-transport.js';
import { LoggingEmailSender } from './infrastructure/email/logging-email.sender.js';
import { ResendEmailTransport } from './infrastructure/email/resend-email.transport.js';
import {
  createSmtpTransporter,
  SmtpEmailTransport,
} from './infrastructure/email/smtp-email.transport.js';
import { createS3Client } from './infrastructure/storage/s3-client.js';
import { S3FileStorageAdapter } from './infrastructure/storage/s3-file-storage.adapter.js';
import { SystemClock } from './infrastructure/system-clock.js';
import { TypeormUnitOfWork } from './infrastructure/typeorm-unit-of-work.js';

/** Separate from the adapter, so tests can point it to a local server. */
export const STORAGE_SETTINGS = Symbol('STORAGE_SETTINGS');

function createEmailTransport(
  config: ConfigService<EnvironmentVariables, true>,
): EmailTransport {
  const settings = readEmailSettings(config);
  switch (settings.provider) {
    case 'console':
      return new ConsoleEmailTransport();
    case 'smtp':
      return new SmtpEmailTransport(
        createSmtpTransporter(settings),
        settings.from,
      );
    case 'resend':
      return new ResendEmailTransport(settings.apiKey, settings.from);
  }
}

@Module({
  providers: [
    {
      provide: TypeormUnitOfWork,
      useFactory: (dataSource: DataSource) => new TypeormUnitOfWork(dataSource),
      inject: [DataSource],
    },
    { provide: TRANSACTION_RUNNER, useExisting: TypeormUnitOfWork },
    { provide: CLOCK, useFactory: () => new SystemClock() },
    { provide: PASSWORD_HASHER, useFactory: () => new Argon2PasswordHasher() },
    {
      provide: EMAIL_TRANSPORT,
      useFactory: createEmailTransport,
      inject: [ConfigService],
    },
    {
      provide: EMAIL_SENDER,
      useFactory: (transport: EmailTransport) =>
        new LoggingEmailSender(transport),
      inject: [EMAIL_TRANSPORT],
    },
    {
      provide: STORAGE_SETTINGS,
      useFactory: (config: ConfigService<EnvironmentVariables, true>) =>
        readStorageSettings((name) => config.get(name, { infer: true })),
      inject: [ConfigService],
    },
    {
      provide: FILE_STORAGE,
      useFactory: (settings: StorageSettings): FileStorage =>
        new S3FileStorageAdapter(createS3Client(settings), settings.bucket),
      inject: [STORAGE_SETTINGS],
    },
    {
      provide: ImageUploadService,
      useFactory: (uploads: UploadService) => new ImageUploadService(uploads),
      inject: [UploadService],
    },
    {
      provide: UploadService,
      useFactory: (storage: FileStorage) => new UploadService(storage),
      inject: [FILE_STORAGE],
    },
  ],
  exports: [
    TypeormUnitOfWork,
    TRANSACTION_RUNNER,
    CLOCK,
    PASSWORD_HASHER,
    EMAIL_SENDER,
    FILE_STORAGE,
    ImageUploadService,
    UploadService,
  ],
})
export class SharedModule {}
