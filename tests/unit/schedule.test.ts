import { expect, it } from 'vitest';

import { isPollDue } from '../../workers/jobs/schedule.ts';

const at = (minute: number) => minute * 60 + 29;

it.each([
  ['its slot', 15, 30, 15, true],
  ['between slots', 15, 35, 30, false],
  ['a new source', 1_440, 35, null, true],
  ['a new source outside a retry minute', 1_440, 36, null, false],
  ['a skipped slot', 1_440, 2_885, 1_440, true],
])('%s', (_, every, minute, last, isDue) => {
  expect(isPollDue(every, at(minute), last === null ? null : at(last))).toBe(
    isDue,
  );
});
