import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { ContentProgressRepository } from '../domain/content-progress.repository.js';
import { UserContentProgressOrmEntity } from './user-content-progress.orm-entity.js';

export class TypeormContentProgressRepository implements ContentProgressRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  async markPracticed(
    userId: string,
    contentId: string,
    at: Date,
  ): Promise<void> {
    // One statement, so two simultaneous requests cannot create two rows.
    await this.unitOfWork.manager
      .getRepository(UserContentProgressOrmEntity)
      .upsert({ userId, contentId, lastPracticedAt: at }, [
        'userId',
        'contentId',
      ]);
  }
}
