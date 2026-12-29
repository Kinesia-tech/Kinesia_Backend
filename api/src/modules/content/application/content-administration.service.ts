import type { Clock } from '../../../shared/domain/clock.port.js';
import { InvalidFieldError } from '../../../shared/domain/domain-error.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { AuditAction } from '../../audit/domain/audit-entry.js';
import type { CatalogRepository } from '../domain/catalog.repository.js';
import {
  type Content,
  type ContentChanges,
  ContentInPublishedPhraseError,
  ContentMotion,
  ContentNotFoundError,
  type ContentReference,
  ContentStatus,
  ContentType,
  ContentWithoutVideoError,
  MAX_PHRASE_COMPONENTS,
  MIN_PHRASE_COMPONENTS,
  PhraseNotReadyError,
  SlugAndTypeFixedError,
} from '../domain/content.js';
import type { ContentRepository } from '../domain/content.repository.js';
import { contentSlug, isLetter } from '../domain/slug.js';
import type { ContentFilesService } from './content-files.service.js';

export interface ContentInput {
  categoryId: string;
  label: string;
  /** Generated from the text when absent. */
  slug?: string | undefined;
  type: ContentType;
  motion?: ContentMotion | undefined;
  supportsCamera?: boolean | undefined;
  videoKey?: string | null | undefined;
  thumbnailKey?: string | null | undefined;
  /** Signs of a phrase, in the order of the LSC. */
  componentIds?: string[] | undefined;
}

export type ContentUpdate = Partial<ContentInput> & {
  position?: number | undefined;
};

/** What only the general administrator does with contents. The actor is null for the commands. */
export class ContentAdministrationService {
  constructor(
    private readonly contents: ContentRepository,
    private readonly catalog: CatalogRepository,
    private readonly files: ContentFilesService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /** Always a draft: someone must review the video first. */
  async create(actorId: string | null, input: ContentInput): Promise<Content> {
    const label = cleanLabel(input.type, input.label);
    const slug = input.slug ?? contentSlug(input.type, label);
    if (!slug) {
      throw new InvalidFieldError(
        'label',
        'Debe tener al menos una letra o un número.',
      );
    }
    await this.verifyFiles(input, null);
    return this.transactions.run(async () => {
      await this.assertCategory(input.categoryId);
      const content = await this.contents.create({
        categoryId: input.categoryId,
        slug,
        label,
        type: input.type,
        // Not guessed from the letter: someone who knows LSC decides it (PEN-15).
        motion: input.motion ?? ContentMotion.Static,
        supportsCamera: input.supportsCamera ?? false,
        videoKey: input.videoKey ?? null,
        thumbnailKey: input.thumbnailKey ?? null,
        position: await this.contents.nextPosition(input.categoryId),
      });
      if (input.componentIds?.length) {
        await this.replaceComponents(content, input.componentIds);
      }
      await this.record(actorId, 'content.created', content, { slug });
      return content;
    });
  }

  /** An absent field is not touched; null deletes the video or the thumbnail. */
  async update(
    actorId: string | null,
    id: string,
    input: ContentUpdate,
  ): Promise<Content> {
    const current = await this.contents.findById(id);
    if (!current) throw new ContentNotFoundError();
    await this.verifyFiles(input, current);

    const { before, after } = await this.transactions.run(async () => {
      const [before] = await this.contents.lockByIds([id]);
      if (!before) throw new ContentNotFoundError();
      const type = input.type ?? before.type;
      const changes = diff(before, {
        ...input,
        label:
          input.label === undefined && input.type === undefined
            ? undefined
            : cleanLabel(type, input.label ?? before.label),
      });
      // Published at least once: the slug may already be in the camera model or in someone's link.
      if (before.publishedAt && (changes.slug ?? changes.type)) {
        throw new SlugAndTypeFixedError();
      }
      if (changes.categoryId) await this.assertCategory(changes.categoryId);
      if (changes.type) await this.changeType(before, changes.type);
      const backToDraft =
        changes.videoKey !== undefined &&
        before.status === ContentStatus.Published;
      if (backToDraft) await this.assertNotInPublishedPhrase(id);
      if (changes.videoKey !== undefined) {
        // The review was of the previous video.
        changes.reviewerName = null;
        if (backToDraft) changes.status = ContentStatus.Draft;
      }

      const after: Content = { ...before, ...changes };
      const fields = Object.keys(changes);
      if (fields.length > 0) await this.contents.update(id, changes);
      if (
        input.componentIds &&
        (await this.replaceComponents(after, input.componentIds))
      ) {
        fields.push('components');
        if (after.status === ContentStatus.Published) {
          await this.assertPhraseReady(after);
        }
      }
      if (fields.length > 0) {
        await this.record(
          actorId,
          backToDraft ? 'content.returned_to_draft' : 'content.updated',
          after,
          { fields },
        );
      }
      return { before, after };
    });

    // The new files are already saved: a failure here only leaves unused ones.
    await this.files.remove([
      before.videoKey === after.videoKey ? null : before.videoKey,
      before.thumbnailKey === after.thumbnailKey ? null : before.thumbnailKey,
    ]);
    return after;
  }

  /** Also brings back an archived one. */
  async publish(
    actorId: string,
    id: string,
    reviewerName: string | null,
  ): Promise<Content> {
    return this.transactions.run(async () => {
      const [content] = await this.contents.lockByIds([id]);
      if (!content) throw new ContentNotFoundError();
      if (content.status === ContentStatus.Published) return content;
      if (!content.videoKey) throw new ContentWithoutVideoError();
      if (content.type === ContentType.Phrase) {
        await this.assertPhraseReady(content);
      }
      const changes = {
        status: ContentStatus.Published,
        reviewerName: reviewerName ?? content.reviewerName,
        publishedAt: this.clock.now(),
        publishedBy: actorId,
      };
      await this.contents.update(id, changes);
      await this.record(actorId, 'content.published', content, {
        reviewerName: changes.reviewerName,
      });
      return { ...content, ...changes };
    });
  }

  async archive(actorId: string, id: string): Promise<void> {
    await this.transactions.run(async () => {
      const [content] = await this.contents.lockByIds([id]);
      if (!content) throw new ContentNotFoundError();
      if (content.status === ContentStatus.Archived) return;
      await this.assertNotInPublishedPhrase(id);
      await this.contents.update(id, { status: ContentStatus.Archived });
      await this.record(actorId, 'content.archived', content, {
        from: content.status,
      });
    });
  }

  private async verifyFiles(
    input: Pick<ContentInput, 'videoKey' | 'thumbnailKey'>,
    current: Content | null,
  ): Promise<void> {
    // A file in use is not checked again: a failed check would delete it.
    if (input.videoKey && input.videoKey !== current?.videoKey) {
      await this.files.verify('VIDEO', input.videoKey);
    }
    if (input.thumbnailKey && input.thumbnailKey !== current?.thumbnailKey) {
      await this.files.verify('THUMBNAIL', input.thumbnailKey);
    }
  }

  private async assertCategory(id: string): Promise<void> {
    if (!(await this.catalog.findCategory(id))) {
      throw new InvalidFieldError('categoryId', 'La categoría no existe.');
    }
  }

  private async changeType(content: Content, type: ContentType): Promise<void> {
    if (type === ContentType.Phrase) {
      const phrases = await this.contents.listPhrasesWith(content.id);
      if (phrases.length > 0) {
        throw new InvalidFieldError(
          'type',
          'Forma parte de una frase: no puede ser otra frase.',
        );
      }
    } else {
      await this.contents.setComponents(content.id, []);
    }
  }

  /** Returns whether something changed. */
  private async replaceComponents(
    phrase: Content,
    ids: string[],
  ): Promise<boolean> {
    const fail = (message: string): never => {
      throw new InvalidFieldError('componentIds', message);
    };
    if (ids.length > 0 && phrase.type !== ContentType.Phrase) {
      fail('Solo una frase tiene señas que la componen.');
    }
    if (ids.length > MAX_PHRASE_COMPONENTS) {
      fail(`Una frase puede tener máximo ${MAX_PHRASE_COMPONENTS} señas.`);
    }
    // Held until the end, so none becomes a phrase or is archived in the meantime.
    const signs = await this.contents.lockByIds([...new Set(ids)]);
    const allowed = new Set(
      signs
        .filter((sign) => sign.type !== ContentType.Phrase)
        .map((sign) => sign.id),
    );
    if (!ids.every((id) => allowed.has(id))) {
      fail('Todas deben ser letras, números o palabras del catálogo.');
    }
    const before = await this.contents.listComponentIds(phrase.id);
    if (before.join() === ids.join()) return false;
    await this.contents.setComponents(phrase.id, ids);
    return true;
  }

  private async assertPhraseReady(phrase: Content): Promise<void> {
    const ids = await this.contents.listComponentIds(phrase.id);
    // Locked, so a sign cannot be archived while its phrase is being published.
    const signs = await this.contents.lockByIds([...new Set(ids)]);
    const unpublished = signs.filter(
      (sign) => sign.status !== ContentStatus.Published,
    );
    if (unpublished.length > 0 || ids.length < MIN_PHRASE_COMPONENTS) {
      throw new PhraseNotReadyError(unpublished.map(toReference));
    }
  }

  private async assertNotInPublishedPhrase(id: string): Promise<void> {
    const phrases = await this.contents.listPhrasesWith(
      id,
      ContentStatus.Published,
    );
    if (phrases.length > 0) throw new ContentInPublishedPhraseError(phrases);
  }

  private record(
    actorUserId: string | null,
    action: AuditAction,
    content: Content,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record({
      actorUserId,
      action,
      entityType: 'content',
      entityId: content.id,
      metadata,
    });
  }
}

const toReference = ({ id, slug, label }: Content): ContentReference => ({
  id,
  slug,
  label,
});

function cleanLabel(type: ContentType, label: string): string {
  const text = label.normalize('NFC').trim();
  if (type !== ContentType.Letter) return text;
  if (!isLetter(text)) {
    throw new InvalidFieldError(
      'label',
      'Una letra es un solo carácter, de la A a la Z o Ñ, sin tilde.',
    );
  }
  return text.toUpperCase();
}

const EDITABLE = [
  'categoryId',
  'label',
  'slug',
  'type',
  'motion',
  'supportsCamera',
  'videoKey',
  'thumbnailKey',
  'position',
] as const;

/** Only what is present and different. */
function diff(content: Content, input: ContentUpdate): ContentChanges {
  return Object.fromEntries(
    EDITABLE.filter(
      (field) => input[field] !== undefined && input[field] !== content[field],
    ).map((field) => [field, input[field]]),
  );
}
