import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import type { EnvironmentVariables } from './config/environment.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  const config =
    app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);
  app.enableShutdownHooks();
  await app.listen(config.get('PORT', { infer: true }));
}

await bootstrap();
