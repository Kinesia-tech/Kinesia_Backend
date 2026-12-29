import type { Clock } from '../../../shared/domain/clock.port.js';
import type { FileStorage } from '../../../shared/domain/file-storage.port.js';
import { IMAGE_URL_TTL_SECONDS } from '../../../shared/domain/image.js';
import {
  createPage,
  type Page,
  type PageRequest,
} from '../../../shared/domain/page.js';
import { VIDEO_URL_TTL_SECONDS } from '../../../shared/domain/video.js';
import type { ContentProgressRepository } from '../../progress/domain/content-progress.repository.js';
import { ContentNotFoundError, ContentStatus } from '../domain/content.js';
import type {
  ContentDetails,
  ContentFilters,
  ContentRepository,
} from '../domain/content.repository.js';

export interface ContentView extends Omit<
  ContentDetails,
  'videoKey' | 'thumbnailKey' | 'publishedBy'
> {
  /** Signed, valid for 60 minutes. */
  videoUrl: string | null;
  /** Signed, valid for 15 minutes. */
  thumbnailUrl: string | null;
}

const ONE = { page: 1, pageSize: 1 };

/** Reads contents. Outside the administration, only the published ones exist. */
export class DictionaryService {
  constructor(
    private readonly contents: ContentRepository,
    private readonly progress: ContentProgressRepository,
    private readonly storage: FileStorage,
    private readonly clock: Clock,
  ) {}

  searchPublished(
    userId: string,
    filters: Omit<ContentFilters, 'id' | 'status'>,
    page: PageRequest,
  ): Promise<Page<ContentView>> {
    return this.search(
      { ...filters, status: ContentStatus.Published },
      userId,
      page,
    );
  }

  searchAll(
    filters: ContentFilters,
    page: PageRequest,
  ): Promise<Page<ContentView>> {
    return this.search(filters, null, page);
  }

  getPublished(userId: string, id: string): Promise<ContentView> {
    return this.getOne({ id, status: ContentStatus.Published }, userId);
  }

  getAny(id: string): Promise<ContentView> {
    return this.getOne({ id }, null);
  }

  /** Watching a sign is not an answer: it does not count to master it. */
  async markPracticed(userId: string, id: string): Promise<void> {
    const content = await this.contents.findById(id);
    if (content?.status !== ContentStatus.Published) {
      throw new ContentNotFoundError();
    }
    await this.progress.markPracticed(userId, id, this.clock.now());
  }

  private async getOne(
    filters: ContentFilters,
    userId: string | null,
  ): Promise<ContentView> {
    const { items } = await this.search(filters, userId, ONE);
    if (!items[0]) throw new ContentNotFoundError();
    return items[0];
  }

  private async search(
    filters: ContentFilters,
    userId: string | null,
    page: PageRequest,
  ): Promise<Page<ContentView>> {
    const { items, total } = await this.contents.search(filters, userId, page);
    const views = await Promise.all(items.map((item) => this.toView(item)));
    return createPage(views, total, page);
  }

  /** Copies field by field, so a new column is never published by accident. */
  private async toView(item: ContentDetails): Promise<ContentView> {
    const sign = (key: string | null, ttl: number) =>
      key ? this.storage.createDownloadUrl(key, ttl) : null;
    return {
      id: item.id,
      slug: item.slug,
      label: item.label,
      type: item.type,
      motion: item.motion,
      supportsCamera: item.supportsCamera,
      status: item.status,
      levelCode: item.levelCode,
      category: item.category,
      videoUrl: await sign(item.videoKey, VIDEO_URL_TTL_SECONDS),
      thumbnailUrl: await sign(item.thumbnailKey, IMAGE_URL_TTL_SECONDS),
      components: item.components,
      progress: item.progress,
      reviewerName: item.reviewerName,
      publishedAt: item.publishedAt,
      position: item.position,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}
