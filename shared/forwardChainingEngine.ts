import type {
  DiseaseInfo,
  FiredRuleTrace,
  KnowledgeBase,
  RedFlagReason,
  RuleDefinition,
  RulePremise,
  RuleType,
  ScreeningInput,
  ScreeningResult,
  SuspectedDiseaseMatch,
  SymptomInfo,
  TriageCode,
  TriageInfo,
} from './types';

const TRIAGE_RANK: Record<TriageCode, number> = {
  T1: 1,
  T2: 2,
  T3: 3,
};

export class WorkingMemory {
  public readonly answers: Record<string, boolean>;
  public readonly durationDays: number;
  public readonly isVulnerable: boolean;
  public readonly hasAlarmSigns: boolean;

  public readonly suspectedDiseases = new Set<string>();
  public readonly triageFacts = new Set<TriageCode>();
  public hasRedFlag = false;
  public unidentified = false;
  public readonly redFlagReasons: RedFlagReason[] = [];
  public readonly firedRules: FiredRuleTrace[] = [];

  constructor(input: Partial<ScreeningInput> = {}) {
    this.answers = { ...(input.answers ?? {}) };
    const rawDur = Number(input.durationDays ?? 0);
    this.durationDays = Number.isFinite(rawDur)
      ? Math.max(0, Math.min(365, Math.round(rawDur)))
      : 0;
    this.isVulnerable = Boolean(input.isVulnerable);
    this.hasAlarmSigns = Boolean(input.hasAlarmSigns);
  }

  public getFactValue(factCode: string): boolean | number | undefined {
    if (factCode === 'F01') return this.durationDays;
    if (factCode === 'F02') return this.isVulnerable;
    if (factCode === 'F03') return this.hasAlarmSigns;
    if (factCode === 'NO_DIAGNOSIS') return this.suspectedDiseases.size === 0;
    if (factCode === 'NO_RED_FLAG') return !this.hasRedFlag;
    if (factCode.startsWith('P')) return this.suspectedDiseases.has(factCode);
    if (factCode.startsWith('T')) return this.triageFacts.has(factCode as TriageCode);
    if (factCode.startsWith('G')) return Boolean(this.answers[factCode]);
    return undefined;
  }
}

export abstract class InferenceRule {
  public readonly code: string;
  public readonly type: RuleType;
  public readonly priority: number;
  public readonly expression: string;
  public readonly conclusion: string;
  public readonly conclusionLabel: string;
  public readonly explanation: string;
  public readonly premises: RulePremise[];

  constructor(def: RuleDefinition) {
    this.code = def.code;
    this.type = def.type;
    this.priority = Number(def.priority);
    this.expression = def.expression || '';
    this.conclusion = def.conclusion;
    this.conclusionLabel = def.conclusionLabel || def.conclusion;
    this.explanation = def.explanation || '';
    this.premises = Array.isArray(def.premises) ? def.premises : [];
  }

  protected evaluatePremise(premise: RulePremise, wm: WorkingMemory): boolean {
    const actual = wm.getFactValue(premise.factCode);
    const op = (premise.operator || 'EQ').toUpperCase();

    if (op === 'EQ') {
      if (typeof actual === 'boolean') {
        return actual === (String(premise.value).toLowerCase() === 'true');
      }
      return String(actual) === String(premise.value);
    }
    if (op === 'NEQ') {
      if (typeof actual === 'boolean') {
        return actual !== (String(premise.value).toLowerCase() === 'true');
      }
      return String(actual) !== String(premise.value);
    }

    const numActual = Number(actual);
    const numTarget = Number(premise.value);
    if (!Number.isFinite(numActual) || !Number.isFinite(numTarget)) return false;

    if (op === 'GTE') return numActual >= numTarget;
    if (op === 'GT') return numActual > numTarget;
    if (op === 'LTE') return numActual <= numTarget;
    if (op === 'LT') return numActual < numTarget;
    return false;
  }

  /**
   * Evaluates Conjunctive Normal Form (CNF):
   * Same clauseGroup = OR (∨), different clauseGroup = AND (∧).
   */
  public matches(wm: WorkingMemory): boolean {
    if (this.premises.length === 0) return false;
    const groups = new Map<number, RulePremise[]>();
    for (const p of this.premises) {
      const g = p.clauseGroup || 1;
      const list = groups.get(g) ?? [];
      list.push(p);
      groups.set(g, list);
    }
    for (const groupPremises of groups.values()) {
      if (!groupPremises.some((p) => this.evaluatePremise(p, wm))) {
        return false;
      }
    }
    return true;
  }

  /**
   * Fakta yang membuat premis terpenuhi. Premis negatif (mis. G11 = false) diberi awalan "¬"
   * agar penjelasan tidak terbaca sebagai gejala yang dialami.
   */
  public collectMatchedFacts(wm: WorkingMemory): string[] {
    return this.premises
      .filter((p) => this.evaluatePremise(p, wm))
      .map((p) => {
        const op = (p.operator || 'EQ').toUpperCase();
        const val = String(p.value).toLowerCase();
        const negated = (op === 'EQ' && val === 'false') || (op === 'NEQ' && val === 'true');
        return negated ? `¬${p.factCode}` : p.factCode;
      });
  }

  public abstract fire(wm: WorkingMemory): void;
}

export class RedFlagRule extends InferenceRule {
  public override fire(wm: WorkingMemory): void {
    wm.hasRedFlag = true;
    wm.triageFacts.add((this.conclusion as TriageCode) || 'T1');
    wm.redFlagReasons.push({
      ruleCode: this.code,
      label: this.conclusionLabel,
      explanation: this.explanation,
      triggeredSymptoms: this.collectMatchedFacts(wm),
    });
  }
}

export class DiagnosisRule extends InferenceRule {
  public override fire(wm: WorkingMemory): void {
    wm.suspectedDiseases.add(this.conclusion);
  }
}

export class TriageRule extends InferenceRule {
  public override fire(wm: WorkingMemory): void {
    wm.triageFacts.add(this.conclusion as TriageCode);
  }
}

export class DefaultRule extends InferenceRule {
  public override fire(wm: WorkingMemory): void {
    wm.unidentified = true;
    wm.triageFacts.add((this.conclusion as TriageCode) || 'T3');
  }
}

export function createRuleInstance(def: RuleDefinition): InferenceRule {
  switch (def.type) {
    case 'RED_FLAG':
      return new RedFlagRule(def);
    case 'DIAGNOSIS':
      return new DiagnosisRule(def);
    case 'TRIAGE':
      return new TriageRule(def);
    case 'DEFAULT':
    default:
      return new DefaultRule(def);
  }
}

function parseRuleOrder(code: string): number {
  const m = String(code || '').match(/(\d+)/);
  return m ? Number(m[1]) : 9999;
}

/**
 * Suplemen tanda bahaya klinis K10/K13 (G21 kardiak, G22 obstetri, G23 anafilaksis).
 * Aktif otomatis bila KB yang dimuat belum mendefinisikan aturan RED_FLAG untuk kode tersebut,
 * sehingga hasil T1 dari aplikasi Android tidak pernah diturunkan oleh server v1.
 */
export const SUPPLEMENTAL_RED_FLAGS: Record<
  string,
  {
    code: string;
    ruleCode: string;
    label: string;
    question: string;
    conclusionLabel: string;
    explanation: string;
    painRegion: string | null;
    complaintCategories: string[];
  }
> = {
  G21: {
    code: 'G21',
    ruleCode: 'R02b',
    label: 'Nyeri dada berat / curiga kardiak',
    question:
      'Apakah Anda mengalami nyeri dada berat seperti ditekan/diremas yang menjalar ke lengan, bahu, leher, rahang, atau punggung, atau disertai sesak napas dan keringat dingin?',
    conclusionLabel: 'Tanda Bahaya Jantung / Nyeri Dada Berat (Segera ke IGD)',
    explanation:
      'Nyeri dada berat seperti ditekan disertai penjalaran, sesak napas, atau keringat dingin merupakan tanda bahaya kardiak yang memerlukan evaluasi IGD segera.',
    painRegion: 'chest',
    complaintCategories: ['RED_FLAG'],
  },
  G22: {
    code: 'G22',
    ruleCode: 'R02c',
    label: 'Nyeri perut bawah tajam disertai telat haid / hamil',
    question:
      'Apakah Anda mengalami nyeri perut bagian bawah yang tajam/hebat disertai terlambat haid, kemungkinan hamil, atau perdarahan dari jalan lahir?',
    conclusionLabel: 'Tanda Bahaya Obstetri / Kehamilan Ektopik (Segera ke IGD)',
    explanation:
      'Nyeri perut bawah akut pada perempuan usia reproduktif yang disertai keterlambatan haid atau perdarahan jalan lahir memerlukan evaluasi darurat IGD.',
    painRegion: 'lower_abdomen',
    complaintCategories: ['RED_FLAG'],
  },
  G23: {
    code: 'G23',
    ruleCode: 'R02d',
    label: 'Curiga reaksi alergi berat / anafilaksis',
    question:
      'Apakah keluhan pencernaan muncul cepat setelah makan/minum disertai sesak napas, mengi, bengkak di bibir/wajah/lidah, biduran luas, atau pusing seperti mau pingsan?',
    conclusionLabel: 'Curiga Reaksi Alergi Berat / Anafilaksis (Segera ke IGD)',
    explanation:
      'Gejala saluran cerna mendadak yang disertai gangguan napas, pembengkakan wajah/bibir, atau penurunan kesadaran adalah kondisi gawat darurat anafilaksis.',
    painRegion: null,
    complaintCategories: ['RED_FLAG'],
  },
};

export class ForwardChainingEngine {
  private readonly kbVersion: number;
  private readonly diseases: Map<string, DiseaseInfo>;
  private readonly symptoms: Map<string, SymptomInfo>;
  private readonly triageLevels: Map<TriageCode, TriageInfo>;
  private readonly rules: InferenceRule[];

  constructor(kb: KnowledgeBase) {
    if (!kb || !Array.isArray(kb.rules)) {
      throw new Error('Basis pengetahuan tidak valid: rules wajib berupa array.');
    }
    this.kbVersion = kb.version || 1;
    this.diseases = new Map((kb.diseases ?? []).map((d) => [d.code, d]));
    this.symptoms = new Map((kb.symptoms ?? []).map((s) => [s.code, s]));
    this.triageLevels = new Map((kb.triageLevels ?? []).map((t) => [t.code, t]));
    const baseRules = kb.rules.map(createRuleInstance);
    const coveredRedFlags = new Set<string>();
    for (const r of kb.rules) {
      if (r.type === 'RED_FLAG') {
        for (const p of r.premises ?? []) {
          coveredRedFlags.add(p.factCode.toUpperCase());
        }
      }
    }
    for (const sup of Object.values(SUPPLEMENTAL_RED_FLAGS)) {
      if (!coveredRedFlags.has(sup.code)) {
        baseRules.push(
          new RedFlagRule({
            code: sup.ruleCode,
            type: 'RED_FLAG',
            priority: 1,
            expression: sup.code,
            conclusion: 'T1',
            conclusionLabel: sup.conclusionLabel,
            explanation: sup.explanation,
            premises: [{ clauseGroup: 1, factCode: sup.code, operator: 'EQ', value: 'true' }],
          })
        );
      }
    }
    this.rules = baseRules;
  }

  public infer(input: Partial<ScreeningInput> = {}): ScreeningResult {
    const wm = new WorkingMemory(input);
    const executedCodes = new Set<string>();
    let step = 0;

    while (true) {
      // 1. MATCH
      const agenda = this.rules.filter(
        (rule) => !executedCodes.has(rule.code) && rule.matches(wm)
      );
      if (agenda.length === 0) break;

      // 2. SELECT (Conflict resolution: smallest priority first, tie-break by rule number)
      agenda.sort((a, b) =>
        a.priority !== b.priority
          ? a.priority - b.priority
          : parseRuleOrder(a.code) - parseRuleOrder(b.code)
      );

      const selected = agenda[0];
      executedCodes.add(selected.code); // Refraction

      // 3. ACT
      const matchedFacts = selected.collectMatchedFacts(wm);
      selected.fire(wm);
      step += 1;

      wm.firedRules.push({
        step,
        code: selected.code,
        type: selected.type,
        priority: selected.priority,
        expression: selected.expression,
        conclusion: selected.conclusion,
        conclusionLabel: selected.conclusionLabel,
        explanation: selected.explanation,
        matchedFacts,
      });

      // 4. EARLY STOP on Red Flag T1
      if (selected instanceof RedFlagRule && wm.triageFacts.has('T1')) {
        break;
      }
    }

    if (wm.suspectedDiseases.size === 0 && !wm.hasRedFlag && wm.triageFacts.size === 0) {
      wm.unidentified = true;
      wm.triageFacts.add('T3');
    }

    // 5. HIGHEST URGENCY RESOLUTION (T1 > T2 > T3)
    const sortedTriage = Array.from(wm.triageFacts).sort(
      (a, b) => TRIAGE_RANK[a] - TRIAGE_RANK[b]
    );
    const finalTriageCode: TriageCode = sortedTriage[0] ?? 'T3';
    const triageInfo: TriageInfo = this.triageLevels.get(finalTriageCode) ?? {
      code: finalTriageCode,
      name: finalTriageCode,
      colorHex: '#2E7D32',
      bgHex: '#E8F5E9',
      timeframe: 'Pemantauan mandiri',
      recommendation: 'Pantau gejala dan periksakan ke dokter bila memburuk.',
      reminderHours: 24,
      dontList: [],
    };

    const suspectedList: SuspectedDiseaseMatch[] = Array.from(wm.suspectedDiseases).map(
      (diseaseCode) => {
        const disease = this.diseases.get(diseaseCode);
        const related = disease?.relatedSymptoms ?? [];
        const matchedCodes = related.filter((c) => Boolean(wm.answers[c]));
        const total = related.length || 1;
        const matchPercentage = Math.round((matchedCodes.length / total) * 100);

        return {
          code: diseaseCode,
          name: disease?.name ?? diseaseCode,
          shortDescription: disease?.shortDescription ?? '',
          matchedCount: matchedCodes.length,
          totalSymptoms: related.length,
          matchPercentage,
          matchedSymptoms: matchedCodes.map((c) => ({
            code: c,
            label: this.symptoms.get(c)?.label ?? c,
          })),
          education: disease
            ? {
                doList: disease.educationDo ?? [],
                avoidList: disease.educationAvoid ?? [],
                seeDoctorList: disease.educationSeeDoctor ?? [],
              }
            : null,
        };
      }
    );

    suspectedList.sort((a, b) => {
      if (a.code === 'P05' && b.code !== 'P05') return -1;
      if (b.code === 'P05' && a.code !== 'P05') return 1;
      return b.matchPercentage - a.matchPercentage;
    });

    const redFlagCodes = Array.from(this.symptoms.values())
      .filter((s) => s.isRedFlag)
      .map((s) => s.code);
    const activeRedFlagSet = new Set(redFlagCodes.length > 0 ? redFlagCodes : ['G17', 'G18', 'G19', 'G20']);
    for (const supCode of Object.keys(SUPPLEMENTAL_RED_FLAGS)) {
      activeRedFlagSet.add(supCode);
    }
    const triggeredRedFlagSymptoms = Array.from(activeRedFlagSet)
      .filter((code) => Boolean(wm.answers[code]))
      .map((code) => ({
        code,
        label: this.symptoms.get(code)?.label ?? SUPPLEMENTAL_RED_FLAGS[code]?.label ?? code,
      }));

    return {
      kbVersion: this.kbVersion,
      triageCode: finalTriageCode,
      triage: triageInfo,
      allTriageFacts: sortedTriage,
      hasRedFlag: wm.hasRedFlag,
      redFlagReasons: wm.redFlagReasons,
      triggeredRedFlagSymptoms,
      unidentified: wm.unidentified || suspectedList.length === 0,
      primarySuspected: suspectedList[0] ?? null,
      suspectedDiseases: suspectedList,
      firedRules: wm.firedRules,
      contextSummary: {
        durationDays: wm.durationDays,
        isVulnerable: wm.isVulnerable,
        hasAlarmSigns: wm.hasAlarmSigns,
      },
      notADiagnosisLabel: 'Ini bukan diagnosis medis',
    };
  }
}
