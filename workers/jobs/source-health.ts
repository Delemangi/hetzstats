import { eq } from 'drizzle-orm';

import type { Database } from '../db/client.ts';

import { runBatch } from '../db/client.ts';
import { sourceGaps, sources } from '../db/schema.ts';

const GAP_AFTER_MISSED_POLLS = 3;
const MIN_KEPT_SHARE = 0.5;
const SHRINKS_BEFORE_ACCEPTED = 5;

export type SourceName = 'addons' | 'auction' | 'cloud' | 'dedicated' | 'tax';
type Source = typeof sources.$inferSelect;

// A feed that suddenly lost half its items is more likely broken than sold
// out. It is rejected until it has said the same thing several times in a row.
export const isSuspicious = (source: Source | undefined, items: number) =>
  items === 0 ||
  (source !== undefined &&
    items < source.items * MIN_KEPT_SHARE &&
    source.shrinks + 1 < SHRINKS_BEFORE_ACCEPTED);

const readSource = (database: Database, name: SourceName) =>
  database.select().from(sources).where(eq(sources.name, name)).get();

const recordFailure = async (
  database: Database,
  name: SourceName,
  now: number,
  message: string,
  isShrink: boolean,
) => {
  const source = await readSource(database, name);
  const state = {
    failures: (source?.failures ?? 0) + 1,
    lastError: message.slice(0, 500),
    lastErrorAt: now,
    shrinks: isShrink ? (source?.shrinks ?? 0) + 1 : (source?.shrinks ?? 0),
  };

  await database
    .insert(sources)
    .values({ name, ...state })
    .onConflictDoUpdate({ set: state, target: sources.name });
};

const recordSuccess = async (
  database: Database,
  name: SourceName,
  { interval, items, now }: { interval: number; items: number; now: number },
  source: Source | undefined,
) => {
  const state = { failures: 0, items, lastOkAt: now, shrinks: 0 };
  const lastOkAt = source?.lastOkAt ?? now;
  const hasGap = now - lastOkAt > interval * GAP_AFTER_MISSED_POLLS;

  await runBatch(database, [
    database
      .insert(sources)
      .values({ name, ...state })
      .onConflictDoUpdate({ set: state, target: sources.name }),
    ...(hasGap
      ? [
          database
            .insert(sourceGaps)
            .values({ from: lastOkAt, source: name, to: now })
            .onConflictDoNothing(),
        ]
      : []),
  ]);
};

// Fetches, sanity-checks and stores one source. Never throws.
export const pollSource = async <T>(
  database: Database,
  options: {
    fetch: () => Promise<{ items: T[]; raw: string }>;
    interval: number;
    name: SourceName;
    now: number;
    store: (items: T[], raw: string) => Promise<void>;
  },
) => {
  const { interval, name, now } = options;

  try {
    const [{ items, raw }, source] = await Promise.all([
      options.fetch(),
      readSource(database, name),
    ]);

    if (isSuspicious(source, items.length)) {
      const message = `Only ${items.length} items, expected about ${source?.items ?? 'some'}`;

      console.warn(`${name}: ${message}`);
      await recordFailure(database, name, now, message, true);

      return;
    }

    await options.store(items, raw);
    await recordSuccess(
      database,
      name,
      { interval, items: items.length, now },
      source,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    console.error(`${name}: ${message}`);

    // If the database itself is down there is nowhere to record it.
    try {
      await recordFailure(database, name, now, message, false);
    } catch (error_) {
      console.error(`${name}: could not record the failure`, error_);
    }
  }
};
