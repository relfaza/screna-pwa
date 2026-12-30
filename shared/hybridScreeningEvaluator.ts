import type { ScreeningClinicalMetadata } from './api';
import {
  CF_THRESHOLD,
  cfToPercent,
  combineAnd,
  combineOr,
  combineSequential,
  DEFAULT_EXPERT_CF,
  ruleCf,
} from './certaintyFactor';
import { SUPPLEMENTAL_RED_FLAGS } from './forwardChainingEngine';
import type {
  DiseaseInfo,
  FiredRuleTrace,
  KnowledgeBase,
  RedFlagReason,
  RuleDefinition,
  RulePremise,
  RuleType,
  ScreeningResult,
  SuspectedDiseaseMatch,
  SymptomInfo,
  TriageCode,
  TriageInfo,
} from './types';

export interface HybridSymptomAnswer {
  cfUser: number;
  asBoolean: boolean;
  rawLabel?: string;
}

export interface HybridScreeningInput {
  answers: Record<string, HybridSymptomAnswer>;
  durationDays: number;
  isVulnerable: boolean;
  hasAlarmSigns: boolean;
  hasDrugRiskFactor?: boolean;
  subjectAge?: number | null;
  subjectGender?: 'L' | 'P' | null;
  triggers?: string[];
  painLocation?: string | null;
  lastMealTime?: string | null;
}

export interface HybridSuspectedMatch {
  code: string;
  name: string;
  shortDescription: string;
  cfScore: number;
  cfPercent: number;
  matchedSymptoms: Array<{ code: string; label: string }>;
  education: {
    doList: string[];
    avoidList: string[];
    seeDoctorList: string[];
  } | null;
}

export interface HybridRuleTrace {
  step: number;
  code: string;
  type: RuleType;
  priority: number;
  expression: string;
  conclusion: string;
  conclusionLabel: string;
  explanation: string;
  matchedFacts: string[];
  cfResult: number | null;
}

export interface HybridScreeningResult {
  baseResult: ScreeningResult;
  suspectedWithCf: HybridSuspectedMatch[];
  ruleTraces: HybridRuleTrace[];
  cfFinal: number | null;
  hasDrugRiskFactor: boolean;
  triggers: string[];
}

const TRIAGE_RANK: Record<string, number> = {
  T1: 1,
  T2: 2,
  T3: 3,
};

function ruleOrder(code: string): number {
  const m = /(\d+)/.exec(code);
  return m ? Number.parseInt(m[1], 10) : 9999;
}

function isVulnerableByAge(ageYears: number | null | undefined): boolean {
  return typeof ageYears === 'number' && Number.isFinite(ageYears) && (ageYears < 5 || ageYears >= 60);
}

function clampDuration(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(365, Math.round(raw)));
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function createSupplementalSymptom(code: string): SymptomInfo | null {
  const sup = SUPPLEMENTAL_RED_FLAGS[code];
  if (!sup) return null;
  return {
    code: sup.code,
    question: sup.question,
    label: sup.label,
    explanation: sup.explanation,
    isRedFlag: true,
    painRegion: sup.painRegion,
    complaintCategories: [...sup.complaintCategories],
  };
}

/**
 * Membangun input mesin hybrid dari payload API Android/Web.
 * Menghormati nilai cfUser dari rawAnswers bila tersedia, dan tetap aman
 * bila hanya menerima jawaban boolean.
 */
export function buildHybridInputFromPayload(payload: {
  answers: Record<string, boolean>;
  durationDays: number;
  isVulnerable: boolean;
  hasAlarmSigns: boolean;
  hasDrugRiskFactor?: boolean;
  clinicalMetadata?: ScreeningClinicalMetadata | null;
}): HybridScreeningInput {
  const rawAnswers = payload.clinicalMetadata?.rawAnswers ?? {};
  const mergedAnswers: Record<string, HybridSymptomAnswer> = {};

  for (const [rawCode, boolVal] of Object.entries(payload.answers ?? {})) {
    const code = rawCode.trim().toUpperCase();
    if (!code || typeof boolVal !== 'boolean') continue;
    const rawEntry = rawAnswers[code] ?? rawAnswers[rawCode];
    if (rawEntry && typeof rawEntry.cfUser === 'number' && Number.isFinite(rawEntry.cfUser)) {
      const cf = clamp01(rawEntry.cfUser);
      mergedAnswers[code] = {
        cfUser: cf,
        asBoolean: boolVal || cf >= CF_THRESHOLD,
        rawLabel: rawEntry.label,
      };
    } else {
      mergedAnswers[code] = {
        cfUser: boolVal ? 1 : 0,
        asBoolean: boolVal,
      };
    }
  }

  for (const [rawCode, rawEntry] of Object.entries(rawAnswers)) {
    const code = rawCode.trim().toUpperCase();
    if (!code || mergedAnswers[code]) continue;
    if (!rawEntry || typeof rawEntry.cfUser !== 'number' || !Number.isFinite(rawEntry.cfUser)) continue;
    const cf = clamp01(rawEntry.cfUser);
    mergedAnswers[code] = {
      cfUser: cf,
      asBoolean: cf >= CF_THRESHOLD,
      rawLabel: rawEntry.label,
    };
  }

  const triggers = Array.isArray(payload.clinicalMetadata?.triggers)
    ? Array.from(
        new Set(
          payload.clinicalMetadata.triggers
            .map((t) => String(t).trim().toUpperCase())
            .filter(Boolean)
        )
      )
    : [];

  const metaDrugRisk =
    typeof payload.hasDrugRiskFactor === 'boolean'
      ? payload.hasDrugRiskFactor
      : typeof payload.clinicalMetadata?.hasDrugRiskFactor === 'boolean'
        ? payload.clinicalMetadata.hasDrugRiskFactor
        : false;

  return {
    answers: mergedAnswers,
    durationDays: payload.durationDays,
    isVulnerable: payload.isVulnerable,
    hasAlarmSigns: payload.hasAlarmSigns,
    hasDrugRiskFactor: metaDrugRisk,
    subjectAge: payload.clinicalMetadata?.subjectAge ?? null,
    subjectGender: payload.clinicalMetadata?.subjectGender ?? null,
    triggers,
  };
}

/**
 * Menentukan apakah payload memiliki sinyal hybrid (rawAnswers, triggers, usia, atau faktor obat)
 * yang memerlukan evaluasi ulang memakai HybridScreeningEvaluator.
 */
export function hasHybridPayloadSignals(
  clinicalMetadata?: ScreeningClinicalMetadata | null,
  explicitDrugRisk?: boolean
): boolean {
  if (explicitDrugRisk === true) return true;
  if (!clinicalMetadata) return false;
  if (clinicalMetadata.hasDrugRiskFactor === true) return true;
  if (clinicalMetadata.rawAnswers && Object.keys(clinicalMetadata.rawAnswers).length > 0) return true;
  if (Array.isArray(clinicalMetadata.triggers) && clinicalMetadata.triggers.length > 0) return true;
  if (typeof clinicalMetadata.subjectAge === 'number' && Number.isFinite(clinicalMetadata.subjectAge)) {
    return true;
  }
  return false;
}

/**
 * Mesin evaluasi Forward Chaining Hybrid + Certainty Factor di server TypeScript.
 * Paritas 1:1 dengan HybridScreeningEvaluator.kt di aplikasi Android Screna:
 * 1) Red flag deterministik, prioritas 1, tanpa CF, selalu T1.
 * 2) Tidak berhenti dini (no early-stop sesuai K6): dugaan CF tetap dihitung.
 * 3) Dugaan penyakit memakai Certainty Factor (AND=min, OR=max, ambang 0.2, CF_combine berurutan).
 * 4) Triase deterministik (termasuk faktor obat F04, pemicu diare E02/E05, reaksi makanan baru E10/!E11).
 * 5) Resolusi konflik: urgensi tertinggi selalu menang (T1 > T2 > T3).
 */
export class HybridScreeningEvaluator {
  private readonly kb: KnowledgeBase;
  private readonly diseases: Map<string, DiseaseInfo>;
  private readonly symptoms: Map<string, SymptomInfo>;
  private readonly triageLevels: Map<string, TriageInfo>;
  private readonly redFlagRules: RuleDefinition[];
  private readonly diagnosisRules: RuleDefinition[];
  private readonly triageRules: RuleDefinition[];
  private readonly kbRuleCodes: Set<string>;

  constructor(kb: KnowledgeBase) {
    if (!kb || !Array.isArray(kb.rules)) {
      throw new Error('Basis pengetahuan tidak valid: rules wajib berupa array.');
    }
    this.kb = kb;
    this.diseases = new Map((kb.diseases ?? []).map((d) => [d.code, d]));
    this.symptoms = new Map((kb.symptoms ?? []).map((s) => [s.code, s]));
    for (const supCode of ['G21', 'G22', 'G23']) {
      if (!this.symptoms.has(supCode)) {
        const sup = createSupplementalSymptom(supCode);
        if (sup) this.symptoms.set(supCode, sup);
      }
    }
    this.triageLevels = new Map((kb.triageLevels ?? []).map((t) => [t.code, t]));

    const sortRules = (a: RuleDefinition, b: RuleDefinition) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return ruleOrder(a.code) - ruleOrder(b.code);
    };

    this.redFlagRules = kb.rules.filter((r) => r.type === 'RED_FLAG').sort(sortRules);
    this.diagnosisRules = kb.rules.filter((r) => r.type === 'DIAGNOSIS').sort(sortRules);
    this.triageRules = kb.rules.filter((r) => r.type === 'TRIAGE').sort(sortRules);
    this.kbRuleCodes = new Set(kb.rules.map((r) => r.code));
  }

  public evaluate(input: HybridScreeningInput): HybridScreeningResult {
    const duration = clampDuration(input.durationDays);
    const effectiveVulnerable = Boolean(input.isVulnerable) || isVulnerableByAge(input.subjectAge);
    const f02 = effectiveVulnerable;
    const f03 = Boolean(input.hasAlarmSigns);
    const f04 = Boolean(input.hasDrugRiskFactor);

    const answers: Record<string, HybridSymptomAnswer> = {};
    for (const [k, v] of Object.entries(input.answers ?? {})) {
      const code = k.trim().toUpperCase();
      if (!code || !v) continue;
      const cf = clamp01(v.cfUser);
      answers[code] = {
        cfUser: cf,
        asBoolean: Boolean(v.asBoolean),
        rawLabel: v.rawLabel,
      };
    }

    const triggerSet = new Set(
      (input.triggers ?? []).map((t) => t.trim().toUpperCase()).filter(Boolean)
    );

    const triageFacts = new Set<string>();
    const redFlagReasons: RedFlagReason[] = [];
    const traces: HybridRuleTrace[] = [];
    let step = 0;

    const recordTrace = (
      code: string,
      type: RuleType,
      priority: number,
      expression: string,
      conclusion: string,
      conclusionLabel: string,
      explanation: string,
      matchedFacts: string[],
      cfResult: number | null = null
    ) => {
      step += 1;
      traces.push({
        step,
        code,
        type,
        priority,
        expression,
        conclusion,
        conclusionLabel,
        explanation,
        matchedFacts,
        cfResult,
      });
    };

    // 1. TANDA BAHAYA (RED FLAG) - Prioritas 1, deterministik, tanpa CF, tidak berhenti dini (K6)
    for (const rule of this.redFlagRules) {
      const matched = this.evaluateDeterministicRule(
        rule,
        answers,
        new Set<string>(),
        duration,
        f02,
        f03,
        f04,
        triggerSet,
        redFlagReasons.length > 0
      );
      if (!matched) continue;
      const triageTarget = rule.conclusion?.trim() || 'T1';
      const label = rule.conclusionLabel || `Tanda bahaya (${rule.code})`;
      const expl = rule.explanation || '';
      triageFacts.add(triageTarget);
      redFlagReasons.push({
        ruleCode: rule.code,
        label,
        explanation: expl,
        triggeredSymptoms: matched,
      });
      recordTrace(rule.code, 'RED_FLAG', rule.priority, rule.expression || '', triageTarget, label, expl, matched);
    }

    if (!this.kbRuleCodes.has('R02b') && answers.G21?.asBoolean) {
      const expl =
        'Nyeri dada berat yang menjalar atau disertai sesak/keringat dingin berisiko kegawatdaruratan jantung (kardiak).';
      triageFacts.add('T1');
      redFlagReasons.push({
        ruleCode: 'R02b',
        label: 'Red flag kardiak',
        explanation: expl,
        triggeredSymptoms: ['G21'],
      });
      recordTrace('R02b', 'RED_FLAG', 1, 'G21', 'T1', 'Gawat Darurat (Curiga Kardiak)', expl, ['G21']);
    }

    if (!this.kbRuleCodes.has('R02c') && answers.G22?.asBoolean) {
      const expl =
        'Nyeri perut bawah hebat disertai curiga kehamilan atau perdarahan jalan lahir berisiko kegawatdaruratan obstetri.';
      triageFacts.add('T1');
      redFlagReasons.push({
        ruleCode: 'R02c',
        label: 'Red flag obstetri',
        explanation: expl,
        triggeredSymptoms: ['G22'],
      });
      recordTrace('R02c', 'RED_FLAG', 1, 'G22', 'T1', 'Gawat Darurat (Curiga Obstetri)', expl, ['G22']);
    }

    if (!this.kbRuleCodes.has('R02d') && answers.G23?.asBoolean) {
      const expl =
        'Gejala pencernaan setelah makan/minum/obat disertai bengkak bibir/lidah, biduran luas, sesak napas, atau pusing berat berisiko reaksi alergi berat (anafilaksis).';
      triageFacts.add('T1');
      redFlagReasons.push({
        ruleCode: 'R02d',
        label: 'Red flag reaksi alergi berat',
        explanation: expl,
        triggeredSymptoms: ['G23'],
      });
      recordTrace('R02d', 'RED_FLAG', 1, 'G23', 'T1', 'Gawat Darurat (Reaksi Alergi Berat)', expl, ['G23']);
    }

    const hasRedFlag = redFlagReasons.length > 0;

    // 2. DUGAAN PENYAKIT (Certainty Factor, tetap berjalan walau ada tanda bahaya sesuai K6)
    const combinedCfByDisease = new Map<string, number>();

    for (const rule of this.diagnosisRules) {
      const evalRes = this.evaluateDiagnosisRuleCf(rule, answers, triggerSet);
      if (!evalRes) continue;
      const existing = combinedCfByDisease.get(rule.conclusion);
      combinedCfByDisease.set(
        rule.conclusion,
        existing === undefined ? evalRes.ruleCf : combineSequential(existing, evalRes.ruleCf)
      );
      recordTrace(
        rule.code,
        'DIAGNOSIS',
        rule.priority,
        rule.expression || '',
        rule.conclusion,
        rule.conclusionLabel || this.diseases.get(rule.conclusion)?.name || rule.conclusion,
        rule.explanation || '',
        evalRes.matchedFacts,
        evalRes.ruleCf
      );
    }

    // Suplemen R08b (K10, TC26): G09 && (E01 || E03) -> P03, CF pakar = 0.60
    if (!this.kbRuleCodes.has('R08b') && (triggerSet.has('E01') || triggerSet.has('E03'))) {
      const g09Cf = answers.G09?.cfUser ?? 0;
      const premiseCf = combineAnd([g09Cf, 1]);
      const rCf = ruleCf(premiseCf, DEFAULT_EXPERT_CF.R08b ?? 0.6);
      if (rCf > 0) {
        const existing = combinedCfByDisease.get('P03');
        combinedCfByDisease.set('P03', existing === undefined ? rCf : combineSequential(existing, rCf));
        const matched = ['G09'];
        if (triggerSet.has('E01')) matched.push('E01');
        if (triggerSet.has('E03')) matched.push('E03');
        recordTrace(
          'R08b',
          'DIAGNOSIS',
          3,
          'G09 ∧ (E01 ∨ E03)',
          'P03',
          'Dugaan Diare Akut (pemicu makanan/air)',
          'BAB cair >= 3 kali disertai riwayat makanan berisiko atau air tidak bersih memperkuat dugaan diare akut.',
          matched,
          rCf
        );
      }
    }

    // Suplemen aturan K13 ringkas saat versi basis pengetahuan masih < 2
    if ((this.kb.version ?? 1) < 2) {
      const cfOf = (code: string) => answers[code]?.cfUser ?? 0;
      const hasKey = (code: string) => Object.prototype.hasOwnProperty.call(answers, code);

      const g01Cf = cfOf('G01');
      const g02Cf = cfOf('G02');
      const g05Cf = cfOf('G05');
      const g06Cf = cfOf('G06');
      const g09Cf = cfOf('G09');
      const g10Cf = cfOf('G10');
      const g11Cf = cfOf('G11');
      const g12Cf = cfOf('G12');
      const g13Cf = cfOf('G13');
      const g14Cf = cfOf('G14');
      const g16Cf = cfOf('G16');

      if (!combinedCfByDisease.has('P01') && g01Cf >= 1 && g02Cf < CF_THRESHOLD && !hasKey('G03') && !hasKey('G04')) {
        const cf = ruleCf(g01Cf, 0.65);
        combinedCfByDisease.set('P01', cf);
        recordTrace(
          'R04',
          'DIAGNOSIS',
          3,
          'G01 (>= 2 hari/minggu)',
          'P01',
          'Dugaan GERD',
          'Sensasi panas/terbakar di dada berulang (>= 2 hari/minggu) memenuhi ambang Montreal untuk pola GERD.',
          ['G01'],
          cf
        );
      }

      if (
        !combinedCfByDisease.has('P02') &&
        g05Cf >= CF_THRESHOLD &&
        g06Cf >= CF_THRESHOLD &&
        !hasKey('G07') &&
        !hasKey('G08')
      ) {
        const cf = ruleCf(combineAnd([g05Cf, g06Cf]), 0.8);
        if (cf > 0) {
          combinedCfByDisease.set('P02', cf);
          recordTrace(
            'R05',
            'DIAGNOSIS',
            3,
            'G05 ∧ G06',
            'P02',
            'Dugaan Gastritis / Dispepsia',
            'Nyeri/perih ulu hati disertai mual, kembung/begah, atau cepat kenyang mengarah pada pola gastritis/dispepsia.',
            ['G05', 'G06'],
            cf
          );
        }
      } else if (!combinedCfByDisease.has('P02') && g05Cf >= 1 && !hasKey('G07') && !hasKey('G08')) {
        const cf = ruleCf(g05Cf, 0.6);
        combinedCfByDisease.set('P02', cf);
        recordTrace(
          'R06',
          'DIAGNOSIS',
          3,
          'G05 (mengganggu aktivitas)',
          'P02',
          'Dugaan Gastritis / Dispepsia',
          'Nyeri/perih ulu hati yang mengganggu aktivitas mengarah pada keluhan gastritis/dispepsia.',
          ['G05'],
          cf
        );
      }

      if (
        !combinedCfByDisease.has('P03') &&
        g09Cf >= 1 &&
        g10Cf < CF_THRESHOLD &&
        g11Cf < CF_THRESHOLD &&
        g06Cf < CF_THRESHOLD
      ) {
        const cf = ruleCf(g09Cf, 0.7);
        combinedCfByDisease.set('P03', cf);
        recordTrace(
          'R08',
          'DIAGNOSIS',
          3,
          'G09 (>= 3x/24 jam)',
          'P03',
          'Dugaan Diare Akut',
          'BAB cair 3 kali atau lebih dalam 24 jam memenuhi kriteria WHO untuk diare akut.',
          ['G09'],
          cf
        );
      }

      if (
        !combinedCfByDisease.has('P04') &&
        !hasKey('G07') &&
        (g13Cf >= CF_THRESHOLD || g12Cf >= CF_THRESHOLD) &&
        g14Cf >= CF_THRESHOLD
      ) {
        const keyCf = combineOr([g13Cf, g12Cf]);
        const cf = ruleCf(combineAnd([keyCf, g14Cf]), 0.75);
        if (cf > 0) {
          combinedCfByDisease.set('P04', cf);
          const matched: string[] = [];
          if (g13Cf >= CF_THRESHOLD) matched.push('G13');
          if (g12Cf >= CF_THRESHOLD) matched.push('G12');
          matched.push('G14');
          recordTrace(
            'R10',
            'DIAGNOSIS',
            3,
            '(G13 ∨ G12) ∧ G14',
            'P04',
            'Dugaan Konstipasi',
            'Tinja keras atau frekuensi BAB jarang disertai mengejan kuat/tidak tuntas/begah sesuai pola konstipasi.',
            matched,
            cf
          );
        }
      }

      if (
        !combinedCfByDisease.has('P05') &&
        !hasKey('G08') &&
        g16Cf >= CF_THRESHOLD &&
        (g11Cf >= CF_THRESHOLD || g06Cf >= CF_THRESHOLD)
      ) {
        const suppCf = combineOr([g11Cf, g06Cf]);
        const cf = ruleCf(combineAnd([g16Cf, suppCf]), 0.8);
        if (cf > 0) {
          combinedCfByDisease.set('P05', cf);
          const matched = ['G16'];
          if (g11Cf >= CF_THRESHOLD) matched.push('G11');
          if (g06Cf >= CF_THRESHOLD) matched.push('G06');
          recordTrace(
            'R12',
            'DIAGNOSIS',
            2,
            'G16 ∧ (G11 ∨ G06)',
            'P05',
            'Dugaan Apendisitis Akut',
            'Nyeri perut kanan bawah yang memburuk saat bergerak/ditekan disertai demam atau mual/hilang nafsu makan mengarah pada kecurigaan apendisitis akut.',
            matched,
            cf
          );
        }
      }
    }

    // Filter ambang tampilan dugaan: CF_combine >= 0.2
    const activeDiseases = new Map<string, number>();
    for (const [code, cf] of combinedCfByDisease.entries()) {
      if (cf >= CF_THRESHOLD) activeDiseases.set(code, cf);
    }

    // 3. TRIASE DETERMINISTIK
    const activeDiseaseCodes = new Set(activeDiseases.keys());
    const hasDiarrheaTriggerEscalation = triggerSet.has('E02') || triggerSet.has('E05');
    const kbHasF04InTriage = this.triageRules.some((r) =>
      (r.premises ?? []).some((p) => p.factCode === 'F04')
    );
    const kbHasDiarrheaTriggersInTriage = this.triageRules.some((r) =>
      (r.premises ?? []).some((p) => p.factCode === 'E02' || p.factCode === 'E05')
    );

    for (const rule of this.triageRules) {
      if (!kbHasF04InTriage && rule.code === 'R15' && f04) continue;
      if (!kbHasDiarrheaTriggersInTriage && rule.code === 'R17' && hasDiarrheaTriggerEscalation) continue;
      const matched = this.evaluateDeterministicRule(
        rule,
        answers,
        activeDiseaseCodes,
        duration,
        f02,
        f03,
        f04,
        triggerSet,
        hasRedFlag
      );
      if (!matched) continue;
      const triageTarget = rule.conclusion?.trim() || 'T3';
      triageFacts.add(triageTarget);
      recordTrace(
        rule.code,
        'TRIAGE',
        rule.priority,
        rule.expression || '',
        triageTarget,
        rule.conclusionLabel || this.triageLevels.get(triageTarget)?.name || triageTarget,
        rule.explanation || '',
        matched
      );
    }

    if (
      !kbHasF04InTriage &&
      f04 &&
      (activeDiseaseCodes.has('P01') || activeDiseaseCodes.has('P02')) &&
      !triageFacts.has('T2')
    ) {
      const matchedP: string[] = [];
      if (activeDiseaseCodes.has('P01')) matchedP.push('P01');
      if (activeDiseaseCodes.has('P02')) matchedP.push('P02');
      matchedP.push('F04');
      triageFacts.add('T2');
      recordTrace(
        'R14',
        'TRIAGE',
        4,
        '(P01 ∨ P02) ∧ (F01 >= 14 ∨ F02 ∨ F03 ∨ F04)',
        'T2',
        'Perlu Konsultasi Dokter',
        'Keluhan asam lambung/maag disertai faktor risiko obat pereda nyeri tertentu memerlukan evaluasi dokter.',
        matchedP
      );
    }

    if (!kbHasDiarrheaTriggersInTriage && hasDiarrheaTriggerEscalation && activeDiseaseCodes.has('P03')) {
      const matchedTriggers = ['P03'];
      if (triggerSet.has('E02')) matchedTriggers.push('E02');
      if (triggerSet.has('E05')) matchedTriggers.push('E05');
      const alreadyTracedR16 = traces.some((t) => t.code === 'R16');
      triageFacts.add('T2');
      if (!alreadyTracedR16) {
        recordTrace(
          'R16',
          'TRIAGE',
          4,
          'P03 ∧ (F01 >= 3 ∨ G11 ∨ F02 ∨ F03 ∨ E02 ∨ E05)',
          'T2',
          'Perlu Konsultasi Dokter (Diare berisiko / pemicu)',
          'Diare yang dialami bersama orang lain dengan makanan yang sama atau muncul setelah konsumsi antibiotik perlu dievaluasi dokter.',
          matchedTriggers
        );
      }
    }

    if (!this.kbRuleCodes.has('R21') && triggerSet.has('E10') && !triggerSet.has('E11')) {
      triageFacts.add('T2');
      recordTrace(
        'R21',
        'TRIAGE',
        4,
        'E10 ∧ ¬E11',
        'T2',
        'Perlu Konsultasi Dokter (Dugaan reaksi makanan baru)',
        'Keluhan muncul setelah mengonsumsi makanan tertentu tanpa riwayat alergi/intoleransi sebelumnya, sehingga perlu dipastikan ke dokter.',
        ['E10', '¬E11']
      );
    }

    const unidentified = activeDiseases.size === 0 && !hasRedFlag;
    if (unidentified) {
      const defaultTriage: TriageCode = f02 || f03 || f04 ? 'T2' : 'T3';
      triageFacts.add(defaultTriage);
      const reasons = ['NO_DIAGNOSIS', 'NO_RED_FLAG'];
      if (f02) reasons.push('F02');
      if (f03) reasons.push('F03');
      if (f04) reasons.push('F04');
      recordTrace(
        'R20',
        'DEFAULT',
        6,
        'NO_DIAGNOSIS ∧ NO_RED_FLAG',
        defaultTriage,
        defaultTriage === 'T2'
          ? 'Tidak Teridentifikasi · Konsultasi Dokter'
          : 'Tidak Teridentifikasi · Pemantauan Mandiri',
        defaultTriage === 'T2'
          ? 'Gejala belum mengarah ke 5 kondisi spesifik, tetapi ada faktor kelompok rentan, tanda waspada, atau risiko obat sehingga disarankan ke dokter.'
          : 'Gejala belum mengarah spesifik ke 5 gangguan pencernaan dalam cakupan Screna. Pantau kondisi dan ke dokter bila memburuk.',
        reasons
      );
    }

    // 4. RESOLUSI KONFLIK (T1 > T2 > T3)
    const sortedTriage = Array.from(triageFacts).sort(
      (a, b) => (TRIAGE_RANK[a] ?? 9) - (TRIAGE_RANK[b] ?? 9)
    ) as TriageCode[];
    const finalTriageCode: TriageCode = sortedTriage[0] ?? 'T3';
    const triageInfo: TriageInfo =
      this.triageLevels.get(finalTriageCode) ?? {
        code: finalTriageCode,
        name: finalTriageCode,
        colorHex: '#2E7D32',
        bgHex: '#E8F5E9',
        timeframe: 'Pemantauan mandiri',
        recommendation: 'Pantau gejala dan periksakan ke dokter bila memburuk.',
        reminderHours: 24,
        dontList: [],
      };

    const suspectedWithCf: HybridSuspectedMatch[] = Array.from(activeDiseases.entries())
      .map(([code, cf]) => {
        const d = this.diseases.get(code);
        const related = d?.relatedSymptoms ?? [];
        const matched = related.filter((sCode) => answers[sCode]?.asBoolean);
        return {
          code,
          name: d?.name ?? code,
          shortDescription: d?.shortDescription ?? '',
          cfScore: cf,
          cfPercent: cfToPercent(cf),
          matchedSymptoms: matched.map((sCode) => ({
            code: sCode,
            label: this.symptoms.get(sCode)?.label ?? sCode,
          })),
          education: d
            ? {
                doList: d.educationDo ?? [],
                avoidList: d.educationAvoid ?? [],
                seeDoctorList: d.educationSeeDoctor ?? [],
              }
            : null,
        };
      })
      .sort((a, b) => {
        const aP05 = a.code === 'P05' ? 0 : 1;
        const bP05 = b.code === 'P05' ? 0 : 1;
        if (aP05 !== bP05) return aP05 - bP05;
        return b.cfScore - a.cfScore;
      });

    const triggeredRedFlags = ['G17', 'G18', 'G19', 'G20', 'G21', 'G22', 'G23']
      .filter((code) => answers[code]?.asBoolean)
      .map((code) => ({
        code,
        label: this.symptoms.get(code)?.label ?? code,
      }));

    const compatSuspected: SuspectedDiseaseMatch[] = suspectedWithCf.map((s) => ({
      code: s.code,
      name: s.name,
      shortDescription: s.shortDescription,
      matchedCount: s.matchedSymptoms.length,
      totalSymptoms: this.diseases.get(s.code)?.relatedSymptoms?.length ?? s.matchedSymptoms.length,
      matchPercentage: s.cfPercent,
      matchedSymptoms: s.matchedSymptoms,
      education: s.education,
    }));

    const compatTraces: FiredRuleTrace[] = traces.map((t) => ({
      step: t.step,
      code: t.code,
      type: t.type,
      priority: t.priority,
      expression: t.expression,
      conclusion: t.conclusion,
      conclusionLabel: t.conclusionLabel,
      explanation: t.explanation,
      matchedFacts: t.matchedFacts,
    }));

    const baseResult: ScreeningResult = {
      kbVersion: this.kb.version ?? 1,
      triageCode: finalTriageCode,
      triage: triageInfo,
      allTriageFacts: sortedTriage,
      hasRedFlag,
      redFlagReasons,
      triggeredRedFlagSymptoms: triggeredRedFlags,
      unidentified,
      primarySuspected: compatSuspected[0] ?? null,
      suspectedDiseases: compatSuspected,
      firedRules: compatTraces,
      contextSummary: {
        durationDays: duration,
        isVulnerable: effectiveVulnerable,
        hasAlarmSigns: f03,
      },
      notADiagnosisLabel: 'Ini bukan diagnosis medis',
    };

    return {
      baseResult,
      suspectedWithCf,
      ruleTraces: traces,
      cfFinal: suspectedWithCf[0]?.cfScore ?? null,
      hasDrugRiskFactor: f04,
      triggers: Array.from(triggerSet),
    };
  }

  private evaluateDeterministicRule(
    rule: RuleDefinition,
    answers: Record<string, HybridSymptomAnswer>,
    activeDiseases: Set<string>,
    duration: number,
    f02: boolean,
    f03: boolean,
    f04: boolean,
    triggers: Set<string>,
    hasRedFlag: boolean
  ): string[] | null {
    const premises = rule.premises ?? [];
    if (premises.length === 0) return null;

    const factValue = (code: string): boolean | number | null => {
      if (code === 'F01') return duration;
      if (code === 'F02') return f02;
      if (code === 'F03') return f03;
      if (code === 'F04') return f04;
      if (code === 'NO_DIAGNOSIS') return activeDiseases.size === 0;
      if (code === 'NO_RED_FLAG') return !hasRedFlag;
      if (code.startsWith('P')) return activeDiseases.has(code);
      if (code.startsWith('G')) return Boolean(answers[code]?.asBoolean);
      if (code.startsWith('E')) return triggers.has(code);
      return null;
    };

    const evalPremise = (p: RulePremise): boolean => {
      const actual = factValue(p.factCode);
      const op = (p.operator || 'EQ').toUpperCase();
      const target = String(p.value ?? '');
      if (op === 'EQ') {
        if (typeof actual === 'boolean') return actual === (target.toLowerCase() === 'true');
        return String(actual) === target;
      }
      if (op === 'NEQ') {
        if (typeof actual === 'boolean') return actual !== (target.toLowerCase() === 'true');
        return String(actual) !== target;
      }
      const numActual =
        typeof actual === 'number' ? actual : typeof actual === 'boolean' ? (actual ? 1 : 0) : null;
      if (numActual === null) return false;
      const numTarget = Number(target);
      if (!Number.isFinite(numTarget)) return false;
      if (op === 'GTE') return numActual >= numTarget;
      if (op === 'GT') return numActual > numTarget;
      if (op === 'LTE') return numActual <= numTarget;
      if (op === 'LT') return numActual < numTarget;
      return false;
    };

    const grouped = new Map<number, RulePremise[]>();
    for (const p of premises) {
      const gKey = p.clauseGroup === 0 ? 1 : p.clauseGroup;
      const arr = grouped.get(gKey) ?? [];
      arr.push(p);
      grouped.set(gKey, arr);
    }

    for (const group of grouped.values()) {
      if (!group.some(evalPremise)) return null;
    }

    const matched: string[] = [];
    const seen = new Set<string>();
    for (const p of premises) {
      if (!evalPremise(p)) continue;
      const op = (p.operator || 'EQ').toUpperCase();
      const v = String(p.value ?? '').toLowerCase();
      const negated = (op === 'EQ' && v === 'false') || (op === 'NEQ' && v === 'true');
      const token = negated ? `¬${p.factCode}` : p.factCode;
      if (!seen.has(token)) {
        seen.add(token);
        matched.push(token);
      }
    }
    return matched;
  }

  private evaluateDiagnosisRuleCf(
    rule: RuleDefinition,
    answers: Record<string, HybridSymptomAnswer>,
    triggers: Set<string>
  ): { ruleCf: number; matchedFacts: string[] } | null {
    const premises = rule.premises ?? [];
    if (premises.length === 0) return null;

    const grouped = new Map<number, RulePremise[]>();
    for (const p of premises) {
      const gKey = p.clauseGroup === 0 ? 1 : p.clauseGroup;
      const arr = grouped.get(gKey) ?? [];
      arr.push(p);
      grouped.set(gKey, arr);
    }

    const clauseCfs: number[] = [];
    const matched: string[] = [];
    const seen = new Set<string>();

    for (const group of grouped.values()) {
      const values: number[] = [];
      for (const p of group) {
        const cf = this.premiseCf(p, answers, triggers);
        values.push(cf);
        if (cf >= CF_THRESHOLD && !seen.has(p.factCode)) {
          seen.add(p.factCode);
          matched.push(p.factCode);
        }
      }
      clauseCfs.push(combineOr(values));
    }

    const premiseCf = combineAnd(clauseCfs);
    const expertCf = rule.cfPakar ?? DEFAULT_EXPERT_CF[rule.code] ?? 0.75;
    const computedCf = ruleCf(premiseCf, expertCf);
    if (computedCf <= 0) return null;
    return { ruleCf: computedCf, matchedFacts: matched };
  }

  private premiseCf(
    p: RulePremise,
    answers: Record<string, HybridSymptomAnswer>,
    triggers: Set<string>
  ): number {
    const rawCf = p.factCode.startsWith('E')
      ? triggers.has(p.factCode)
        ? 1
        : 0
      : answers[p.factCode]?.cfUser ?? 0;
    const op = (p.operator || 'EQ').toUpperCase();
    const val = String(p.value ?? '').toLowerCase();
    const negated = (op === 'EQ' && val === 'false') || (op === 'NEQ' && val === 'true');
    return negated ? 1 - rawCf : rawCf;
  }
}
