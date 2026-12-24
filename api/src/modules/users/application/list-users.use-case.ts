import {
  createPage,
  type Page,
  type PageRequest,
} from '../../../shared/domain/page.js';
import type { UserFilters, UserRepository } from '../domain/user.repository.js';
import type { User } from '../domain/user.js';

export class ListUsersUseCase {
  constructor(private readonly users: UserRepository) {}

  async execute(filters: UserFilters, page: PageRequest): Promise<Page<User>> {
    const { items, total } = await this.users.search(filters, page);
    return createPage(items, total, page);
  }
}
