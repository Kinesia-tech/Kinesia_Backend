import {
  Body,
  Controller,
  Delete,
  Header,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  Authenticated,
  type AuthenticatedUser,
  CurrentUser,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import {
  ImageUploadDto,
  UploadUrlDto,
} from '../../../shared/presentation/image-upload.dto.js';
import { MeDto } from '../../../shared/presentation/me.dto.js';
import { STRICT_RATE_LIMIT } from '../../../shared/presentation/rate-limits.js';
import { AccountService } from '../application/account.service.js';
import { UpdateProfileUseCase } from '../application/update-profile.use-case.js';
import { DeleteAccountDto, UpdateProfileDto } from './users.dto.js';

const errorBody = { type: ErrorResponseDto };

@ApiTags('profile')
@Authenticated()
@Controller('users/me')
export class ProfileController {
  constructor(
    private readonly profile: UpdateProfileUseCase,
    private readonly accounts: AccountService,
  ) {}

  @Patch()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Change your name, phone or photo' })
  @ApiOkResponse({ type: MeDto })
  @ApiBadRequestResponse(errorBody)
  @ApiServiceUnavailableResponse({
    ...errorBody,
    description: 'STORAGE_UNAVAILABLE',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateProfileDto,
  ): Promise<MeDto> {
    return this.profile.execute(user.id, body);
  }

  @Post('uploads')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get a URL to upload your photo' })
  @ApiCreatedResponse({ type: UploadUrlDto })
  @ApiBadRequestResponse(errorBody)
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ImageUploadDto,
  ): Promise<UploadUrlDto> {
    return this.profile.startAvatarUpload(user.id, {
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
    });
  }

  // Limited like the login: it also tells whether a password is right.
  @Throttle(STRICT_RATE_LIMIT)
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete your account and close its sessions' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse(errorBody)
  @ApiConflictResponse({
    ...errorBody,
    description: 'LAST_ADMINISTRATOR or LAST_INSTITUTION_ADMIN',
  })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: DeleteAccountDto,
  ): Promise<void> {
    await this.accounts.deleteOwn(user.id, body.password);
  }
}
