import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../../shared/presentation/access.decorators.js';
import { ListCurrentDocumentsUseCase } from '../application/list-current-documents.use-case.js';
import { LegalDocumentType } from '../domain/legal-document.js';

export class LegalDocumentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: LegalDocumentType })
  type: LegalDocumentType;

  @ApiProperty({ example: '1.0' })
  version: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ description: 'Markdown' })
  body: string;

  @ApiProperty({ format: 'date-time' })
  publishedAt: string;
}

@ApiTags('legal')
@Controller('legal')
export class LegalController {
  constructor(private readonly listCurrent: ListCurrentDocumentsUseCase) {}

  @Public()
  @Get('documents/current')
  @ApiOperation({ summary: 'Published legal texts, one per type' })
  @ApiOkResponse({ type: [LegalDocumentDto] })
  async current(): Promise<LegalDocumentDto[]> {
    const documents = await this.listCurrent.execute();
    return documents.map((document) => ({
      id: document.id,
      type: document.type,
      version: document.version,
      title: document.title,
      body: document.body,
      publishedAt: document.publishedAt?.toISOString() ?? '',
    }));
  }
}
