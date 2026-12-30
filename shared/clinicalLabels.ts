import type { KbVersionDetail } from './api';
import type {
  AnswerTypeCode,
  DiseaseInfo,
  KnowledgeBase,
  PathwayDefinition,
  PathwayGate,
  RuleDefinition,
  RuleType,
  SymptomInfo,
  TriageCode,
  TriageInfo,
} from './types';
import {
  ANSWER_TYPE_PRESETS,
  MOBILE_DEFAULT_CF_PAKAR,
  MOBILE_DEFAULT_PATHWAYS,
  MOBILE_SUPPLEMENTAL_SYMPTOMS,
  MOBILE_SYMPTOM_K5_DEFAULTS,
} from './mobileScreeningPreset';

/**
 * Kosakata klinis berbahasa Indonesia yang ramah manusia untuk seluruh UI Playground Pakar.
 * Kode internal (seperti G01, P01, R01, F01, E01, T1) tetap dipakai di API/DB tetapi tidak ditampilkan ke pengguna.
 */

export const TRIAGE_HUMAN_LABEL: Record<TriageCode, string> = {
  T1: 'Gawat Darurat (Segera ke IGD)',
  T2: 'Perlu Konsultasi Dokter',
  T3: 'Perawatan Mandiri & Pemantauan',
};

export const TRIAGE_SHORT_LABEL: Record<string, string> = {
  T1: 'Gawat Darurat',
  T2: 'Konsultasi Dokter',
  T3: 'Perawatan Mandiri',
};

export const RULE_TYPE_HUMAN: Record<RuleType, { title: string; short: string; desc: string }> = {
  RED_FLAG: {
    title: 'Tanda Bahaya Darurat (Langsung ke IGD)',
    short: 'Tanda Bahaya',
    desc: 'Bersifat pasti tanpa skor keyakinan. Jika terpenuhi, pasien selalu diarahkan ke Gawat Darurat.',
  },
  DIAGNOSIS: {
    title: 'Penentuan Dugaan Kondisi',
    short: 'Dugaan Kondisi',
    desc: 'Menentukan peringkat kemungkinan gangguan pencernaan berdasarkan bobot keyakinan pakar dan jawaban pasien.',
  },
  TRIAGE: {
    title: 'Penentuan Tingkat Penanganan',
    short: 'Penanganan',
    desc: 'Menentukan apakah pasien cukup perawatan mandiri, perlu konsultasi dokter, atau harus segera ke IGD.',
  },
  DEFAULT: {
    title: 'Penanganan Bawaan (Cadangan)',
    short: 'Bawaan',
    desc: 'Berlaku bila belum ada kondisi spesifik dan tidak ditemukan tanda bahaya darurat.',
  },
};

export const ANSWER_TYPE_HUMAN: Record<AnswerTypeCode, { label: string; short: string; desc: string }> = {
  YES_NO: {
    label: 'Pilihan Ya / Tidak',
    short: 'Ya / Tidak',
    desc: 'Cocok untuk tanda bahaya darurat atau keluhan yang tegas ada/tidak.',
  },
  FREQUENCY: {
    label: 'Skala Frekuensi',
    short: 'Frekuensi',
    desc: 'Mengukur seberapa sering keluhan muncul dalam rentang hari atau minggu.',
  },
  INTENSITY_3: {
    label: '3 Tingkat Intensitas',
    short: '3 Tingkat',
    desc: 'Tidak ada, ringan (tidak mengganggu aktivitas), atau berat (mengganggu aktivitas).',
  },
  TEMPERATURE: {
    label: 'Rentang Suhu Tubuh',
    short: 'Suhu Tubuh',
    desc: 'Tidak demam, terasa panas, demam ringan-sedang, atau demam tinggi.',
  },
  BRISTOL: {
    label: 'Skala Bentuk Feses (Bristol 1-7)',
    short: 'Bentuk Feses',
    desc: 'Tipe 1-2 menandakan feses keras (sembelit), tipe 3-7 tidak mengarah pada sembelit.',
  },
};

export const PAIN_LOCATION_HUMAN: Record<string, { label: string; hint: string }> = {
  EPIGASTRIC: { label: 'Ulu hati (atas tengah)', hint: 'Tepat di bawah tulang dada' },
  UMBILICAL: { label: 'Sekitar pusar', hint: 'Bagian tengah perut' },
  RLQ: { label: 'Perut kanan bawah', hint: 'Antara pusar dan pinggul kanan' },
  LLQ: { label: 'Perut kiri bawah', hint: 'Antara pusar dan pinggul kiri' },
  DIFFUSE: { label: 'Menyebar / seluruh perut', hint: 'Terasa di beberapa bagian sekaligus' },
};

export const PAIN_REGION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Tidak spesifik / umum' },
  { value: 'chest', label: 'Dada' },
  { value: 'epigastric', label: 'Ulu hati' },
  { value: 'general_abdomen', label: 'Seluruh perut' },
  { value: 'lower_abdomen', label: 'Perut bagian bawah' },
  { value: 'umbilical_to_rlq', label: 'Pusar berpindah ke kanan bawah' },
  { value: 'rlq', label: 'Perut kanan bawah' },
];

export const TRIGGER_HUMAN_LABEL: Record<string, string> = {
  E01: 'Makanan kurang higienis / berisiko',
  E02: 'Orang lain yang makan makanan sama juga sakit',
  E03: 'Minum air kurang bersih / tidak matang',
  E04: 'Baru bepergian ke luar kota atau luar negeri',
  E05: 'Riwayat antibiotik dalam 3 bulan terakhir',
  E06: 'Kebiasaan makan pemicu asam lambung',
  E07: 'Telat makan atau stres berat',
  E08: 'Baru mulai obat/suplemen pemicu sembelit',
  E09: 'Waktu makan atau minum terakhir',
  E10: 'Makanan pemicu alergi / tidak cocok',
  E11: 'Riwayat alergi makanan atau intoleransi',
};

export const CONTEXT_FACT_HUMAN: Record<string, string> = {
  F01: 'Lama keluhan',
  F02: 'Termasuk kelompok rentan (balita, lansia, hamil, atau komorbid)',
  F03: 'Memiliki tanda waspada tambahan',
  F04: 'Rutin memakai obat pereda nyeri tertentu',
  NO_DIAGNOSIS: 'Belum mengarah ke kondisi spesifik',
  NO_RED_FLAG: 'Tidak ditemukan tanda bahaya darurat',
};

export const OPERATOR_HUMAN: Record<string, string> = {
  GTE: 'minimal',
  GT: 'lebih dari',
  LTE: 'paling lama',
  LT: 'kurang dari',
  EQ: 'sama dengan',
  NEQ: 'selain',
};

export const PATHWAY_HUMAN_META: Record<
  'RED_FLAG' | 'CHEST_EPIGASTRIC' | 'DIARRHEA' | 'CONSTIPATION' | 'ABDOMINAL_PAIN',
  { name: string; title: string; badge: string; desc: string }
> = {
  RED_FLAG: {
    name: 'Tanda Bahaya Darurat',
    title: 'Pemeriksaan Tanda Bahaya Darurat',
    badge: 'Wajib Pertama · Langsung ke IGD',
    desc: 'Selalu ditanyakan pertama kali setelah keluhan utama dipilih. Jawaban Ya pada salah satu tanda ini otomatis mengarahkan pasien ke Gawat Darurat tanpa perhitungan skor.',
  },
  CHEST_EPIGASTRIC: {
    name: 'Dada & Ulu Hati',
    title: 'Alur Keluhan Dada dan Ulu Hati',
    badge: 'Berurutan + Syarat Adaptif',
    desc: 'Berfokus pada keluhan refluks asam lambung, nyeri ulu hati, mual atau begah, serta pemeriksaan keselamatan nyeri perut kanan bawah.',
  },
  DIARRHEA: {
    name: 'BAB Cair / Diare',
    title: 'Alur Keluhan BAB Cair atau Diare',
    badge: 'Berurutan + Syarat Adaptif',
    desc: 'Menilai frekuensi BAB cair, suhu tubuh/demam, mulas atau kram, serta pemeriksaan keselamatan nyeri perut kanan bawah.',
  },
  CONSTIPATION: {
    name: 'Sulit BAB / Sembelit',
    title: 'Alur Keluhan Sulit BAB atau Sembelit',
    badge: 'Skala Bentuk Feses + Frekuensi',
    desc: 'Menggunakan skala bentuk feses Bristol, frekuensi buang air besar mingguan, serta keluhan mengejan atau rasa tidak tuntas.',
  },
  ABDOMINAL_PAIN: {
    name: 'Nyeri Perut',
    title: 'Alur Keluhan Nyeri Perut (Peta Lokasi)',
    badge: 'Peta Lokasi Tubuh + Adaptif',
    desc: 'Diawali pilihan lokasi nyeri di peta perut pada aplikasi Android, lalu menyesuaikan pertanyaan antara radang usus buntu dan keluhan perut atas.',
  },
};

export function triggerHumanLabel(code: string): string {
  const clean = code.trim().toUpperCase();
  return TRIGGER_HUMAN_LABEL[clean] ?? 'Faktor pemicu terkait';
}

export function triageHumanLabel(code: string): string {
  const clean = code.trim().toUpperCase();
  return TRIAGE_SHORT_LABEL[clean] ?? clean;
}

export function painLocationHumanLabel(code: string): string {
  const clean = code.trim().toUpperCase();
  return PAIN_LOCATION_HUMAN[clean]?.label ?? code;
}

export function resolveAnswerTypeCode(s: SymptomInfo): AnswerTypeCode {
  if (s.isRedFlag) return 'YES_NO';
  const raw = (s.answerType ?? MOBILE_SYMPTOM_K5_DEFAULTS[s.code]?.answerType ?? 'YES_NO').toUpperCase();
  if (raw === 'FREQUENCY' || raw === 'INTENSITY_3' || raw === 'TEMPERATURE' || raw === 'BRISTOL') return raw;
  return 'YES_NO';
}

/**
 * Menggabungkan detail versi dari server dengan bank pertanyaan lengkap Mobile saat versi masih v1 lama,
 * sehingga tampilan Playground Pakar selalu 100% selaras dengan aplikasi Android sejak detik pertama dibuka.
 */
export function hydrateEffectiveKb(detail: KbVersionDetail): {
  kb: KnowledgeBase;
  needsPresetSync: boolean;
} {
  const existingCodes = new Set(detail.symptoms.map((s) => s.code));
  const missingSup =
    !existingCodes.has('G21') || !existingCodes.has('G22') || !existingCodes.has('G23');
  const missingPathways = !detail.pathways || detail.pathways.length < 4;
  const missingAnswerTypes = detail.symptoms.some((s) => !s.isRedFlag && !s.answerType);
  const needsPresetSync = missingSup || missingPathways || missingAnswerTypes;

  const hydratedSymptoms: SymptomInfo[] = detail.symptoms.map((s) => {
    const preset = MOBILE_SYMPTOM_K5_DEFAULTS[s.code];
    const answerType = s.isRedFlag ? 'YES_NO' : (s.answerType ?? preset?.answerType ?? 'YES_NO');
    const options =
      Array.isArray(s.options) && s.options.length > 0
        ? s.options
        : (preset?.options ?? ANSWER_TYPE_PRESETS[answerType as AnswerTypeCode] ?? ANSWER_TYPE_PRESETS.YES_NO);
    const questionsByPathway =
      s.questionsByPathway && Object.keys(s.questionsByPathway).length > 0
        ? s.questionsByPathway
        : preset?.questionsByPathway;
    return {
      ...s,
      answerType,
      promptHint: s.promptHint ?? preset?.promptHint,
      options: options.map((o) => ({ ...o })),
      ...(questionsByPathway ? { questionsByPathway: { ...questionsByPathway } } : {}),
      ...(s.femaleReproductiveOnly || preset?.femaleReproductiveOnly ? { femaleReproductiveOnly: true } : {}),
    };
  });

  for (const sup of MOBILE_SUPPLEMENTAL_SYMPTOMS) {
    if (!existingCodes.has(sup.code)) {
      hydratedSymptoms.push({
        ...sup,
        options: (sup.options ?? ANSWER_TYPE_PRESETS.YES_NO).map((o) => ({ ...o })),
      });
    }
  }

  const pathways: PathwayDefinition[] =
    detail.pathways && detail.pathways.length > 0
      ? detail.pathways.map((p) => ({
          ...p,
          durationChips: p.durationChips?.map((c) => ({ ...c })),
          riskItemCodes: p.riskItemCodes ? [...p.riskItemCodes] : undefined,
          steps: p.steps?.map((st) => ({
            ...st,
            showIf: st.showIf
              ? {
                  ...st.showIf,
                  painLocations: st.showIf.painLocations ? [...st.showIf.painLocations] : undefined,
                }
              : null,
          })),
        }))
      : MOBILE_DEFAULT_PATHWAYS.map((p) => ({
          ...p,
          durationChips: p.durationChips?.map((c) => ({ ...c })),
          riskItemCodes: p.riskItemCodes ? [...p.riskItemCodes] : undefined,
          steps: p.steps?.map((st) => ({
            ...st,
            showIf: st.showIf
              ? {
                  ...st.showIf,
                  painLocations: st.showIf.painLocations ? [...st.showIf.painLocations] : undefined,
                }
              : null,
          })),
        }));

  const hydratedRules: RuleDefinition[] = detail.rules.map((r) => ({
    ...r,
    ...(r.type === 'DIAGNOSIS' && (r.cfPakar === undefined || r.cfPakar === null)
      ? { cfPakar: MOBILE_DEFAULT_CF_PAKAR[r.code] ?? 0.75 }
      : {}),
  }));

  return {
    needsPresetSync,
    kb: {
      version: detail.meta.versi,
      status: detail.meta.status,
      updatedAt: detail.meta.updatedAt,
      disclaimer: detail.disclaimer,
      contextFacts: detail.contextFacts,
      triageLevels: detail.triageLevels,
      diseases: detail.diseases,
      symptoms: hydratedSymptoms,
      rules: hydratedRules,
      pathways,
      educationGuides: detail.educationGuides,
    },
  };
}

export interface HumanLookup {
  symptomLabel: Map<string, string>;
  diseaseLabel: Map<string, string>;
  triageLabel: Map<string, string>;
}

export function buildHumanLookup(
  symptoms: SymptomInfo[],
  diseases: DiseaseInfo[],
  triageLevels: TriageInfo[]
): HumanLookup {
  return {
    symptomLabel: new Map(symptoms.map((s) => [s.code, s.label])),
    diseaseLabel: new Map(diseases.map((d) => [d.code, d.name])),
    triageLabel: new Map(triageLevels.map((t) => [t.code, t.name])),
  };
}

export function factHumanName(factCode: string, lookup: HumanLookup): string {
  const code = factCode.trim().toUpperCase();
  if (CONTEXT_FACT_HUMAN[code]) return CONTEXT_FACT_HUMAN[code];
  if (lookup.symptomLabel.has(code)) return lookup.symptomLabel.get(code)!;
  if (lookup.diseaseLabel.has(code)) return `Dugaan ${lookup.diseaseLabel.get(code)!}`;
  if (lookup.triageLabel.has(code)) return lookup.triageLabel.get(code)!;
  if (TRIGGER_HUMAN_LABEL[code]) return TRIGGER_HUMAN_LABEL[code];
  return 'Faktor klinis terkait';
}

export function formatRuleSentence(
  premises: RuleDefinition['premises'],
  lookup: HumanLookup
): string {
  if (!premises || premises.length === 0) return 'Belum ada syarat yang diatur';
  const groups = new Map<number, RuleDefinition['premises']>();
  for (const p of premises) {
    const g = p.clauseGroup || 1;
    groups.set(g, [...(groups.get(g) ?? []), p]);
  }
  const groupTexts = [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, list]) => {
      const clauses = list.map((p) => {
        const code = p.factCode.trim().toUpperCase();
        const op = (p.operator || 'EQ').toUpperCase();
        const val = String(p.value).trim().toLowerCase();
        const name = factHumanName(code, lookup);
        if (code === 'F01') {
          const opWord = OPERATOR_HUMAN[op] ?? 'sama dengan';
          return `lama keluhan ${opWord} ${p.value} hari`;
        }
        if (code === 'NO_DIAGNOSIS' || code === 'NO_RED_FLAG') {
          return val === 'true' ? name.toLowerCase() : `tidak memenuhi "${name.toLowerCase()}"`;
        }
        const isNegated = (op === 'EQ' && val === 'false') || (op === 'NEQ' && val === 'true');
        if (isNegated) return `tidak mengalami ${name}`;
        return name;
      });
      const joined = clauses.join(' atau ');
      return clauses.length > 1 && groups.size > 1 ? `(${joined})` : joined;
    });
  return groupTexts.join(' dan ');
}

export function formatConclusionHuman(rule: RuleDefinition, lookup: HumanLookup): string {
  if (lookup.diseaseLabel.has(rule.conclusion)) {
    return `Mengarah ke ${lookup.diseaseLabel.get(rule.conclusion)!}`;
  }
  if (lookup.triageLabel.has(rule.conclusion)) {
    return `Arahkan ke ${lookup.triageLabel.get(rule.conclusion)!}`;
  }
  return rule.conclusionLabel || 'Hasil penanganan';
}

export function formatGateSentence(gate: PathwayGate | null | undefined, symptomLabels: Map<string, string>): string {
  if (!gate) return 'Selalu ditanyakan';
  const symName = gate.symptomCode ? (symptomLabels.get(gate.symptomCode) ?? 'gejala sebelumnya') : null;
  const locNames = (gate.painLocations ?? [])
    .map((l) => PAIN_LOCATION_HUMAN[l.toUpperCase()]?.label ?? l)
    .filter(Boolean);

  if (symName && locNames.length > 0) {
    if (gate.whenNegative) {
      return `Tampil bila lokasi nyeri di ${locNames.join(' / ')} dan "${symName}" tidak dialami`;
    }
    return `Tampil bila lokasi nyeri di ${locNames.join(' / ')} atau "${symName}" dialami`;
  }
  if (symName) {
    if (gate.whenNegative) return `Tampil bila "${symName}" tidak dialami`;
    const pct = Math.round((gate.minCf ?? 0.2) * 100);
    return pct > 20 ? `Tampil bila "${symName}" (keyakinan minimal ${pct}%)` : `Tampil bila "${symName}" dialami`;
  }
  if (locNames.length > 0) {
    return `Hanya untuk lokasi nyeri: ${locNames.join(' / ')}`;
  }
  return 'Selalu ditanyakan';
}

/** Menghasilkan kode internal baru yang unik untuk gejala (G24+) tanpa mengharuskan dokter menghafalnya. */
export function generateNextSymptomCode(existing: SymptomInfo[]): string {
  const nums = existing
    .map((s) => Number(s.code.replace(/\D/g, '')))
    .filter((n) => Number.isFinite(n));
  const max = nums.length > 0 ? Math.max(...nums) : 23;
  return `G${String(max + 1).padStart(2, '0')}`;
}

/** Menghasilkan kode internal unik untuk panduan edukasi (EDU01+). */
export function generateNextGuideCode(existingCodes: string[]): string {
  const nums = existingCodes
    .map((c) => Number(c.replace(/\D/g, '')))
    .filter((n) => Number.isFinite(n));
  const max = nums.length > 0 ? Math.max(...nums) : 0;
  return `EDU${String(max + 1).padStart(2, '0')}`;
}

/** Menerjemahkan nama gejala mentah pada catatan dokter/jejak menjadi label bersih tanpa kode aturan. */
export function cleanTechnicalCodes(text: string): string {
  return text
    .replace(/\b(T1)\b/g, 'Gawat Darurat')
    .replace(/\b(T2)\b/g, 'Konsultasi Dokter')
    .replace(/\b(T3)\b/g, 'Perawatan Mandiri')
    .replace(/\s*\(K\d+\)/gi, '')
    .replace(/\s*\(R\d+[a-z]?\)/gi, '')
    .trim();
}
