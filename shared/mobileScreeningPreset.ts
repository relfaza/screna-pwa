import type {
  AnswerTypeCode,
  PathwayDefinition,
  SymptomInfo,
  SymptomOptionDef,
} from './types';

/**
 * Katalog kanonik metode skrining Screna (cermin 100% dari Android:
 * AnswerType.kt, ScreeningPathwayCatalog.kt, HybridScreeningEvaluator.kt, CertaintyFactor.kt).
 *
 * Dipakai untuk:
 * 1) Sinkronisasi 1-klik daftar pertanyaan, tipe jawaban K5, bobot CF_user, jalur K13, dan gerbang ke draf KB.
 * 2) Preset opsi CF_user otomatis saat Ahli Pakar menambah pertanyaan baru di Studio Pertanyaan.
 */

export interface ScreeningCategoryMeta {
  code: 'RED_FLAG' | 'CHEST_EPIGASTRIC' | 'DIARRHEA' | 'CONSTIPATION' | 'ABDOMINAL_PAIN';
  shortName: string;
  title: string;
  subtitle: string;
  methodBadge: string;
  methodNote: string;
  targetDiseases: string[];
}

export const SCREENING_CATEGORIES: ScreeningCategoryMeta[] = [
  {
    code: 'RED_FLAG',
    shortName: 'Red Flag (Prioritas 1)',
    title: 'Tanda Bahaya / Red Flag (Prioritas 1)',
    subtitle: 'Wajib ditanyakan pertama kali setelah keluhan utama. Deterministik penuh menghasilkan T1 Gawat Darurat.',
    methodBadge: 'Deterministik T1 · Tanpa CF · Tanpa Gerbang',
    methodNote:
      'Semua gejala Red Flag wajib bertipe jawaban Ya/Tidak biner (bukan CF), berprioritas 1, dan tidak pernah boleh dilewati oleh gerbang pertanyaan (K6 & K10).',
    targetDiseases: ['IGD / T1'],
  },
  {
    code: 'CHEST_EPIGASTRIC',
    shortName: 'Jalur A: Dada & Ulu Hati',
    title: 'Jalur A: Dada / Ulu Hati',
    subtitle: 'Fokus skrining awal GERD (P01), Gastritis/Dispepsia (P02), serta silang keselamatan Apendisitis (G16).',
    methodBadge: 'Forward Chaining + CF + Gerbang K13',
    methodNote:
      'Urutan adaptif: G01 (frekuensi heartburn) -> gerbang G02 bila G01 aktif -> G05 (perih ulu hati) -> G06 (mual/begah) -> G16 silang keselamatan -> gerbang G15.',
    targetDiseases: ['P01 GERD', 'P02 Gastritis / Dispepsia'],
  },
  {
    code: 'DIARRHEA',
    shortName: 'Jalur B: BAB Cair / Diare',
    title: 'Jalur B: BAB Cair / Diare',
    subtitle: 'Fokus skrining awal Diare Akut (P03), risiko dehidrasi/demam, serta silang keselamatan G16.',
    methodBadge: 'Forward Chaining + CF + Gerbang K13',
    methodNote:
      'Urutan adaptif: G09 (frekuensi BAB cair kriteria WHO) -> G11 (suhu/demam) -> gerbang G10 (mulas/kram) bila G09 aktif -> G16 silang keselamatan -> gerbang G15.',
    targetDiseases: ['P03 Diare Akut'],
  },
  {
    code: 'CONSTIPATION',
    shortName: 'Jalur C: Sulit BAB',
    title: 'Jalur C: Sulit BAB / Sembelit',
    subtitle: 'Fokus skrining awal Konstipasi (P04) berbasis Bristol Stool Chart & kriteria frekuensi Rome IV.',
    methodBadge: 'Forward Chaining + CF + Bristol Stool',
    methodNote:
      'Urutan adaptif: G13 (Skala Bristol tipe 1-7) -> G12 (frekuensi BAB per minggu) -> gerbang G14 (mengejan/tidak tuntas) bila G13 atau G12 positif.',
    targetDiseases: ['P04 Konstipasi'],
  },
  {
    code: 'ABDOMINAL_PAIN',
    shortName: 'Jalur D: Nyeri Perut',
    title: 'Jalur D: Nyeri Perut (Peta Lokasi Nyeri)',
    subtitle: 'Diawali Peta Lokasi Nyeri 3D di Android, lalu prioritas evaluasi Apendisitis Akut (P05) dan keluhan atas.',
    methodBadge: 'Peta Anatomi + Forward Chaining + CF',
    methodNote:
      'Urutan adaptif: G16 (nyeri tekan/gerak kanan bawah, tak pernah dilewati) -> gerbang G15 (nyeri berpindah pusar ke kanan bawah) -> G11 (demam) -> G06 (mual) -> G05 & G01.',
    targetDiseases: ['P05 Apendisitis Akut', 'P02 Gastritis', 'P01 GERD'],
  },
];

export const ANSWER_TYPE_LABELS: Record<AnswerTypeCode, { label: string; description: string }> = {
  YES_NO: {
    label: 'Ya / Tidak (Biner)',
    description: 'Wajib untuk Red Flag dan tanda klinis tegas (Ya = CF 1.0, Tidak = CF 0.0).',
  },
  FREQUENCY: {
    label: 'Frekuensi (Chip Skala)',
    description: 'Untuk gejala berbasis ambang frekuensi (Montreal GERD, WHO Diare, Rome IV).',
  },
  INTENSITY_3: {
    label: 'Intensitas 3 Tingkat',
    description: 'Tidak ada (0.0), Ringan/tidak mengganggu (0.6), Berat/mengganggu aktivitas (1.0).',
  },
  TEMPERATURE: {
    label: 'Rentang Suhu Tubuh',
    description: 'Tidak demam (<37,5 C), terasa panas, 37,5-38,4 C, dan demam tinggi (>=38,5 C).',
  },
  BRISTOL: {
    label: 'Grid Bristol Stool Chart (Tipe 1-7)',
    description: 'Tipe 1-2 keras (CF 1.0 untuk konstipasi), tipe 3-7 (CF 0.0).',
  },
};

export const ANSWER_TYPE_PRESETS: Record<AnswerTypeCode, SymptomOptionDef[]> = {
  YES_NO: [
    { id: 'yes', label: 'Ya', cfUser: 1.0 },
    { id: 'no', label: 'Tidak', cfUser: 0.0 },
  ],
  FREQUENCY: [
    { id: 'freq_0', label: 'Tidak ada / 0 kali', subtitle: 'Tidak mengalami keluhan ini', cfUser: 0.0 },
    { id: 'freq_1', label: 'Sesekali / ringan', subtitle: 'Terjadi sesekali dalam seminggu', cfUser: 0.6 },
    { id: 'freq_2', label: 'Sering / berulang', subtitle: 'Memenuhi ambang klinis utama', cfUser: 1.0 },
  ],
  INTENSITY_3: [
    { id: 'int_0', label: 'Tidak ada', cfUser: 0.0 },
    { id: 'int_1', label: 'Ada, tidak mengganggu aktivitas', subtitle: 'Keluhan ringan', cfUser: 0.6 },
    { id: 'int_2', label: 'Mengganggu aktivitas', subtitle: 'Terasa jelas atau mengganggu tidur/kerja', cfUser: 1.0 },
  ],
  TEMPERATURE: [
    { id: 'normal', label: 'Tidak demam (< 37,5 C)', cfUser: 0.0 },
    { id: 'felt_hot', label: 'Badan terasa panas', subtitle: 'Belum diukur dengan termometer', cfUser: 1.0 },
    { id: 'fever_mid', label: '37,5 - 38,4 C', subtitle: 'Demam ringan-sedang', cfUser: 1.0 },
    { id: 'fever_high', label: '>= 38,5 C', subtitle: 'Demam tinggi', cfUser: 1.0, isHighFever: true },
  ],
  BRISTOL: [
    { id: 'bristol_1', label: 'Tipe 1', subtitle: 'Butiran keras terpisah seperti kacang (sulit keluar)', cfUser: 1.0 },
    { id: 'bristol_2', label: 'Tipe 2', subtitle: 'Berbentuk sosis tetapi menggumpal & keras', cfUser: 1.0 },
    { id: 'bristol_3', label: 'Tipe 3', subtitle: 'Seperti sosis dengan retakan di permukaan (normal)', cfUser: 0.0 },
    { id: 'bristol_4', label: 'Tipe 4', subtitle: 'Halus, lunak, seperti sosis/ular (normal ideal)', cfUser: 0.0 },
    { id: 'bristol_5', label: 'Tipe 5', subtitle: 'Potongan lunak bertepi jelas (mudah keluar)', cfUser: 0.0 },
    { id: 'bristol_6', label: 'Tipe 6', subtitle: 'Lembek/bubur dengan tepi tidak beraturan', cfUser: 0.0 },
    { id: 'bristol_7', label: 'Tipe 7', subtitle: 'Cair sepenuhnya tanpa bagian padat', cfUser: 0.0 },
  ],
};

export interface SymptomMethodDefaults {
  answerType: AnswerTypeCode;
  promptHint?: string;
  options: SymptomOptionDef[];
  questionsByPathway?: Record<string, string>;
  femaleReproductiveOnly?: boolean;
}

/** Pemetaan lengkap K5/K13 yang aktif di aplikasi Android Screna saat ini. */
export const MOBILE_SYMPTOM_K5_DEFAULTS: Record<string, SymptomMethodDefaults> = {
  G01: {
    answerType: 'FREQUENCY',
    promptHint: 'Berapa hari dalam 7 hari terakhir Anda merasakan panas/terbakar di dada?',
    options: [
      { id: 'g01_0', label: 'Tidak ada (0 hari)', cfUser: 0.0 },
      { id: 'g01_1', label: '1 hari dalam seminggu', subtitle: 'Ringan / sesekali', cfUser: 0.6 },
      { id: 'g01_2_plus', label: '2 hari atau lebih dalam seminggu', subtitle: 'Sering (ambang Montreal GERD)', cfUser: 1.0 },
    ],
    questionsByPathway: {
      ABDOMINAL_PAIN: 'Apakah nyeri ulu hati Anda juga disertai rasa panas/terbakar naik ke dada (heartburn)?',
    },
  },
  G02: {
    answerType: 'YES_NO',
    options: ANSWER_TYPE_PRESETS.YES_NO,
    questionsByPathway: {
      CHEST_EPIGASTRIC:
        'Apakah terasa cairan asam/pahit naik ke tenggorokan atau mulut, atau keluhan memburuk saat berbaring dan setelah makan?',
    },
  },
  G03: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO },
  G04: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO },
  G05: {
    answerType: 'INTENSITY_3',
    options: [
      { id: 'g05_0', label: 'Tidak ada', cfUser: 0.0 },
      { id: 'g05_1', label: 'Ada, tidak mengganggu aktivitas', subtitle: 'Nyeri ringan / masih bisa beraktivitas', cfUser: 0.6 },
      { id: 'g05_2', label: 'Mengganggu aktivitas', subtitle: 'Nyeri perih terasa jelas atau mengganggu tidur/kerja', cfUser: 1.0 },
    ],
  },
  G06: {
    answerType: 'INTENSITY_3',
    options: [
      { id: 'g06_0', label: 'Tidak ada', cfUser: 0.0 },
      { id: 'g06_1', label: 'Ringan', subtitle: 'Masih bisa makan dan minum seperti biasa', cfUser: 0.6 },
      { id: 'g06_2', label: 'Berat / mengganggu', subtitle: 'Asupan makan/minum berkurang signifikan atau sangat tidak nyaman', cfUser: 1.0 },
    ],
    questionsByPathway: {
      CHEST_EPIGASTRIC: 'Apakah keluhan di dada/ulu hati disertai mual, perut kembung/begah, atau cepat kenyang saat makan?',
      DIARRHEA: 'Apakah diarenya disertai rasa mual atau ingin muntah?',
      ABDOMINAL_PAIN: 'Apakah nyeri perutnya disertai mual, muntah ringan, atau nafsu makan hilang drastis?',
    },
  },
  G07: {
    answerType: 'INTENSITY_3',
    options: [
      { id: 'g07_0', label: 'Tidak ada', cfUser: 0.0 },
      { id: 'g07_1', label: 'Ada, tidak mengganggu', subtitle: 'Sedikit kembung/begah', cfUser: 0.6 },
      { id: 'g07_2', label: 'Mengganggu aktivitas', subtitle: 'Begah/cepat kenyang yang sangat mengganggu', cfUser: 1.0 },
    ],
  },
  G08: {
    answerType: 'INTENSITY_3',
    options: [
      { id: 'g08_0', label: 'Normal', cfUser: 0.0 },
      { id: 'g08_1', label: 'Sedikit menurun', subtitle: 'Masih bisa makan meski porsi berkurang', cfUser: 0.6 },
      { id: 'g08_2', label: 'Sangat menurun', subtitle: 'Hampir tidak ada selera makan', cfUser: 1.0 },
    ],
  },
  G09: {
    answerType: 'FREQUENCY',
    promptHint: 'Berapa kali BAB cair/lembek (Bristol tipe 6-7) dalam 24 jam terakhir?',
    options: [
      { id: 'g09_0_2', label: '0-2 kali dalam 24 jam', subtitle: 'Di bawah ambang diare WHO', cfUser: 0.0 },
      { id: 'g09_3_5', label: '3-5 kali dalam 24 jam', subtitle: 'Memenuhi kriteria diare akut', cfUser: 1.0 },
      { id: 'g09_6', label: '>= 6 kali dalam 24 jam', subtitle: 'Diare sering', cfUser: 1.0 },
    ],
  },
  G10: {
    answerType: 'INTENSITY_3',
    options: [
      { id: 'g10_0', label: 'Tidak ada', cfUser: 0.0 },
      { id: 'g10_1', label: 'Ada, tidak mengganggu', subtitle: 'Mulas ringan hilang timbul', cfUser: 0.6 },
      { id: 'g10_2', label: 'Mengganggu aktivitas', subtitle: 'Kram/mulas terasa kuat', cfUser: 1.0 },
    ],
    questionsByPathway: {
      DIARRHEA: 'Apakah diarenya disertai perut kram/mulas melilit atau rasa mual?',
    },
  },
  G11: {
    answerType: 'TEMPERATURE',
    options: ANSWER_TYPE_PRESETS.TEMPERATURE,
    questionsByPathway: {
      DIARRHEA: 'Apakah diarenya disertai demam (suhu tubuh >= 37,5 C atau badan terasa panas/menggigil)?',
      ABDOMINAL_PAIN: 'Apakah nyeri perutnya disertai demam (suhu tubuh >= 37,5 C atau badan terasa panas/menggigil)?',
    },
  },
  G12: {
    answerType: 'FREQUENCY',
    promptHint: 'Berapa kali Anda buang air besar dalam 7 hari terakhir?',
    options: [
      { id: 'g12_lt3', label: 'Kurang dari 3 kali (< 3/minggu)', subtitle: 'Jarang BAB (kriteria Rome IV)', cfUser: 1.0 },
      { id: 'g12_3_6', label: '3-6 kali seminggu', subtitle: 'Frekuensi normal', cfUser: 0.0 },
      { id: 'g12_ge7', label: '>= 7 kali seminggu', subtitle: 'Setiap hari / normal', cfUser: 0.0 },
    ],
  },
  G13: {
    answerType: 'BRISTOL',
    options: ANSWER_TYPE_PRESETS.BRISTOL,
  },
  G14: {
    answerType: 'YES_NO',
    options: ANSWER_TYPE_PRESETS.YES_NO,
    questionsByPathway: {
      CONSTIPATION: 'Apakah Anda harus mengejan kuat, merasa BAB tidak tuntas, atau perut terasa penuh/begah?',
    },
  },
  G15: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO },
  G16: {
    answerType: 'YES_NO',
    options: ANSWER_TYPE_PRESETS.YES_NO,
    questionsByPathway: {
      CHEST_EPIGASTRIC:
        'Sebagai pemeriksaan keselamatan, apakah Anda juga merasakan nyeri di perut kanan bawah yang makin tajam saat berjalan, batuk, atau ditekan?',
      DIARRHEA: 'Selain diare, apakah ada nyeri di perut kanan bawah yang makin tajam saat berjalan, batuk, atau ditekan?',
    },
  },
  G17: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO },
  G18: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO },
  G19: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO },
  G20: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO },
  G21: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO },
  G22: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO, femaleReproductiveOnly: true },
  G23: { answerType: 'YES_NO', options: ANSWER_TYPE_PRESETS.YES_NO },
};

/** 3 tanda bahaya tambahan yang aktif di Android (K10/K13) untuk disinkronkan ke draf KB. */
export const MOBILE_SUPPLEMENTAL_SYMPTOMS: SymptomInfo[] = [
  {
    code: 'G21',
    question:
      'Apakah Anda mengalami nyeri dada berat seperti ditekan/diremas yang menjalar ke lengan, bahu, leher, rahang, atau punggung, atau disertai sesak napas dan keringat dingin?',
    label: 'Nyeri dada berat / curiga kardiak',
    explanation:
      'Nyeri ulu hati atau dada bisa menyerupai asam lambung, tetapi nyeri seperti ditekan disertai sesak atau keringat dingin merupakan tanda bahaya jantung yang harus segera ditangani di IGD.',
    isRedFlag: true,
    painRegion: 'chest',
    complaintCategories: ['RED_FLAG'],
    answerType: 'YES_NO',
    options: ANSWER_TYPE_PRESETS.YES_NO,
  },
  {
    code: 'G22',
    question:
      'Apakah Anda mengalami nyeri perut bagian bawah yang hebat disertai telat haid/kemungkinan hamil atau perdarahan dari jalan lahir?',
    label: 'Nyeri perut bawah hebat + curiga hamil/perdarahan (obstetri)',
    explanation:
      'Pada perempuan usia reproduktif (12-50 tahun), nyeri perut bawah hebat disertai telat haid atau perdarahan dapat menandakan kegawatdaruratan kandungan yang membutuhkan penanganan IGD segera.',
    isRedFlag: true,
    painRegion: 'lower_abdomen',
    complaintCategories: ['RED_FLAG'],
    answerType: 'YES_NO',
    options: ANSWER_TYPE_PRESETS.YES_NO,
    femaleReproductiveOnly: true,
  },
  {
    code: 'G23',
    question:
      'Setelah makan, minum, atau minum obat, apakah muncul bengkak pada bibir/lidah/wajah, biduran atau gatal di banyak bagian tubuh, sesak atau napas berbunyi, suara serak, atau pusing seperti mau pingsan?',
    label: 'Reaksi alergi berat (anafilaksis)',
    explanation:
      'Gejala saluran cerna setelah paparan makanan/obat yang disertai bengkak bibir/lidah, biduran luas, sesak napas, atau pusing berat dapat merupakan reaksi alergi berat (anafilaksis) yang mengancam jiwa.',
    isRedFlag: true,
    painRegion: null,
    complaintCategories: ['RED_FLAG'],
    answerType: 'YES_NO',
    options: ANSWER_TYPE_PRESETS.YES_NO,
  },
];

/** 4 jalur skrining adaptif K13 persis seperti di ScreeningPathwayCatalog.kt Android. */
export const MOBILE_DEFAULT_PATHWAYS: PathwayDefinition[] = [
  {
    code: 'CHEST_EPIGASTRIC',
    label: 'Dada / Ulu Hati',
    redFlagPriorityOrder: ['G21', 'G17', 'G18', 'G19', 'G20', 'G23', 'G22'],
    durationChips: [
      { label: '< 7 hari', value: 3 },
      { label: '7-13 hari', value: 10 },
      { label: '>= 14 hari', value: 14 },
    ],
    riskItemCodes: ['F03_UPPER', 'F04_NSAID', 'E10'],
    steps: [
      { symptomCode: 'G01', showIf: null, isCrossSafety: false },
      { symptomCode: 'G02', showIf: { symptomCode: 'G01', minCf: 0.2 }, isCrossSafety: false },
      { symptomCode: 'G05', showIf: null, isCrossSafety: false },
      { symptomCode: 'G06', showIf: null, isCrossSafety: false },
      { symptomCode: 'G16', showIf: null, isCrossSafety: true },
      { symptomCode: 'G15', showIf: { symptomCode: 'G16', minCf: 0.2 }, isCrossSafety: true },
    ],
  },
  {
    code: 'DIARRHEA',
    label: 'BAB Cair / Diare',
    redFlagPriorityOrder: ['G19', 'G18', 'G17', 'G20', 'G21', 'G23', 'G22'],
    durationChips: [
      { label: '< 3 hari', value: 1 },
      { label: '3-6 hari', value: 4 },
      { label: '>= 7 hari', value: 7 },
    ],
    riskItemCodes: ['E05', 'E02', 'F03_DIARRHEA', 'E10'],
    steps: [
      { symptomCode: 'G09', showIf: null, isCrossSafety: false },
      { symptomCode: 'G11', showIf: null, isCrossSafety: false },
      { symptomCode: 'G10', showIf: { symptomCode: 'G09', minCf: 0.2 }, isCrossSafety: false },
      { symptomCode: 'G16', showIf: null, isCrossSafety: true },
      { symptomCode: 'G15', showIf: { symptomCode: 'G16', minCf: 0.2 }, isCrossSafety: true },
    ],
  },
  {
    code: 'CONSTIPATION',
    label: 'Sulit BAB / Sembelit',
    redFlagPriorityOrder: ['G20', 'G18', 'G17', 'G19', 'G21', 'G23', 'G22'],
    durationChips: [
      { label: '< 7 hari', value: 3 },
      { label: '7-20 hari', value: 14 },
      { label: '>= 21 hari', value: 21 },
    ],
    riskItemCodes: ['F03_CONSTIPATION_CHANGE', 'F03_CONSTIPATION_PALLOR', 'E08'],
    steps: [
      { symptomCode: 'G13', showIf: null, isCrossSafety: false },
      { symptomCode: 'G12', showIf: null, isCrossSafety: false },
      { symptomCode: 'G14', showIf: null, isCrossSafety: false },
    ],
  },
  {
    code: 'ABDOMINAL_PAIN',
    label: 'Nyeri Perut',
    redFlagPriorityOrder: ['G20', 'G22', 'G17', 'G18', 'G19', 'G21', 'G23'],
    durationChips: [
      { label: '< 24 jam', value: 0 },
      { label: '1-2 hari', value: 2 },
      { label: '>= 3 hari', value: 3 },
    ],
    riskItemCodes: ['F03_ABDOMEN', 'F04_NSAID', 'E10'],
    steps: [
      { symptomCode: 'G16', showIf: null, isCrossSafety: false },
      { symptomCode: 'G15', showIf: { symptomCode: 'G16', minCf: 0.2, painLocations: ['RLQ', 'UMBILICAL'] }, isCrossSafety: false },
      { symptomCode: 'G11', showIf: null, isCrossSafety: false },
      { symptomCode: 'G06', showIf: null, isCrossSafety: false },
      { symptomCode: 'G05', showIf: { symptomCode: 'G16', minCf: 0.2, whenNegative: true, painLocations: ['EPIGASTRIC'] }, isCrossSafety: false },
      { symptomCode: 'G01', showIf: { symptomCode: 'G16', minCf: 0.2, whenNegative: true, painLocations: ['EPIGASTRIC'] }, isCrossSafety: false },
    ],
  },
];

export interface RiskItemCatalogDef {
  id: string;
  bucket: 'ALARM_F03' | 'DRUG_RISK_F04' | 'TRIGGER_E';
  title: string;
  description: string;
  triggerCode?: string;
}

/** Katalog faktor risiko penentu tingkat penanganan di langkah akhir (selaras dengan Android ScreeningPathwayCatalog.kt). */
export const RISK_ITEM_CATALOG: RiskItemCatalogDef[] = [
  {
    id: 'F03_UPPER',
    bucket: 'ALARM_F03',
    title: 'Sulit/nyeri menelan, berat badan turun tanpa sebab, atau muntah berulang',
    description: 'Tanda waspada saluran cerna atas yang memerlukan evaluasi dokter.',
  },
  {
    id: 'F04_NSAID',
    bucket: 'DRUG_RISK_F04',
    title: 'Rutin minum obat antinyeri (NSAID) atau nyeri ulu hati tembus ke punggung',
    description: 'Ibuprofen, asam mefenamat, diklofenak, atau aspirin rutin meningkatkan risiko iritasi lambung.',
  },
  {
    id: 'F03_DIARRHEA',
    bucket: 'ALARM_F03',
    title: 'Muntah terus-menerus atau berat badan turun tanpa sebab jelas',
    description: 'Mempersulit penggantian cairan dan memerlukan pemeriksaan dokter.',
  },
  {
    id: 'F03_CONSTIPATION_CHANGE',
    bucket: 'ALARM_F03',
    title: 'Perubahan pola BAB mendadak (terutama usia >= 50 tahun) atau berat badan turun',
    description: 'Tanda waspada saluran cerna bawah yang perlu diperiksa dokter.',
  },
  {
    id: 'F03_CONSTIPATION_PALLOR',
    bucket: 'ALARM_F03',
    title: 'Sangat pucat, lemas ekstrem, atau muntah berulang',
    description: 'Perlu evaluasi medis untuk menyingkirkan anemia atau gangguan saluran cerna.',
  },
  {
    id: 'F03_ABDOMEN',
    bucket: 'ALARM_F03',
    title: 'Berat badan turun tanpa sebab, muntah berulang, atau sangat pucat/lemas',
    description: 'Tanda waspada yang memerlukan evaluasi dokter lebih lanjut.',
  },
  {
    id: 'E05',
    bucket: 'TRIGGER_E',
    title: 'Minum antibiotik dalam 3 bulan terakhir',
    description: 'Diare setelah antibiotik berisiko infeksi khusus dan perlu diperiksa dokter.',
    triggerCode: 'E05',
  },
  {
    id: 'E02',
    bucket: 'TRIGGER_E',
    title: 'Orang lain yang makan makanan sama juga mengalami diare/mual',
    description: 'Mengarah pada dugaan keracunan makanan bersama.',
    triggerCode: 'E02',
  },
  {
    id: 'E08',
    bucket: 'TRIGGER_E',
    title: 'Muncul setelah mulai obat/suplemen baru (zat besi, kalsium, antinyeri)',
    description: 'Dicatat sebagai bahan konsultasi dokter atau apoteker.',
    triggerCode: 'E08',
  },
  {
    id: 'E10',
    bucket: 'TRIGGER_E',
    title: 'Muncul setelah makanan pemicu alergi atau makanan yang tidak cocok',
    description: 'Misalnya susu, seafood, kacang, telur, gandum, atau makanan tertentu.',
    triggerCode: 'E10',
  },
];

/** Bobot CF_pakar bawaan untuk aturan DIAGNOSIS (R03-R12) sesuai K4. */
export const MOBILE_DEFAULT_CF_PAKAR: Record<string, number> = {
  R03: 0.85,
  R04: 0.75,
  R05: 0.75,
  R06: 0.7,
  R07: 0.85,
  R08: 0.75,
  R09: 0.85,
  R10: 0.75,
  R11: 0.9,
  R12: 0.8,
};
