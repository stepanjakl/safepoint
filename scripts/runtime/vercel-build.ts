import { spawnSync } from 'node:child_process';

import { buildPlan } from './vercel-build/plan.ts';

const plan = buildPlan(process.env);

function run(command: string, args: string[]) {
  const { status } = spawnSync(command, args, { stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}

if (plan.kind === 'refuse') {
  console.error(plan.message);
  process.exit(1);
}
if (plan.kind === 'build') {
  console.log(`Not migrating: ${plan.reason}.`);
} else {
  console.log('Migrating the production database before the build.');
  run(process.execPath, [
    '--conditions=react-server',
    'scripts/db/db.ts',
    'migrate',
    '--direct',
  ]);
}
run('pnpm', ['build']);
