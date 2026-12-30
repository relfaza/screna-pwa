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
    this.rules = kb.rules.map(createRuleInstance);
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
    const activeRedFlagCodes = redFlagCodes.length > 0 ? redFlagCodes : ['G17', 'G18', 'G19', 'G20'];
    const triggeredRedFlagSymptoms = activeRedFlagCodes
      .filter((code) => Boolean(wm.answers[code]))
      .map((code) => ({
        code,
        label: this.symptoms.get(code)?.label ?? code,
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
