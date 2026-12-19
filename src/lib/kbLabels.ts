import { COMPLAINT_CATEGORIES } from '../../shared/complaints';

export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  COMPLAINT_CATEGORIES.map((c) => [c.code, c.label])
);
CATEGORY_LABEL.RED_FLAG = 'Tanda bahaya';

export const PAIN_REGION_LABEL: Record<string, string> = {
  chest: 'Dada',
  epigastric: 'Ulu hati',
  general_abdomen: 'Perut (menyeluruh)',
  lower_abdomen: 'Perut bawah',
  umbilical_to_rlq: 'Pusar ke kanan bawah',
  rlq: 'Kanan bawah',
};

export const RULE_TYPE_LABEL: Record<string, string> = {
  RED_FLAG: 'Tanda bahaya',
  DIAGNOSIS: 'Dugaan penyakit',
  TRIAGE: 'Triase',
  DEFAULT: 'Cadangan',
};

export const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Draf',
  VALIDATED: 'Tervalidasi',
  PUBLISHED: 'Terbit',
  ARCHIVED: 'Arsip',
};
