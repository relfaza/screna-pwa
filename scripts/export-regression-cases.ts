/**
 * Mengekspor test case & vinyet klinis beserta keluaran mesin TypeScript ke kb/regression_cases.json.
 * Dipakai unit test Android untuk membuktikan paritas mesin Kotlin dengan mesin TypeScript.
 * Jalankan: npm run export:cases
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ForwardChainingEngine } from '../shared/forwardChainingEngine';
import { CLINICAL_VIGNETTES, ENGINE_TEST_CASES } from '../shared/clinicalVignettes';
import type { KnowledgeBase, ScreeningInput } from '../shared/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const kbDir = path.resolve(__dirname, '../kb');
const kb: KnowledgeBase = JSON.parse(fs.readFileSync(path.join(kbDir, 'knowledge_base.json'), 'utf8'));
const engine = new ForwardChainingEngine(kb);

const expected = (input: ScreeningInput) => {
  const r = engine.infer(input);
  return {
    triageCode: r.triageCode,
    hasRedFlag: r.hasRedFlag,
    unidentified: r.unidentified,
    firedRules: r.firedRules.map((f) => f.code),
    matchedFacts: r.firedRules.map((f) => f.matchedFacts),
    suspectedDiseases: r.suspectedDiseases.map((d) => ({ code: d.code, matchPercentage: d.matchPercentage })),
  };
};

const cases = [
  ...ENGINE_TEST_CASES.map((tc) => ({ id: tc.id, desc: tc.title, input: tc.input, clinicalExpectedTriage: tc.expectedTriage })),
  ...CLINICAL_VIGNETTES.map((v) => ({ id: v.id, desc: v.desc, input: v.input, clinicalExpectedTriage: v.expectedTriage })),
].map((c) => ({ ...c, engineOutput: expected(c.input) }));

const out = { kbVersion: kb.version, generatedBy: 'healio-web/scripts/export-regression-cases.ts', cases };
fs.writeFileSync(path.join(kbDir, 'regression_cases.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`Diekspor ${cases.length} kasus → kb/regression_cases.json`);
