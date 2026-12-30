export type TriageCode = 'T1' | 'T2' | 'T3';
export type DiseaseCode = 'P01' | 'P02' | 'P03' | 'P04' | 'P05';
export type RuleType = 'RED_FLAG' | 'DIAGNOSIS' | 'TRIAGE' | 'DEFAULT';
export type PremiseOperator = 'EQ' | 'NEQ' | 'GTE' | 'GT' | 'LTE' | 'LT';
export type AnswerTypeCode = 'YES_NO' | 'FREQUENCY' | 'INTENSITY_3' | 'TEMPERATURE' | 'BRISTOL';
export type UserRole = 'pasien' | 'dokter' | 'admin';
export type DoctorVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';
export type KbStatus = 'DRAFT' | 'VALIDATED' | 'PUBLISHED' | 'ARCHIVED';

export interface TriageInfo {
  code: TriageCode;
  name: string;
  colorHex: string;
  bgHex: string;
  timeframe: string;
  recommendation: string;
  reminderHours: number | null;
  dontList: string[];
}

export interface MythFactDef {
  myth: string;
  fact: string;
}

export interface GuideSectionDef {
  heading: string;
  summary?: string | null;
  points: string[];
}

export interface EducationGuideDef {
  code: string;
  category: 'DISEASE' | 'SAFETY' | 'NUTRITION' | 'PRACTICAL' | string;
  badgeLabel: string;
  title: string;
  shortDescription: string;
  overview?: string;
  readMinutes: number;
  sections: GuideSectionDef[];
  mythsVsFacts?: MythFactDef[];
  references?: string[];
}

export interface PathwayGate {
  symptomCode?: string | null;
  minCf?: number;
  whenNegative?: boolean;
  painLocations?: string[];
}

export interface PathwayStepDefinition {
  symptomCode: string;
  showIf?: PathwayGate | null;
  isCrossSafety?: boolean;
}

export interface PathwayDefinition {
  code: string;
  label?: string;
  redFlagPriorityOrder?: string[];
  durationChips?: ContextFactChip[];
  riskItemCodes?: string[];
  steps?: PathwayStepDefinition[];
}

export interface DiseaseInfo {
  code: DiseaseCode | string;
  name: string;
  shortDescription: string;
  triageRange: string;
  relatedSymptoms: string[];
  educationDo: string[];
  educationAvoid: string[];
  educationSeeDoctor: string[];
  overview?: string;
  typicalSymptoms?: string[];
  causesAndTriggers?: string[];
  emergencySigns?: string[];
  mythsVsFacts?: MythFactDef[];
  references?: string[];
}

export interface SymptomOptionDef {
  id: string;
  label: string;
  subtitle?: string | null;
  cfUser: number;
  isHighFever?: boolean;
}

export interface SymptomInfo {
  code: string;
  question: string;
  label: string;
  explanation: string;
  isRedFlag: boolean;
  painRegion: string | null;
  relatedDiseases?: string[];
  complaintCategories: string[];
  /** Field KB v2 data-driven (K5/K10/K13): tipe input, opsi CF_user, pertanyaan per jalur, filter demografi. */
  answerType?: AnswerTypeCode | string;
  promptHint?: string;
  options?: SymptomOptionDef[];
  questionsByPathway?: Record<string, string>;
  femaleReproductiveOnly?: boolean;
}

export interface RulePremise {
  clauseGroup: number;
  factCode: string;
  operator: PremiseOperator | string;
  value: string;
}

export interface RuleDefinition {
  id?: number;
  code: string;
  type: RuleType;
  priority: number;
  expression: string;
  conclusion: string;
  conclusionLabel: string;
  explanation: string;
  validationStatus?: string;
  premises: RulePremise[];
  /** Bobot CF_pakar (0.0-1.0) untuk aturan DIAGNOSIS (KB v2 / K4). */
  cfPakar?: number;
}

export interface ContextFactChip {
  label: string;
  value: number;
}

export interface ContextFact {
  code: 'F01' | 'F02' | 'F03' | string;
  label: string;
  type: 'INTEGER' | 'BOOLEAN' | string;
  min?: number;
  max?: number;
  description?: string;
  quickChips?: ContextFactChip[];
}

export interface KnowledgeBase {
  version: number;
  status?: KbStatus;
  updatedAt: string;
  disclaimer: string;
  contextFacts?: ContextFact[];
  triageLevels: TriageInfo[];
  diseases: DiseaseInfo[];
  symptoms: SymptomInfo[];
  rules: RuleDefinition[];
  /** Konfigurasi jalur pertanyaan & gerbang data-driven (KB v2 / K13). */
  pathways?: PathwayDefinition[];
  /** Modul panduan praktis pencernaan tambahan yang dikelola Pakar & Admin (KB v2). */
  educationGuides?: EducationGuideDef[];
}

export interface ScreeningInput {
  answers: Record<string, boolean>;
  durationDays: number;
  isVulnerable: boolean;
  hasAlarmSigns: boolean;
}

export interface FiredRuleTrace {
  step: number;
  code: string;
  type: RuleType;
  priority: number;
  expression: string;
  conclusion: string;
  conclusionLabel: string;
  explanation: string;
  matchedFacts: string[];
}

export interface SuspectedDiseaseMatch {
  code: string;
  name: string;
  shortDescription: string;
  matchedCount: number;
  totalSymptoms: number;
  matchPercentage: number;
  matchedSymptoms: Array<{ code: string; label: string }>;
  education: {
    doList: string[];
    avoidList: string[];
    seeDoctorList: string[];
  } | null;
}

export interface RedFlagReason {
  ruleCode: string;
  label: string;
  explanation: string;
  triggeredSymptoms: string[];
}

export interface ScreeningResult {
  kbVersion: number;
  triageCode: TriageCode;
  triage: TriageInfo;
  allTriageFacts: TriageCode[];
  hasRedFlag: boolean;
  redFlagReasons: RedFlagReason[];
  triggeredRedFlagSymptoms: Array<{ code: string; label: string }>;
  unidentified: boolean;
  primarySuspected: SuspectedDiseaseMatch | null;
  suspectedDiseases: SuspectedDiseaseMatch[];
  firedRules: FiredRuleTrace[];
  contextSummary: {
    durationDays: number;
    isVulnerable: boolean;
    hasAlarmSigns: boolean;
  };
  notADiagnosisLabel: string;
}

export interface UserProfile {
  id: number;
  nama: string;
  email: string;
  noHp: string | null;
  peran: UserRole;
  tahunLahir: number | null;
  kelompokRentanManual: boolean;
  pengingatAktif: boolean;
  disclaimerDisetujui: boolean;
  /** Waktu persetujuan pernyataan "bukan alat diagnosis" tercatat di server. */
  disclaimerWaktu?: string | null;
  /** YYYY-MM-DD (akun pasien yang mendaftar lewat Android). */
  tanggalLahir?: string | null;
  jenisKelamin?: 'L' | 'P' | null;
  riwayatAlergi?: string | null;
  wajibGantiSandi?: boolean;
  nomorStr?: string | null;
  spesialisasi?: string | null;
  instansi?: string | null;
  statusVerifikasi?: DoctorVerificationStatus | null;
  /** false bila akun dinonaktifkan admin. */
  aktif?: boolean;
}

export interface RegressionReport {
  passed: boolean;
  allTcPassed: boolean;
  redFlagSensitivity: number;
  triageAccuracy: number;
  totalVignettes: number;
  conditionAccuracy: Record<
    string,
    {
      total: number;
      correctDisease: number;
      correctTriage: number;
      diseaseAccuracy: number;
      triageAccuracy: number;
    }
  >;
  tcDetails: Array<{
    id: string;
    title: string;
    passed: boolean;
    expectedTriage: TriageCode;
    actualTriage: TriageCode;
    firedRules: string[];
  }>;
  vignetteDetails: Array<{
    id: string;
    category: string;
    desc: string;
    expectedTriage: TriageCode;
    actualTriage: TriageCode;
    expectedDisease: string | null;
    actualDisease: string | null;
    passed: boolean;
  }>;
}
