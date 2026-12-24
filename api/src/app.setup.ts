import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import {
  type EnvironmentVariables,
  parseCorsOrigins,
} from './config/environment.js';
import { AllExceptionsFilter } from './shared/presentation/all-exceptions.filter.js';
import { validationExceptionFactory } from './shared/presentation/validation-exception.factory.js';

export const API_PREFIX = 'api/v1';
export const SWAGGER_PATH = 'api/docs';

/** Shared by main.ts and the e2e tests, so tests exercise the real HTTP setup. */
export function configureApp(app: INestApplication): void {
  const config =
    app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);

  app.setGlobalPrefix(API_PREFIX);
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: parseCorsOrigins(config.get('CORS_ORIGINS', { infer: true })),
    // The refresh token travels in an httpOnly cookie (INSTRUCTIONS §6).
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // One message per field: the user fixes them one at a time.
      stopAtFirstError: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  if (config.get('SWAGGER_ENABLED', { infer: true })) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Kinesia API')
        .setDescription('Core backend of Kinesia')
        .setVersion('0.1.0')
        .addBearerAuth()
        .addCookieAuth(
          'kinesia_rt',
          { type: 'apiKey', in: 'cookie' },
          'kinesia_rt',
        )
        .build(),
    );
    SwaggerModule.setup(SWAGGER_PATH, app, document);
  }
}
