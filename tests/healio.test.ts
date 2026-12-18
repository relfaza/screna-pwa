/** Runner Bun: `bun test tests/healio.test.ts` (memakai rangkaian yang sama dengan runner Node). */
import { afterAll, describe, test } from 'bun:test';
import { suites, teardown } from './suite';

for (const suite of suites) {
  describe(suite.name, () => {
    for (const t of suite.tests) {
      test(t.name, t.fn, 30_000);
    }
  });
}

afterAll(teardown);
