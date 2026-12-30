import type { KnowledgeBase, PathwayDefinition, RuleDefinition, SymptomInfo, TriageCode } from './types';
import { MOBILE_DEFAULT_CF_PAKAR, MOBILE_DEFAULT_PATHWAYS } from './mobileScreeningPreset';
import { buildHumanLookup, formatConclusionHuman, formatRuleSentence } from './clinicalLabels';

/**
 * Simulator skrining interaktif client-side untuk Playground Pakar.
 * Mencerminkan logika mesin Hybrid Android (tanda bahaya deterministik + peringkat keyakinan CF + triase tertinggi menang)
 * sehingga Pakar dapat langsung menguji efek perubahan pertanyaan, syarat alur, bobot keyakinan, dan aturan.
 */

export const CF_THRESHOLD = 0.2;

export interface SimulationInput {
  category: string;
  painLocation: string | null;
  redFlagYesCodes: string[];
  /** Peta kode gejala -> nilai keyakinan pilihan pasien (0.0 sampai 1.0). */
  symptomCf: Record<string, number>;
  durationDays: number;
  isVulnerable: boolean;
  hasAlarmSigns: boolean;
}

export interface SimulationStepPlan {
  active: SymptomInfo[];
  skipped: SymptomInfo[];
}

export interface SimulationSuspected {
  code: string;
  name: string;
  shortDescription: string;
  confidencePercent: number;
  cfScore: number;
}

export interface SimulationTraceItem {
  order: number;
  categoryLabel: string;
  conditionSentence: string;
  conclusionSentence: string;
  explanation: string;
  confidencePercent: number | null;
}

export interface SimulationResult {
  triageCode: TriageCode;
  triageName: string;
  triageTimeframe: string;
  triageRecommendation: string;
  hasRedFlag: boolean;
  redFlagLabels: string[];
  suspected: SimulationSuspected[];
  traces: SimulationTraceItem[];
  skippedSymptoms: SymptomInfo[];
  unidentified: boolean;
}

const TRIAGE_RANK: Record<TriageCode, number> = { T1: 1, T2: 2, T3: 3 };

/** Menentukan langkah pertanyaan yang tampil dan yang dilewati syarat adaptif pada simulasi. */
export function resolveSimulationSteps(
  kb: KnowledgeBase,
  category: string,
  painLocation: string | null,
  symptomCf: Record<string, number>
): SimulationStepPlan {
  const byCode = new Map(kb.symptoms.map((s) => [s.code, s]));
  const pathway: PathwayDefinition | undefined =
    (kb.pathways && kb.pathways.length > 0 ? kb.pathways : MOBILE_DEFAULT_PATHWAYS).find(
      (p) => p.code === category
    );

  if (!pathway || !pathway.steps || pathway.steps.length === 0) {
    return {
      active: kb.symptoms.filter((s) => !s.isRedFlag && s.complaintCategories.includes(category)),
      skipped: [],
    };
  }

  const active: SymptomInfo[] = [];
  const skipped: SymptomInfo[] = [];

  for (const st of pathway.steps) {
    const sym = byCode.get(st.symptomCode);
    if (!sym || sym.isRedFlag) continue;
    const gate = st.showIf;
    if (!gate) {
      active.push(sym);
      continue;
    }

    const reqLocs = (gate.painLocations ?? []).map((l) => l.toUpperCase()).filter(Boolean);
    const locMatches = reqLocs.length === 0 || (painLocation !== null && reqLocs.includes(painLocation.toUpperCase()));
    const gateCode = gate.symptomCode?.trim().toUpperCase() || '';
    const minCf = gate.minCf ?? CF_THRESHOLD;
    const hasAnswer = gateCode !== '' && gateCode in symptomCf;
    const ansCf = hasAnswer ? symptomCf[gateCode] : 0;

    let show = true;
    if (!gateCode) {
      show = locMatches;
    } else if (gate.whenNegative) {
      const notPositive = !hasAnswer || ansCf < minCf;
      show = locMatches && notPositive;
    } else if (reqLocs.length > 0 && locMatches) {
      show = true;
    } else if (!hasAnswer) {
      show = gateCode !== 'G16' && reqLocs.length === 0;
    } else {
      show = ansCf >= minCf;
    }

    if (show) active.push(sym);
    else skipped.push(sym);
  }

  return { active, skipped };
}

function evalPremiseCf(
  p: RuleDefinition['premises'][number],
  cfMap: Map<string, number>,
  activeDiseases: Set<string>,
  durationDays: number,
  isVulnerable: boolean,
  hasAlarmSigns: boolean,
  hasRedFlag: boolean
): { boolMatch: boolean; cfValue: number } {
  const code = p.factCode.trim().toUpperCase();
  const op = (p.operator || 'EQ').toUpperCase();
  const target = String(p.value).trim().toLowerCase();

  if (code === 'F01') {
    const t = Number(p.value);
    if (!Number.isFinite(t)) return { boolMatch: false, cfValue: 0 };
    const ok =
      op === 'GTE'
        ? durationDays >= t
        : op === 'GT'
          ? durationDays > t
          : op === 'LTE'
            ? durationDays <= t
            : op === 'LT'
              ? durationDays < t
              : op === 'NEQ'
                ? durationDays !== t
                : durationDays === t;
    return { boolMatch: ok, cfValue: ok ? 1 : 0 };
  }

  let actualBool = false;
  let actualCf = 0;

  if (code === 'F02') {
    actualBool = isVulnerable;
    actualCf = isVulnerable ? 1 : 0;
  } else if (code === 'F03') {
    actualBool = hasAlarmSigns;
    actualCf = hasAlarmSigns ? 1 : 0;
  } else if (code === 'NO_DIAGNOSIS') {
    actualBool = activeDiseases.size === 0;
    actualCf = actualBool ? 1 : 0;
  } else if (code === 'NO_RED_FLAG') {
    actualBool = !hasRedFlag;
    actualCf = actualBool ? 1 : 0;
  } else if (code.startsWith('P')) {
    actualBool = activeDiseases.has(code);
    actualCf = actualBool ? 1 : 0;
  } else if (code.startsWith('G')) {
    const rawCf = Math.max(0, Math.min(1, cfMap.get(code) ?? 0));
    actualBool = rawCf >= CF_THRESHOLD;
    actualCf = rawCf;
  }

  const expectedTrue = target === 'true';
  if (op === 'NEQ') {
    const ok = actualBool !== expectedTrue;
    return { boolMatch: ok, cfValue: expectedTrue ? (actualBool ? 0 : 1) : actualCf };
  }
  const ok = actualBool === expectedTrue;
  return { boolMatch: ok, cfValue: expectedTrue ? actualCf : (actualBool ? 0 : 1) };
}

function groupPremises(premises: RuleDefinition['premises']): RuleDefinition['premises'][] {
  const map = new Map<number, RuleDefinition['premises']>();
  for (const p of premises) {
    const g = p.clauseGroup || 1;
    map.set(g, [...(map.get(g) ?? []), p]);
  }
  return [...map.entries()].sort(([a], [b]) => a - b).map(([, list]) => list);
}

/** Menjalankan simulasi hybrid (red flag deterministik + CF dugaan + triase tertinggi). */
export function simulateScreening(kb: KnowledgeBase, input: SimulationInput): SimulationResult {
  const lookup = buildHumanLookup(kb.symptoms, kb.diseases, kb.triageLevels);
  const cfMap = new Map<string, number>();
  for (const [k, v] of Object.entries(input.symptomCf)) {
    cfMap.set(k.toUpperCase(), Math.max(0, Math.min(1, v)));
  }
  for (const rf of input.redFlagYesCodes) {
    cfMap.set(rf.toUpperCase(), 1.0);
  }

  const { skipped } = resolveSimulationSteps(kb, input.category, input.painLocation, input.symptomCf);
  const triageFacts = new Set<TriageCode>();
  const redFlagLabels: string[] = [];
  const traces: SimulationTraceItem[] = [];
  let traceOrder = 0;

  // 1. Tanda bahaya darurat (deterministik, tanpa CF)
  const rfRules = [...kb.rules].filter((r) => r.type === 'RED_FLAG').sort((a, b) => a.priority - b.priority);
  const rfMatchedCodes = new Set<string>();
  for (const r of rfRules) {
    const groups = groupPremises(r.premises);
    if (groups.length === 0) continue;
    const allOk = groups.every((grp) =>
      grp.some((p) => evalPremiseCf(p, cfMap, new Set(), input.durationDays, input.isVulnerable, input.hasAlarmSigns, false).boolMatch)
    );
    if (allOk) {
      triageFacts.add('T1');
      rfMatchedCodes.add(r.code);
      redFlagLabels.push(r.conclusionLabel);
      traceOrder += 1;
      traces.push({
        order: traceOrder,
        categoryLabel: 'Tanda Bahaya Darurat',
        conditionSentence: formatRuleSentence(r.premises, lookup),
        conclusionSentence: formatConclusionHuman(r, lookup),
        explanation: r.explanation,
        confidencePercent: null,
      });
    }
  }

  // Tangani tanda bahaya tambahan yang dipilih di simulasi bila belum memiliki aturan di draf
  for (const rfCode of input.redFlagYesCodes) {
    const sym = kb.symptoms.find((s) => s.code === rfCode);
    if (sym && !rfRules.some((r) => rfMatchedCodes.has(r.code) && r.premises.some((p) => p.factCode === rfCode))) {
      triageFacts.add('T1');
      if (!redFlagLabels.includes(sym.label)) redFlagLabels.push(sym.label);
      traceOrder += 1;
      traces.push({
        order: traceOrder,
        categoryLabel: 'Tanda Bahaya Darurat',
        conditionSentence: sym.label,
        conclusionSentence: 'Arahkan ke Gawat Darurat (Segera ke IGD)',
        explanation: sym.explanation,
        confidencePercent: null,
      });
    }
  }

  const hasRedFlag = triageFacts.has('T1');

  // 2. Dugaan kondisi dengan Certainty Factor (tetap dihitung walau red flag aktif agar tampil sebagai konteks)
  const diagRules = [...kb.rules].filter((r) => r.type === 'DIAGNOSIS').sort((a, b) => a.priority - b.priority);
  const diseaseCf = new Map<string, number>();
  const activeDiseases = new Set<string>();

  for (const r of diagRules) {
    const groups = groupPremises(r.premises);
    if (groups.length === 0) continue;
    const groupCfs = groups.map((grp) =>
      Math.max(
        ...grp.map(
          (p) =>
            evalPremiseCf(p, cfMap, activeDiseases, input.durationDays, input.isVulnerable, input.hasAlarmSigns, hasRedFlag)
              .cfValue
        )
      )
    );
    const premiseCf = Math.min(...groupCfs);
    if (premiseCf < CF_THRESHOLD) continue;
    const expertCf = r.cfPakar ?? MOBILE_DEFAULT_CF_PAKAR[r.code] ?? 0.75;
    const ruleCf = Math.max(0, Math.min(1, premiseCf * expertCf));
    if (ruleCf <= 0) continue;

    const prev = diseaseCf.get(r.conclusion) ?? 0;
    const combined = prev > 0 ? prev + ruleCf * (1 - prev) : ruleCf;
    diseaseCf.set(r.conclusion, Math.min(1, combined));
    activeDiseases.add(r.conclusion);

    traceOrder += 1;
    traces.push({
      order: traceOrder,
      categoryLabel: 'Dugaan Kondisi',
      conditionSentence: formatRuleSentence(r.premises, lookup),
      conclusionSentence: formatConclusionHuman(r, lookup),
      explanation: r.explanation,
      confidencePercent: Math.round(ruleCf * 100),
    });
  }

  // 3. Tingkat penanganan deterministik (T1 > T2 > T3)
  const triageRules = [...kb.rules].filter((r) => r.type === 'TRIAGE' || r.type === 'DEFAULT').sort((a, b) => a.priority - b.priority);
  for (const r of triageRules) {
    const groups = groupPremises(r.premises);
    if (groups.length === 0) continue;
    const allOk = groups.every((grp) =>
      grp.some((p) => evalPremiseCf(p, cfMap, activeDiseases, input.durationDays, input.isVulnerable, input.hasAlarmSigns, hasRedFlag).boolMatch)
    );
    if (allOk) {
      const target = (['T1', 'T2', 'T3'].includes(r.conclusion) ? r.conclusion : 'T3') as TriageCode;
      triageFacts.add(target);
      traceOrder += 1;
      traces.push({
        order: traceOrder,
        categoryLabel: r.type === 'DEFAULT' ? 'Penanganan Bawaan' : 'Penentuan Penanganan',
        conditionSentence: formatRuleSentence(r.premises, lookup),
        conclusionSentence: formatConclusionHuman(r, lookup),
        explanation: r.explanation,
        confidencePercent: null,
      });
    }
  }

  if (triageFacts.size === 0) triageFacts.add('T3');
  const sortedTriage = [...triageFacts].sort((a, b) => TRIAGE_RANK[a] - TRIAGE_RANK[b]);
  const finalTriageCode = sortedTriage[0];
  const triageInfo = kb.triageLevels.find((t) => t.code === finalTriageCode);

  const suspected: SimulationSuspected[] = [...diseaseCf.entries()]
    .map(([code, cf]) => {
      const d = kb.diseases.find((item) => item.code === code);
      return {
        code,
        name: d?.name ?? 'Kondisi pencernaan',
        shortDescription: d?.shortDescription ?? '',
        cfScore: cf,
        confidencePercent: Math.round(cf * 100),
      };
    })
    .sort((a, b) => {
      if (a.code === 'P05' && b.code !== 'P05') return -1;
      if (b.code === 'P05' && a.code !== 'P05') return 1;
      return b.cfScore - a.cfScore;
    });

  return {
    triageCode: finalTriageCode,
    triageName: triageInfo?.name ?? finalTriageCode,
    triageTimeframe: triageInfo?.timeframe ?? '',
    triageRecommendation: triageInfo?.recommendation ?? '',
    hasRedFlag,
    redFlagLabels,
    suspected,
    traces,
    skippedSymptoms: skipped,
    unidentified: suspected.length === 0 && !hasRedFlag,
  };
}
