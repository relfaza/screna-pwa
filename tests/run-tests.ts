/** Runner sederhana untuk Node.js (tanpa Bun): `npm run test:node`. */
import { suites, teardown } from './suite';

let passed = 0;
let failed = 0;
const started = Date.now();

for (const suite of suites) {
  console.log(`\n▶ ${suite.name}`);
  for (const t of suite.tests) {
    try {
      await t.fn();
      passed += 1;
      console.log(`  ✓ ${t.name}`);
    } catch (err) {
      failed += 1;
      console.log(`  ✗ ${t.name}`);
      console.log(`    ${err instanceof Error ? err.message : String(err)}`.split('\n').join('\n    '));
    }
  }
}

await teardown();
console.log(`\n${passed} lulus, ${failed} gagal (${((Date.now() - started) / 1000).toFixed(1)} dtk)`);
process.exit(failed > 0 ? 1 : 0);
