import type {
  GetMyProfileUseCase,
  MyProfile,
} from '../../users/application/get-my-profile.use-case.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { NotAuthenticatedError } from '../domain/auth.errors.js';

export class GetMeUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly profiles: GetMyProfileUseCase,
  ) {}

  async execute(userId: string): Promise<MyProfile> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotAuthenticatedError();
    return this.profiles.execute(user);
  }
}
