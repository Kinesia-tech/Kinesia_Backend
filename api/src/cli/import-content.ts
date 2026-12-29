import 'reflect-metadata';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import {
  ImportContentUseCase,
  type ImportOutcome,
} from '../modules/content/application/import-content.use-case.js';
import { decodeCsv } from '../modules/content/domain/content-csv.js';
import { LocalVideoFolder } from '../modules/content/infrastructure/local-video-folder.js';

// npm run content:import -- <folder> <csv>         only shows what it would do
// npm run content:import -- <folder> <csv> apply   does it
// `apply` is a word and not an option: PowerShell can drop the `--`, and npm would keep the option
// for itself. This way a mistake ends in the safe mode.
const LABELS: Record<ImportOutcome, string> = {
  create: 'CREAR',
  'add-video': 'AGREGAR VIDEO',
  'replace-video': 'CAMBIAR VIDEO',
  'change-motion': 'CAMBIAR MOVIMIENTO',
  unchanged: 'SIN CAMBIOS',
  skipped: 'OMITIR',
  error: 'ERROR',
};

const [folder, csv, mode, ...rest] = process.argv.slice(2);
if (
  !folder ||
  !csv ||
  (mode !== undefined && mode !== 'apply') ||
  rest.length > 0
) {
  console.error(
    'Uso: npm run content:import -- <carpeta> <archivo.csv> [apply]',
  );
  process.exit(1);
}
if (!existsSync(folder) || !statSync(folder).isDirectory()) {
  console.error(`No existe la carpeta ${folder}`);
  process.exit(1);
}
if (!existsSync(csv)) {
  console.error(`No existe el archivo ${csv}`);
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['error', 'warn'],
});
try {
  const { applied, rows, unusedFiles } = await app
    .get(ImportContentUseCase)
    .execute({
      csv: decodeCsv(await readFile(csv)),
      folder: new LocalVideoFolder(folder),
      apply: mode === 'apply',
    });
  const totals = new Map<ImportOutcome, number>();
  for (const { line, file, slug, outcome, message, warnings } of rows) {
    totals.set(outcome, (totals.get(outcome) ?? 0) + 1);
    const target = file ? `  ${file} -> ${slug || '?'}` : '';
    const notes = [message, ...warnings].filter(Boolean).join('; ');
    console.log(
      `Fila ${line}  ${LABELS[outcome]}${target}${notes ? `  (${notes})` : ''}`,
    );
  }
  for (const name of unusedFiles) {
    console.log(`AVISO  ${name} está en la carpeta, pero no en el CSV`);
  }
  console.log(
    `\n${[...totals].map(([outcome, total]) => `${LABELS[outcome]}: ${total}`).join('  ') || 'El CSV no tiene filas'}`,
  );
  console.log(
    applied
      ? 'Terminado. Lo importado quedó en BORRADOR: revisa cada seña y publícala.'
      : 'MODO DE PRUEBA: no se cambió nada. Para hacerlo, agrega "apply" al final.',
  );
  if (totals.has('error')) process.exitCode = 1;
} catch (error) {
  // Only the message: a database error also carries the query parameters.
  console.error(error instanceof Error ? error.message : 'Import failed');
  process.exitCode = 1;
} finally {
  await app.close();
}
