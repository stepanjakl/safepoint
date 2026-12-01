import { driverFor, open } from '../../server/db/client.ts';
import { dropEverything, resetRefusal } from '../../server/db/reset.ts';

const command = process.argv[2];
if (command !== 'migrate' && command !== 'reset') {
  console.error('Usage: node scripts/db/db.ts migrate | reset');
  process.exit(1);
}

if (process.argv.includes('--direct') && !process.env.DATABASE_URL_UNPOOLED) {
  console.error('Refused: --direct needs DATABASE_URL_UNPOOLED.');
  process.exit(1);
}

const driver = driverFor(process.env, { migrating: true });
const target =
  driver.kind === 'pglite'
    ? `PGlite at ${driver.dataDir}`
    : `the server at ${new URL(driver.url).host}`;

if (command === 'reset') {
  const refusal = resetRefusal(driver);
  if (refusal) {
    console.error(refusal);
    process.exit(1);
  }
}

const opened = await open(driver, { migrate: false });
try {
  if (command === 'reset') {
    await dropEverything(opened.db);
    console.log(`Dropped everything in ${target}.`);
  }
  await opened.migrate();
  console.log(`Migrations applied to ${target}.`);
} catch (error) {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  console.error(cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
} finally {
  await opened.close();
}
