import {
  Body,
  Controller,
  Get,
  type INestApplication,
  Post,
  Query,
} from '@nestjs/common';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { IsString } from 'class-validator';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import {
  AdminOnly,
  type AuthenticatedUser,
  CurrentUser,
  Public,
} from '../../src/shared/presentation/access.decorators.js';
import { PaginationQueryDto } from '../../src/shared/presentation/pagination-query.dto.js';

export class ProbeBodyDto {
  @IsString()
  name: string;
}

/** Test-only routes that exercise the global pipe, filter and rate limit before real endpoints exist. */
@Controller('probe')
export class ProbeController {
  @Public()
  @Post()
  create(@Body() body: ProbeBodyDto): ProbeBodyDto {
    return body;
  }

  @Public()
  @Get()
  list(@Query() query: PaginationQueryDto): PaginationQueryDto {
    return query;
  }

  @Get('private')
  whoAmI(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }

  @AdminOnly()
  @Get('admin')
  adminOnly(): { ok: true } {
    return { ok: true };
  }
}

export async function createTestApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (
    builder,
  ) => builder,
): Promise<INestApplication<App>> {
  const moduleRef = await customize(
    Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    }),
  ).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>({
    logger: false,
  });
  configureApp(app);
  await app.init();
  return app;
}
