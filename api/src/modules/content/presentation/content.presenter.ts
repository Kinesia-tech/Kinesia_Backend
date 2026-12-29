import type { ContentView } from '../application/dictionary.service.js';
import { ContentType } from '../domain/content.js';
import type { AdminContentDto, ContentDto } from './content.dto.js';

function common(view: ContentView) {
  return {
    id: view.id,
    slug: view.slug,
    label: view.label,
    type: view.type,
    motion: view.motion,
    supportsCamera: view.supportsCamera,
    levelCode: view.levelCode,
    category: view.category,
    thumbnailUrl: view.thumbnailUrl,
  };
}

export function toContentDto(view: ContentView): ContentDto {
  return {
    ...common(view),
    // The database does not allow a published content without a video.
    videoUrl: view.videoUrl ?? '',
    progress: view.progress,
    ...(view.type === ContentType.Phrase
      ? { components: view.components }
      : {}),
  };
}

export function toAdminContentDto(view: ContentView): AdminContentDto {
  return {
    ...common(view),
    videoUrl: view.videoUrl,
    components: view.components,
    status: view.status,
    reviewerName: view.reviewerName,
    publishedAt: view.publishedAt?.toISOString() ?? null,
    position: view.position,
    createdAt: view.createdAt.toISOString(),
    updatedAt: view.updatedAt.toISOString(),
  };
}
