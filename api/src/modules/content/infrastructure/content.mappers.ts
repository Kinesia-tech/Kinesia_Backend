import type { Category, Level } from '../domain/catalog.js';
import type { Content } from '../domain/content.js';
import type { CategoryOrmEntity } from './category.orm-entity.js';
import type { ContentOrmEntity } from './content.orm-entity.js';
import type { LevelOrmEntity } from './level.orm-entity.js';

export function toLevel(row: LevelOrmEntity): Level {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    position: row.position,
    unlockThreshold: row.unlockThreshold,
  };
}

export function toCategory(row: CategoryOrmEntity): Category {
  return {
    id: row.id,
    levelId: row.levelId,
    slug: row.slug,
    name: row.name,
    description: row.description,
    position: row.position,
  };
}

export function toContent(row: ContentOrmEntity): Content {
  return {
    id: row.id,
    categoryId: row.categoryId,
    slug: row.slug,
    label: row.label,
    type: row.type,
    motion: row.motion,
    supportsCamera: row.supportsCamera,
    videoKey: row.videoKey,
    thumbnailKey: row.thumbnailKey,
    status: row.status,
    reviewerName: row.reviewerName,
    publishedAt: row.publishedAt,
    publishedBy: row.publishedBy,
    position: row.position,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
