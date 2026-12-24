import { describe, expect, it, vi } from 'vitest';
import type { LegalDocumentRepository } from '../domain/legal-document.repository.js';
import {
  type LegalDocument,
  type LegalDocumentDraft,
  LegalDocumentType,
} from '../domain/legal-document.js';
import { LoadLegalDocumentsUseCase } from './load-legal-documents.use-case.js';

const now = new Date('2026-12-23T12:00:00Z');
const earlier = new Date('2026-12-01T12:00:00Z');
const incomplete: LegalDocumentDraft = {
  type: LegalDocumentType.Camera,
  version: '1.0',
  title: 'Aviso',
  body: 'Versión 1.0, [fecha]',
};
const complete = { ...incomplete, body: 'Versión 1.0, 2027-01-10' };

function setup(existing: Partial<LegalDocument> | null, updateSucceeds = true) {
  const create = vi.fn<LegalDocumentRepository['create']>(() =>
    Promise.resolve({} as LegalDocument),
  );
  const updateUnpublished = vi.fn<LegalDocumentRepository['updateUnpublished']>(
    () => Promise.resolve(updateSucceeds),
  );
  const repository: LegalDocumentRepository = {
    create,
    updateUnpublished,
    findByTypeAndVersion: () =>
      Promise.resolve(
        existing && ({ id: 'doc', ...existing } as LegalDocument),
      ),
    findCurrent: () => Promise.resolve(null),
  };
  const useCase = new LoadLegalDocumentsUseCase(repository, {
    now: () => now,
  });
  const load = async (draft: LegalDocumentDraft, publishIncomplete: boolean) =>
    (await useCase.execute({ drafts: [draft], publishIncomplete }))[0];
  return { load, create, updateUnpublished };
}

describe('LoadLegalDocumentsUseCase (DEC-45)', () => {
  it('publishes an incomplete text outside production', async () => {
    const { load, create } = setup(null);
    expect(await load(incomplete, true)).toMatchObject({
      outcome: 'created',
      published: true,
      placeholders: ['[fecha]'],
    });
    expect(create).toHaveBeenCalledWith(incomplete, now);
  });

  it('loads an incomplete text unpublished in production', async () => {
    const { load, create } = setup(null);
    expect(await load(incomplete, false)).toMatchObject({
      outcome: 'created',
      published: false,
    });
    expect(create).toHaveBeenCalledWith(incomplete, null);
  });

  it('completes and publishes a version that was never published', async () => {
    const { load, updateUnpublished } = setup({
      ...incomplete,
      publishedAt: null,
    });
    expect(await load(complete, false)).toMatchObject({
      outcome: 'updated',
      published: true,
    });
    expect(updateUnpublished).toHaveBeenCalledWith('doc', {
      title: complete.title,
      body: complete.body,
      publishedAt: now,
    });
  });

  it('does nothing when an unpublished text is the same and still incomplete', async () => {
    const { load, updateUnpublished } = setup({
      ...incomplete,
      publishedAt: null,
    });
    expect(await load(incomplete, false)).toMatchObject({
      outcome: 'unchanged',
      published: false,
    });
    expect(updateUnpublished).not.toHaveBeenCalled();
  });

  it.each([
    ['unchanged', incomplete],
    ['needs-new-version', complete],
  ])('never modifies a published version (%s)', async (outcome, draft) => {
    const { load, create, updateUnpublished } = setup({
      ...incomplete,
      publishedAt: earlier,
    });
    expect(await load(draft, true)).toMatchObject({ outcome, published: true });
    expect(create).not.toHaveBeenCalled();
    expect(updateUnpublished).not.toHaveBeenCalled();
  });

  it('reports a version published while it was being updated', async () => {
    const { load } = setup({ ...incomplete, publishedAt: null }, false);
    expect(await load(complete, false)).toMatchObject({
      outcome: 'needs-new-version',
      published: true,
    });
  });
});
