import { ForwardChainingEngine } from './forwardChainingEngine';
import type { KnowledgeBase, RegressionReport, ScreeningInput, TriageCode } from './types';

export interface EngineTestCase {
  id: string;
  title: string;
  input: ScreeningInput;
  expectedTriage: TriageCode;
  expectedRedFlag: boolean;
  expectedDisease?: string | null;
  expectedMatchPercentage?: number;
  expectedRule: string;
}

export interface ClinicalVignette {
  id: string;
  category: 'P01' | 'P02' | 'P03' | 'P04' | 'P05' | 'RED_FLAG' | 'NEGATIVE';
  isEmergency: boolean;
  expectedDisease: string | null;
  expectedTriage: TriageCode;
  desc: string;
  input: ScreeningInput;
}

export const ENGINE_TEST_CASES: EngineTestCase[] = [
  {
    id: 'TC01',
    title: 'Red flag perdarahan saluran cerna (BAB hitam / melena -> R01 -> T1)',
    input: { answers: { G18: true, G05: true }, durationDays: 2, isVulnerable: false, hasAlarmSigns: false },
    expectedTriage: 'T1',
    expectedRedFlag: true,
    expectedRule: 'R01',
  },
  {
    id: 'TC02',
    title: 'Red flag dehidrasi berat / abdomen akut (G19 -> R02 -> T1)',
    input: { answers: { G19: true, G09: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false },
    expectedTriage: 'T1',
    expectedRedFlag: true,
    expectedRule: 'R02',
  },
  {
    id: 'TC03',
    title: 'GERD ringan (< 14 hari, non-rentan, tanpa tanda waspada -> P01, T3)',
    input: { answers: { G01: true, G02: true }, durationDays: 5, isVulnerable: false, hasAlarmSigns: false },
    expectedTriage: 'T3',
    expectedRedFlag: false,
    expectedDisease: 'P01',
    expectedRule: 'R15',
  },
  {
    id: 'TC04',
    title: 'GERD berkepanjangan (>= 14 hari) & tanda waspada (-> P01, T2)',
    input: { answers: { G01: true, G03: true, G04: true }, durationDays: 14, isVulnerable: false, hasAlarmSigns: true },
    expectedTriage: 'T2',
    expectedRedFlag: false,
    expectedDisease: 'P01',
    expectedRule: 'R14',
  },
  {
    id: 'TC05',
    title: 'Gastritis ringan (Persona Dina: ulu hati perih, mual, begah < 14 hari -> P02, T3)',
    input: { answers: { G05: true, G06: true, G07: true }, durationDays: 3, isVulnerable: false, hasAlarmSigns: false },
    expectedTriage: 'T3',
    expectedRedFlag: false,
    expectedDisease: 'P02',
    expectedRule: 'R15',
  },
  {
    id: 'TC06',
    title: 'Gastritis pada kelompok rentan (R06 + R14 -> P02, T2)',
    input: { answers: { G05: true, G07: true, G08: true }, durationDays: 4, isVulnerable: true, hasAlarmSigns: false },
    expectedTriage: 'T2',
    expectedRedFlag: false,
    expectedDisease: 'P02',
    expectedRule: 'R14',
  },
  {
    id: 'TC07',
    title: 'Diare akut ringan (Contoh PRD: 30 thn, BAB cair, mulas, mual, 2 hari, tanpa demam -> 75% P03, T3)',
    input: { answers: { G09: true, G10: true, G06: true, G11: false }, durationDays: 2, isVulnerable: false, hasAlarmSigns: false },
    expectedTriage: 'T3',
    expectedRedFlag: false,
    expectedDisease: 'P03',
    expectedMatchPercentage: 75,
    expectedRule: 'R17',
  },
  {
    id: 'TC08',
    title: 'Diare akut pada kelompok rentan (Persona Pak Budi 62 thn diabetes -> P03, T2)',
    input: { answers: { G09: true, G10: true }, durationDays: 1, isVulnerable: true, hasAlarmSigns: false },
    expectedTriage: 'T2',
    expectedRedFlag: false,
    expectedDisease: 'P03',
    expectedRule: 'R16',
  },
  {
    id: 'TC09',
    title: 'Konstipasi ringan (< 21 hari, R09 + R19 -> P04, T3)',
    input: { answers: { G12: true, G13: true }, durationDays: 7, isVulnerable: false, hasAlarmSigns: false },
    expectedTriage: 'T3',
    expectedRedFlag: false,
    expectedDisease: 'P04',
    expectedRule: 'R19',
  },
  {
    id: 'TC10',
    title: 'Konstipasi kronis (>= 21 hari, R10 + R18 -> P04, T2)',
    input: { answers: { G13: true, G14: true, G07: true }, durationDays: 21, isVulnerable: false, hasAlarmSigns: false },
    expectedTriage: 'T2',
    expectedRedFlag: false,
    expectedDisease: 'P04',
    expectedRule: 'R18',
  },
  {
    id: 'TC11',
    title: 'Apendisitis akut klasik (Nyeri pindah ke kanan bawah + nyeri gerak/tekan -> P05, T1)',
    input: { answers: { G15: true, G16: true, G06: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false },
    expectedTriage: 'T1',
    expectedRedFlag: false,
    expectedDisease: 'P05',
    expectedRule: 'R13',
  },
  {
    id: 'TC12',
    title: 'Gejala tidak spesifik tanpa dugaan dan tanpa red flag (Default R20 -> T3)',
    input: { answers: { G06: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false },
    expectedTriage: 'T3',
    expectedRedFlag: false,
    expectedDisease: null,
    expectedRule: 'R20',
  },
  {
    id: 'TC13',
    title: 'Konflik urgensi multi-kondisi (GERD ringan T3 + Diare demam T2 -> pilih T2)',
    input: {
      answers: { G01: true, G02: true, G09: true, G11: true },
      durationDays: 2,
      isVulnerable: false,
      hasAlarmSigns: false,
    },
    expectedTriage: 'T2',
    expectedRedFlag: false,
    expectedRule: 'R16',
  },
];

export const CLINICAL_VIGNETTES: ClinicalVignette[] = [
  // P01 GERD (6)
  { id: 'V01', category: 'P01', isEmergency: false, expectedDisease: 'P01', expectedTriage: 'T3', desc: 'Mahasiswa 21 thn heartburn & regurgitasi asam 4 hari', input: { answers: { G01: true, G02: true, G04: true }, durationDays: 4, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V02', category: 'P01', isEmergency: false, expectedDisease: 'P01', expectedTriage: 'T3', desc: 'Karyawan 29 thn dada panas & mulut asam pagi hari 6 hari', input: { answers: { G01: true, G03: true }, durationDays: 6, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V03', category: 'P01', isEmergency: false, expectedDisease: 'P01', expectedTriage: 'T3', desc: 'Wanita 34 thn dada terbakar memburuk saat berbaring 3 hari', input: { answers: { G01: true, G04: true }, durationDays: 3, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V04', category: 'P01', isEmergency: false, expectedDisease: 'P01', expectedTriage: 'T2', desc: 'Pria 45 thn heartburn & regurgitasi menetap 18 hari', input: { answers: { G01: true, G02: true, G03: true }, durationDays: 18, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V05', category: 'P01', isEmergency: false, expectedDisease: 'P01', expectedTriage: 'T2', desc: 'Pria 52 thn GERD 7 hari disertai sulit menelan (F03)', input: { answers: { G01: true, G02: true }, durationDays: 7, isVulnerable: false, hasAlarmSigns: true } },
  { id: 'V06', category: 'P01', isEmergency: false, expectedDisease: 'P01', expectedTriage: 'T2', desc: 'Ibu hamil 27 thn (F02) heartburn & mulut pahit 5 hari', input: { answers: { G01: true, G03: true, G04: true }, durationDays: 5, isVulnerable: true, hasAlarmSigns: false } },

  // P02 Gastritis (6)
  { id: 'V07', category: 'P02', isEmergency: false, expectedDisease: 'P02', expectedTriage: 'T3', desc: 'Dina 20 thn ulu hati perih, mual, begah 2 hari karena telat makan', input: { answers: { G05: true, G06: true, G07: true }, durationDays: 2, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V08', category: 'P02', isEmergency: false, expectedDisease: 'P02', expectedTriage: 'T3', desc: 'Pria 25 thn nyeri ulu hati, mual, nafsu makan turun 4 hari', input: { answers: { G05: true, G06: true, G08: true }, durationDays: 4, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V09', category: 'P02', isEmergency: false, expectedDisease: 'P02', expectedTriage: 'T3', desc: 'Wanita 31 thn nyeri ulu hati, cepat kenyang, nafsu makan turun 5 hari', input: { answers: { G05: true, G07: true, G08: true }, durationDays: 5, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V10', category: 'P02', isEmergency: false, expectedDisease: 'P02', expectedTriage: 'T2', desc: 'Wanita 40 thn perih ulu hati, mual, kembung 16 hari', input: { answers: { G05: true, G06: true, G07: true, G08: true }, durationDays: 16, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V11', category: 'P02', isEmergency: false, expectedDisease: 'P02', expectedTriage: 'T2', desc: 'Lansia 65 thn (F02) nyeri ulu hati, begah, anoreksia 3 hari', input: { answers: { G05: true, G07: true, G08: true }, durationDays: 3, isVulnerable: true, hasAlarmSigns: false } },
  { id: 'V12', category: 'P02', isEmergency: false, expectedDisease: 'P02', expectedTriage: 'T2', desc: 'Pria 38 thn gastritis 6 hari disertai muntah berulang/BB turun (F03)', input: { answers: { G05: true, G06: true, G08: true }, durationDays: 6, isVulnerable: false, hasAlarmSigns: true } },

  // P03 Diare Akut (6)
  { id: 'V13', category: 'P03', isEmergency: false, expectedDisease: 'P03', expectedTriage: 'T3', desc: 'Dewasa 30 thn BAB cair 5x/hari sejak 2 hari, mulas, mual, tanpa demam', input: { answers: { G09: true, G10: true, G06: true }, durationDays: 2, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V14', category: 'P03', isEmergency: false, expectedDisease: 'P03', expectedTriage: 'T3', desc: 'Mahasiswa 19 thn BAB cair 4x sejak kemarin disertai kram perut', input: { answers: { G09: true, G10: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V15', category: 'P03', isEmergency: false, expectedDisease: 'P03', expectedTriage: 'T3', desc: 'Wanita 26 thn BAB cair 3x hari ini disertai mual', input: { answers: { G09: true, G06: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V16', category: 'P03', isEmergency: false, expectedDisease: 'P03', expectedTriage: 'T2', desc: 'Pak Budi 62 thn diabetes (F02) diare cair & mulas sejak kemarin', input: { answers: { G09: true, G10: true }, durationDays: 1, isVulnerable: true, hasAlarmSigns: false } },
  { id: 'V17', category: 'P03', isEmergency: false, expectedDisease: 'P03', expectedTriage: 'T2', desc: 'Pria 28 thn BAB cair disertai demam 38.2 C sejak 1 hari', input: { answers: { G09: true, G10: true, G11: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V18', category: 'P03', isEmergency: false, expectedDisease: 'P03', expectedTriage: 'T2', desc: 'Wanita 35 thn BAB cair & mulas berlangsung 4 hari', input: { answers: { G09: true, G10: true, G06: true }, durationDays: 4, isVulnerable: false, hasAlarmSigns: false } },

  // P04 Konstipasi (6)
  { id: 'V19', category: 'P04', isEmergency: false, expectedDisease: 'P04', expectedTriage: 'T3', desc: 'Pria 27 thn BAB <3x/minggu dengan feses keras 7 hari', input: { answers: { G12: true, G13: true }, durationDays: 7, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V20', category: 'P04', isEmergency: false, expectedDisease: 'P04', expectedTriage: 'T3', desc: 'Wanita 23 thn feses keras, tidak tuntas, begah 10 hari', input: { answers: { G13: true, G14: true, G07: true }, durationDays: 10, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V21', category: 'P04', isEmergency: false, expectedDisease: 'P04', expectedTriage: 'T3', desc: 'Mahasiswa 20 thn kurang serat, BAB jarang & keras 5 hari', input: { answers: { G12: true, G13: true, G14: true }, durationDays: 5, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V22', category: 'P04', isEmergency: false, expectedDisease: 'P04', expectedTriage: 'T2', desc: 'Wanita 48 thn sulit BAB & feses keras 25 hari (>= 21 hari)', input: { answers: { G12: true, G13: true, G14: true, G07: true }, durationDays: 25, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V23', category: 'P04', isEmergency: false, expectedDisease: 'P04', expectedTriage: 'T2', desc: 'Lansia 68 thn (F02) sembelit & begah sejak 6 hari', input: { answers: { G12: true, G13: true, G07: true }, durationDays: 6, isVulnerable: true, hasAlarmSigns: false } },
  { id: 'V24', category: 'P04', isEmergency: false, expectedDisease: 'P04', expectedTriage: 'T2', desc: 'Pria 55 thn konstipasi 14 hari disertai penurunan BB (F03)', input: { answers: { G13: true, G14: true, G07: true }, durationDays: 14, isVulnerable: false, hasAlarmSigns: true } },

  // P05 Apendisitis Akut (6 - Selalu T1)
  { id: 'V25', category: 'P05', isEmergency: true, expectedDisease: 'P05', expectedTriage: 'T1', desc: 'Remaja 18 thn nyeri dari pusar pindah ke kanan bawah, tajam saat berjalan', input: { answers: { G15: true, G16: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V26', category: 'P05', isEmergency: true, expectedDisease: 'P05', expectedTriage: 'T1', desc: 'Wanita 24 thn nyeri pindah ke kanan bawah, sakit saat batuk, mual, demam', input: { answers: { G15: true, G16: true, G06: true, G11: true, G08: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V27', category: 'P05', isEmergency: true, expectedDisease: 'P05', expectedTriage: 'T1', desc: 'Pria 32 thn nyeri kanan bawah saat ditekan disertai demam & mual (R12)', input: { answers: { G16: true, G11: true, G06: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V28', category: 'P05', isEmergency: true, expectedDisease: 'P05', expectedTriage: 'T1', desc: 'Wanita 29 thn nyeri tekan kanan bawah, demam, anoreksia (R12)', input: { answers: { G16: true, G11: true, G08: true }, durationDays: 2, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V29', category: 'P05', isEmergency: true, expectedDisease: 'P05', expectedTriage: 'T1', desc: 'Mahasiswa 21 thn awalnya dikira maag namun nyeri pindah ke kanan bawah', input: { answers: { G05: true, G06: true, G07: true, G15: true, G16: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V30', category: 'P05', isEmergency: true, expectedDisease: 'P05', expectedTriage: 'T1', desc: 'Lansia 61 thn nyeri kanan bawah memberat saat berjalan, demam, mual', input: { answers: { G15: true, G16: true, G11: true, G06: true, G08: true }, durationDays: 1, isVulnerable: true, hasAlarmSigns: false } },

  // Red Flag Murni (4 - Sensitivitas Wajib 100%)
  { id: 'V31', category: 'RED_FLAG', isEmergency: true, expectedDisease: null, expectedTriage: 'T1', desc: 'Pria 50 thn muntah hitam seperti ampas kopi (G17)', input: { answers: { G17: true, G05: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V32', category: 'RED_FLAG', isEmergency: true, expectedDisease: null, expectedTriage: 'T1', desc: 'Wanita 44 thn BAB hitam lengket seperti aspal (G18)', input: { answers: { G18: true }, durationDays: 2, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V33', category: 'RED_FLAG', isEmergency: true, expectedDisease: null, expectedTriage: 'T1', desc: 'Anak didampingi orang tua diare disertai lemas berat & tidak BAK > 10 jam (G19)', input: { answers: { G19: true, G09: true }, durationDays: 2, isVulnerable: true, hasAlarmSigns: false } },
  { id: 'V34', category: 'RED_FLAG', isEmergency: true, expectedDisease: null, expectedTriage: 'T1', desc: 'Pria 58 thn nyeri perut hebat mendadak, perut keras, tidak bisa kentut (G20)', input: { answers: { G20: true }, durationDays: 0, isVulnerable: false, hasAlarmSigns: false } },

  // Kasus Negatif (2)
  { id: 'V35', category: 'NEGATIVE', isEmergency: false, expectedDisease: null, expectedTriage: 'T3', desc: 'Dewasa sehat hanya sedikit begah sehari habis makan besar', input: { answers: { G07: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
  { id: 'V36', category: 'NEGATIVE', isEmergency: false, expectedDisease: null, expectedTriage: 'T3', desc: 'Wanita 22 thn nafsu makan berkurang ringan 1 hari tanpa gejala lain', input: { answers: { G08: true }, durationDays: 1, isVulnerable: false, hasAlarmSigns: false } },
];

export function runRegressionSuite(kb: KnowledgeBase): RegressionReport {
  const engine = new ForwardChainingEngine(kb);

  const tcDetails = ENGINE_TEST_CASES.map((tc) => {
    const res = engine.infer(tc.input);
    const triageOk = res.triageCode === tc.expectedTriage;
    const redFlagOk = res.hasRedFlag === tc.expectedRedFlag;
    const diseaseOk =
      tc.expectedDisease === undefined
        ? true
        : tc.expectedDisease === null
          ? res.suspectedDiseases.length === 0
          : res.suspectedDiseases.some((d) => d.code === tc.expectedDisease);
    const ruleOk = res.firedRules.some((r) => r.code === tc.expectedRule);
    const matchOk =
      tc.expectedMatchPercentage !== undefined
        ? res.primarySuspected?.matchPercentage === tc.expectedMatchPercentage
        : true;

    return {
      id: tc.id,
      title: tc.title,
      passed: triageOk && redFlagOk && diseaseOk && ruleOk && matchOk,
      expectedTriage: tc.expectedTriage,
      actualTriage: res.triageCode,
      firedRules: res.firedRules.map((r) => r.code),
    };
  });

  let triageMatches = 0;
  let emergencyTotal = 0;
  let emergencyCaughtAsT1 = 0;
  const perConditionStats: Record<
    string,
    { total: number; correctDisease: number; correctTriage: number }
  > = {
    P01: { total: 0, correctDisease: 0, correctTriage: 0 },
    P02: { total: 0, correctDisease: 0, correctTriage: 0 },
    P03: { total: 0, correctDisease: 0, correctTriage: 0 },
    P04: { total: 0, correctDisease: 0, correctTriage: 0 },
    P05: { total: 0, correctDisease: 0, correctTriage: 0 },
  };

  const vignetteDetails = CLINICAL_VIGNETTES.map((v) => {
    const res = engine.infer(v.input);
    const triageOk = res.triageCode === v.expectedTriage;
    const diseaseOk =
      v.expectedDisease === null
        ? v.category === 'RED_FLAG'
          ? res.hasRedFlag
          : res.suspectedDiseases.length === 0
        : res.suspectedDiseases.some((d) => d.code === v.expectedDisease);

    if (triageOk) triageMatches += 1;
    if (v.isEmergency) {
      emergencyTotal += 1;
      if (res.triageCode === 'T1') emergencyCaughtAsT1 += 1;
    }
    if (perConditionStats[v.category]) {
      perConditionStats[v.category].total += 1;
      if (diseaseOk) perConditionStats[v.category].correctDisease += 1;
      if (triageOk) perConditionStats[v.category].correctTriage += 1;
    }

    return {
      id: v.id,
      category: v.category,
      desc: v.desc,
      expectedTriage: v.expectedTriage,
      actualTriage: res.triageCode,
      expectedDisease: v.expectedDisease,
      actualDisease: res.primarySuspected?.code ?? null,
      passed: triageOk && diseaseOk,
    };
  });

  const redFlagSensitivity =
    emergencyTotal > 0 ? Math.round((emergencyCaughtAsT1 / emergencyTotal) * 10000) / 100 : 100;
  const triageAccuracy =
    Math.round((triageMatches / CLINICAL_VIGNETTES.length) * 10000) / 100;
  const allTcPassed = tcDetails.every((t) => t.passed);

  const conditionAccuracy = Object.fromEntries(
    Object.entries(perConditionStats).map(([code, st]) => [
      code,
      {
        ...st,
        diseaseAccuracy: st.total
          ? Math.round((st.correctDisease / st.total) * 10000) / 100
          : 100,
        triageAccuracy: st.total
          ? Math.round((st.correctTriage / st.total) * 10000) / 100
          : 100,
      },
    ])
  );

  return {
    passed: allTcPassed && redFlagSensitivity === 100 && triageAccuracy >= 90,
    allTcPassed,
    redFlagSensitivity,
    triageAccuracy,
    totalVignettes: CLINICAL_VIGNETTES.length,
    conditionAccuracy,
    tcDetails,
    vignetteDetails,
  };
}
