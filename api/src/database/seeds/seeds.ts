import { readFile } from 'node:fs/promises';
import type { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { parseAdminSeedEnvironment } from '../../config/admin-seed-environment.js';
import { NodeEnvironment } from '../../config/environment.js';
import { LoadCatalogUseCase } from '../../modules/content/application/load-catalog.use-case.js';
import { LoadLegalDocumentsUseCase } from '../../modules/legal/application/load-legal-documents.use-case.js';
import { EnsureAdminUseCase } from '../../modules/users/application/ensure-admin.use-case.js';
import { parseLegalDraft } from './legal-draft.js';

type Log = (line: string) => void;
type Seed = (app: INestApplicationContext, log: Log) => Promise<void>;

/** The seeds run from a checkout (terminal or CI), so the documentation is available. */
const LEGAL_DRAFT_URL = new URL(
  '../../../docs/LEGAL_DRAFT.md',
  import.meta.url,
);

const seedAdmin: Seed = async (app, log) => {
  const config = app.get(ConfigService);
  const input = parseAdminSeedEnvironment({
    nodeEnv: config.getOrThrow<NodeEnvironment>('NODE_ENV'),
    email: config.get<string>('ADMIN_EMAIL'),
    password: config.get<string>('ADMIN_PASSWORD'),
  });
  const { created, user } = await app.get(EnsureAdminUseCase).execute(input);
  log(
    created
      ? `admin: created ${user.userCode}`
      : `admin: ${user.userCode} already exists, nothing changed`,
  );
};

const seedLegal: Seed = async (app, log) => {
  const nodeEnv = app
    .get(ConfigService)
    .getOrThrow<NodeEnvironment>('NODE_ENV');
  const results = await app.get(LoadLegalDocumentsUseCase).execute({
    drafts: parseLegalDraft(await readFile(LEGAL_DRAFT_URL, 'utf8')),
    publishIncomplete: nodeEnv !== NodeEnvironment.Production,
  });
  for (const result of results) {
    const state = result.published ? 'published' : 'NOT published';
    log(`legal: ${result.type} v${result.version} ${result.outcome}, ${state}`);
    if (result.outcome === 'needs-new-version') {
      log('  the published text differs from the draft: use a new version');
    }
    if (result.placeholders.length > 0) {
      log(`  to complete (PEN-09): ${result.placeholders.join(' ')}`);
    }
  }
};

const seedCatalog: Seed = async (app, log) => {
  const { categories, letters } = await app.get(LoadCatalogUseCase).execute();
  log(`catalog: ${categories} categories and ${letters} draft letters created`);
};

export const SEEDS = {
  admin: seedAdmin,
  legal: seedLegal,
  catalog: seedCatalog,
} as const;
export type SeedName = keyof typeof SEEDS;

export function isSeedName(name: string): name is SeedName {
  return Object.hasOwn(SEEDS, name);
}
