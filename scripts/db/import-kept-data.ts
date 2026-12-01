import { existsSync } from 'node:fs';
import path from 'node:path';

import { driverFor, open } from '../../server/db/client.ts';

import {
  describe,
  importKeptData,
  refusals,
} from './import-kept-data/report.ts';

const args = process.argv.slice(2);
const unknown = args.filter((arg) => arg !== '--dry-run');
if (unknown.length) {
  console.error(
    `Unknown ${unknown.join(' ')}. Usage: pnpm db:import [--dry-run]`,
  );
  process.exit(2);
}
const dryRun = args.includes('--dry-run');

const dataDir = path.resolve(
  process.env.SAFEPOINT_DATA_DIR || path.join(process.cwd(), 'data'),
);
if (!existsSync(dataDir)) {
  console.error(`${dataDir} is not there: nothing to import.`);
  process.exit(2);
}

const driver = driverFor(process.env, { migrating: true });
const target =
  driver.kind === 'pglite'
    ? `PGlite at ${driver.dataDir}`
    : `the server at ${new URL(driver.url).host}`;

const nothingYet = driver.kind === 'pglite' && !existsSync(driver.dataDir);

let exitCode = 0;
try {
  console.log(
    `${dryRun ? 'Dry run: ' : ''}importing ${dataDir} into ${target}${dryRun && nothingYet ? ' (not there yet: all of it would be new)' : ''}`,
  );
  const opened = await open(
    dryRun && nothingYet ? { kind: 'pglite', dataDir: 'memory://' } : driver,
    { migrate: driver.kind === 'pglite' },
  );
  try {
    const report = await importKeptData(opened.db, dataDir, { dryRun });
    console.log(describe(report, dryRun));
    exitCode = refusals(report) ? 1 : 0;
  } finally {
    await opened.close();
  }
} catch (error) {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  console.error(cause instanceof Error ? cause.message : cause);
  exitCode = 2;
}
process.exitCode = exitCode;
