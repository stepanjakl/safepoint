import type { KeptRead } from '@/lib/engine/records';
import type { Database } from '@/server/db/client';
import { ensureProcess } from '@/server/db/scope';
import { reads } from '@/server/db/schema';
import { readProcessOf } from '@/server/storage/reads/run-reads';

export async function keepStandInRead(db: Database, id: string) {
  const process = readProcessOf({ id: 'brunch-orders' });
  await ensureProcess(db, process);
  await db
    .insert(reads)
    .values({
      process,
      id,
      readAt: new Date('2026-01-01T00:00:00.000Z'),
      source: 'A stand-in read',
      body: { id } as never,
    })
    .onConflictDoNothing();
}

export async function keepRead(db: Database, read: KeptRead) {
  const process = readProcessOf({ id: 'brunch-orders' });
  await ensureProcess(db, process);
  await db
    .insert(reads)
    .values({
      process,
      id: read.id,
      readAt: new Date(read.readAt),
      source: read.source,
      body: read,
    })
    .onConflictDoNothing();
}
