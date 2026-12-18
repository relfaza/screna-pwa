import type { KnowledgeBase, SymptomInfo } from './types';

export type ComplaintCategoryCode =
  | 'CHEST_EPIGASTRIC'
  | 'DIARRHEA'
  | 'CONSTIPATION'
  | 'ABDOMINAL_PAIN';

export interface ComplaintCategory {
  code: ComplaintCategoryCode;
  label: string;
  hint: string;
  icon: string;
}

/** Kategori keluhan utama (pintu masuk skrining). Urutan = urutan tampil. */
export const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  {
    code: 'CHEST_EPIGASTRIC',
    label: 'Dada / Ulu Hati',
    hint: 'Panas di dada, perih ulu hati, mual, kembung',
    icon: '🔥',
  },
  {
    code: 'DIARRHEA',
    label: 'BAB Cair / Diare',
    hint: 'BAB cair berulang, mulas, demam',
    icon: '💧',
  },
  {
    code: 'CONSTIPATION',
    label: 'Sulit BAB / Sembelit',
    hint: 'BAB jarang, feses keras, tidak tuntas',
    icon: '⏳',
  },
  {
    code: 'ABDOMINAL_PAIN',
    label: 'Nyeri Perut',
    hint: 'Nyeri perut, nyeri kanan bawah, demam',
    icon: '⚡',
  },
];

export const RED_FLAG_SYMPTOM_CODES = ['G17', 'G18', 'G19', 'G20'] as const;

export function complaintLabel(code: string | null | undefined): string {
  return COMPLAINT_CATEGORIES.find((c) => c.code === code)?.label ?? 'Keluhan Pencernaan';
}

/** Gejala tanda bahaya ditanyakan paling awal, apa pun keluhan utamanya. */
export function redFlagQuestions(kb: KnowledgeBase): SymptomInfo[] {
  return RED_FLAG_SYMPTOM_CODES.map((c) => kb.symptoms.find((s) => s.code === c)).filter(
    (s): s is SymptomInfo => Boolean(s)
  );
}

/** Pertanyaan gejala non-red-flag yang relevan dengan keluhan utama, urut kode. */
export function symptomQuestionsFor(kb: KnowledgeBase, category: string): SymptomInfo[] {
  return kb.symptoms
    .filter((s) => !s.isRedFlag && s.complaintCategories.includes(category))
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** Usia < 5 atau ≥ 60 tahun termasuk kelompok rentan (F02). */
export function isVulnerableByAge(birthYear: number | null | undefined, now = new Date()): boolean {
  if (!birthYear) return false;
  const age = now.getFullYear() - birthYear;
  return age < 5 || age >= 60;
}
