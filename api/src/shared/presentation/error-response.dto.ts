import { ApiProperty } from '@nestjs/swagger';

/** Swagger description of the error shape produced by AllExceptionsFilter. */
export class ErrorResponseDto {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({ example: 'VALIDATION_ERROR' })
  code: string;

  @ApiProperty({ example: 'Los datos enviados no son válidos.' })
  message: string;

  @ApiProperty({
    nullable: true,
    example: [{ field: 'email', messages: ['Este campo no está permitido.'] }],
  })
  details: unknown;

  @ApiProperty({ example: '/api/v1/health' })
  path: string;

  @ApiProperty({ example: '2026-12-23T15:00:00.000Z' })
  timestamp: string;
}
