import { Controller, Get, HttpStatus } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../../shared/presentation/access.decorators.js';
import { ApiException } from '../../../shared/presentation/api-exception.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { CheckHealthUseCase } from '../application/check-health.use-case.js';
import { HealthResponseDto } from './health-response.dto.js';

@ApiTags('health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly checkHealth: CheckHealthUseCase) {}

  @Get()
  @ApiOperation({ summary: 'Liveness and database check' })
  @ApiOkResponse({ type: HealthResponseDto })
  @ApiServiceUnavailableResponse({ type: ErrorResponseDto })
  async check(): Promise<HealthResponseDto> {
    const report = await this.checkHealth.execute();
    if (!report.healthy) {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'SERVICE_UNAVAILABLE',
        'El servicio no está disponible en este momento.',
        { database: report.database },
      );
    }
    return { status: 'ok', database: 'up' };
  }
}
