/**
 * Perhitungan Certainty Factor (CF) murni sesuai Keputusan K4 & paritas 1:1
 * dengan CertaintyFactor.kt di aplikasi Android Screna:
 * - Premis AND: min(CF_E1, CF_E2, ...)
 * - Premis OR: max(CF_E1, CF_E2, ...)
 * - Aktivasi aturan dugaan: CF_premis >= 0.2 (ambang MYCIN)
 * - CF satu aturan: CF_aturan = CF_premis * CF_pakar
 * - Kombinasi dua aturan penyakit yang sama: CF_combine = CF1 + CF2 * (1 - CF1)
 *
 * Catatan keselamatan: CF HANYA digunakan untuk peringkat dugaan penyakit.
 * Tanda bahaya (red flag) dan triase bersifat deterministik penuh dan TIDAK memakai CF.
 */

export const CF_THRESHOLD = 0.2;

/** Bobot CF pakar standar sesuai Basis Aturan Klinis Screna (paritas dengan Kotlin). */
export const DEFAULT_EXPERT_CF: Record<string, number> = {
  R03: 0.85,
  R04: 0.75,
  R05: 0.75,
  R06: 0.7,
  R07: 0.85,
  R08: 0.75,
  R08b: 0.6,
  R09: 0.85,
  R10: 0.75,
  R11: 0.9,
  R12: 0.8,
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function combineAnd(values: number[]): number {
  if (values.length === 0) return 0;
  let minVal = values[0];
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] < minVal) minVal = values[i];
  }
  return clamp01(minVal);
}

export function combineOr(values: number[]): number {
  if (values.length === 0) return 0;
  let maxVal = values[0];
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] > maxVal) maxVal = values[i];
  }
  return clamp01(maxVal);
}

export function ruleCf(premiseCf: number, expertCf: number): number {
  const p = clamp01(premiseCf);
  if (p < CF_THRESHOLD) return 0;
  return clamp01(p * clamp01(expertCf));
}

export function combineSequential(cf1: number, cf2: number): number {
  const a = clamp01(cf1);
  const b = clamp01(cf2);
  return clamp01(a + b * (1 - a));
}

export function cfToPercent(cf: number): number {
  return Math.round(clamp01(cf) * 100);
}
