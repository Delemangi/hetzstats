import { drizzle } from 'drizzle-orm/d1';

import * as schema from './schema.ts';

export const createDatabase = (d1: D1Database) => drizzle(d1, { schema });

export type Database = ReturnType<typeof createDatabase>;

type Statement = Parameters<Database['batch']>[0][number];

// Runs statements as one transaction. Does nothing for an empty list.
export const runBatch = async (database: Database, statements: Statement[]) => {
  const [first, ...rest] = statements;

  if (first !== undefined) {
    await database.batch([first, ...rest]);
  }
};

const MAX_BOUND_PARAMETERS = 100;

// D1 allows 100 bound parameters per statement, so wide inserts are split.
export const chunkRows = <T extends object>(rows: T[]): T[][] => {
  const [first] = rows;

  if (first === undefined) {
    return [];
  }

  const size = Math.max(
    1,
    Math.floor(MAX_BOUND_PARAMETERS / Object.keys(first).length),
  );

  return Array.from({ length: Math.ceil(rows.length / size) }, (_, index) =>
    rows.slice(index * size, (index + 1) * size),
  );
};
