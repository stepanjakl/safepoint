import 'server-only';

import type { Database } from './client';
import { processes } from './schema';

export async function ensureProcess(db: Database, id: string) {
  await db.insert(processes).values({ id }).onConflictDoNothing();
}
