import type {
  ImageOwner,
  ImageUploadService,
} from '../../../shared/application/image-upload.service.js';
import type { FileStorage } from '../../../shared/domain/file-storage.port.js';
import type { ImageType } from '../../../shared/domain/image.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { UserRepository } from '../domain/user.repository.js';
import { type ProfileChanges, UserNotFoundError } from '../domain/user.js';
import type {
  GetMyProfileUseCase,
  MyProfile,
} from './get-my-profile.use-case.js';

const avatarOf = (userId: string): ImageOwner => ({
  folder: 'avatars',
  ownerId: userId,
});

export class UpdateProfileUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly images: ImageUploadService,
    private readonly storage: FileStorage,
    private readonly transactions: TransactionRunner,
    private readonly profiles: GetMyProfileUseCase,
  ) {}

  startAvatarUpload(
    userId: string,
    file: { contentType: ImageType; sizeBytes: number },
  ): Promise<{ uploadUrl: string; key: string }> {
    return this.images.start(avatarOf(userId), file);
  }

  /** An absent field is not touched; null clears the phone or the photo. */
  async execute(userId: string, changes: ProfileChanges): Promise<MyProfile> {
    if (changes.avatarKey) {
      const current = await this.users.findById(userId);
      // Saving the photo already in use must not delete it if a check failed.
      if (current?.avatarKey !== changes.avatarKey) {
        await this.images.verify(
          avatarOf(userId),
          changes.avatarKey,
          'avatarKey',
        );
      }
    }

    const { before, after } = await this.transactions.run(async () => {
      const before = await this.users.lockById(userId);
      if (!before) throw new UserNotFoundError();
      await this.users.updateProfile(userId, changes);
      const after = await this.users.findById(userId);
      if (!after) throw new UserNotFoundError();
      return { before, after };
    });

    if (before.avatarKey && before.avatarKey !== after.avatarKey) {
      // The new photo is already saved: a failure here only leaves an unused file.
      await this.storage.remove(before.avatarKey);
    }
    return this.profiles.execute(after);
  }
}
