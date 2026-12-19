/** Tiga tingkat triase Healio, sebagai teks tampilan (warna mengikuti token CSS di app.css). */
export type TriageCode = 'T1' | 'T2' | 'T3';

export interface TriageLevel {
  code: TriageCode;
  name: string;
  action: string;
}

export const TRIAGE_LEVELS: TriageLevel[] = [
  { code: 'T1', name: 'Gawat darurat', action: 'Segera ke IGD atau hubungi 119.' },
  { code: 'T2', name: 'Perlu konsultasi dokter', action: 'Periksa ke dokter dalam 24–72 jam.' },
  { code: 'T3', name: 'Perawatan mandiri', action: 'Rawat di rumah dan pantau gejala 24–48 jam.' },
];
