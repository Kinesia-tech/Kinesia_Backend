import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module.js';
import { isSeedName, type SeedName, SEEDS } from './seeds.js';

// npm run seed              runs every seed
// npm run seed -- legal     runs only the named ones
const requested = process.argv.slice(2);
const unknown = requested.filter((name) => !isSeedName(name));
if (unknown.length > 0) {
  console.error(
    `Unknown seed: ${unknown.join(', ')}. Available: ${Object.keys(SEEDS).join(', ')}`,
  );
  process.exit(1);
}
const names = (
  requested.length > 0 ? requested : Object.keys(SEEDS)
) as SeedName[];

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['error', 'warn'],
});
try {
  for (const name of names) {
    await SEEDS[name](app, (line) => console.log(line));
  }
} catch (error) {
  // Only the message: a database error also carries the query parameters.
  console.error(error instanceof Error ? error.message : 'Seed failed');
  process.exitCode = 1;
} finally {
  await app.close();
}
