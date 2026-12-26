import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectToEmptyDatabase, disconnect } from './test-database.js';

const TABLES = [
  'assignment_results',
  'assignments',
  'audit_logs',
  'categories',
  'classroom_enrollments',
  'classroom_requests',
  'classroom_teachers',
  'classrooms',
  'content_components',
  'contents',
  'enrollment_content_progress',
  'game_rounds',
  'institution_memberships',
  'institutions',
  'legal_consents',
  'legal_documents',
  'levels',
  'password_tokens',
  'recognition_attempts',
  'refresh_tokens',
  'round_questions',
  'user_content_progress',
  'user_level_unlocks',
  'users',
];

describe('migrations', () => {
  let dataSource: DataSource;

  const names = async (sql: string): Promise<string[]> => {
    const rows: { name: string }[] = await dataSource.query(sql);
    return rows.map((row) => row.name);
  };
  const tables = () =>
    names(
      `SELECT tablename AS name FROM pg_tables
       WHERE schemaname = 'public' AND tablename <> 'typeorm_migrations' ORDER BY 1`,
    );
  const enumsAndFunctions = () =>
    names(
      `SELECT typname AS name FROM pg_type
       WHERE typnamespace = 'public'::regnamespace AND typtype = 'e'
       UNION ALL
       SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace`,
    );

  beforeAll(async () => {
    dataSource = await connectToEmptyDatabase();
  });

  afterAll(async () => {
    await disconnect(dataSource);
  });

  it('runs, reverts without leftovers and runs again', async () => {
    const executed = await dataSource.runMigrations();
    expect(await tables()).toEqual(TABLES);

    for (let i = 0; i < executed.length; i++) {
      await dataSource.undoLastMigration();
    }
    expect(await tables()).toEqual([]);
    expect(await enumsAndFunctions()).toEqual([]);

    await dataSource.runMigrations();
    expect(await tables()).toEqual(TABLES);
  });

  it('leaves the schema in sync with the entities', async () => {
    const pending = await dataSource.driver.createSchemaBuilder().log();
    expect(pending.upQueries.map((query) => query.query)).toEqual([]);
  });
});
