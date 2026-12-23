import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import {
  Authenticated,
  type AuthenticatedUser,
  CurrentUser,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { CameraConsentUseCase } from '../application/camera-consent.use-case.js';
import { ConsentAcceptedAs } from '../domain/legal-consent.js';
import { LegalDocumentType } from '../domain/legal-document.js';

export class CameraConsentDto {
  @ApiProperty({ format: 'uuid', description: 'The current CAMERA document' })
  @IsUUID(undefined, { message: 'Debe ser el identificador de un documento.' })
  documentId: string;
}

export class ConsentDto {
  @ApiProperty({ enum: LegalDocumentType })
  type: LegalDocumentType;

  @ApiProperty({ example: '1.0' })
  version: string;

  @ApiProperty({ enum: ConsentAcceptedAs })
  acceptedAs: ConsentAcceptedAs;

  @ApiProperty({ format: 'date-time' })
  acceptedAt: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  revokedAt: string | null;
}

@ApiTags('legal')
@Authenticated()
@Controller('legal/consents')
export class ConsentsController {
  constructor(private readonly camera: CameraConsentUseCase) {}

  @Get()
  @ApiOperation({ summary: 'What you have accepted, newest first' })
  @ApiOkResponse({ type: [ConsentDto] })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<ConsentDto[]> {
    const consents = await this.camera.list(user.id);
    return consents.map(({ consent, document }) => ({
      type: document.type,
      version: document.version,
      acceptedAs: consent.acceptedAs,
      acceptedAt: consent.acceptedAt.toISOString(),
      revokedAt: consent.revokedAt?.toISOString() ?? null,
    }));
  }

  @Post('camera')
  @ApiOperation({ summary: 'Accept the current camera notice' })
  @ApiCreatedResponse()
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'DOCUMENT_NOT_CURRENT',
  })
  async accept(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CameraConsentDto,
  ): Promise<void> {
    await this.camera.accept(user.id, body.documentId);
  }

  @Delete('camera')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Withdraw the camera permission' })
  @ApiNoContentResponse()
  async revoke(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.camera.revoke(user.id);
  }
}
