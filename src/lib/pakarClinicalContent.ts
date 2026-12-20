import type { TriageCode } from '../../shared/types';
import { api } from './api';

export type ClinicalDraftStatus = 'Draf' | 'Tervalidasi';

export interface ClinicalRuleCondition {
  id: string;
  parameter: string;
  tipe: 'gejala' | 'durasi';
  operator: string;
  nilai: string;
}

export interface PakarClinicalDraft {
  code: string;
  name: string;
  draftVersion: string;
  releaseVersion: string;
  status: ClinicalDraftStatus;
  activeRulesCount: number;
  conditions: ClinicalRuleCondition[];
  conclusionDisease: string;
  conclusionTriage: TriageCode;
  durationThresholdDays: number;
  symptomQuestion: string;
  selfCareEducation: string;
  updatedAt: string;
}

export interface ClinicalDraftPayload {
  conditions: ClinicalRuleCondition[];
  conclusionDisease: string;
  conclusionTriage: TriageCode;
  durationThresholdDays: number;
  symptomQuestion: string;
  selfCareEducation: string;
}

export interface ParameterOption {
  label: string;
  tipe: 'gejala' | 'durasi';
}

export const PARAMETER_OPTIONS: ParameterOption[] = [
  { label: 'Rasa terbakar di dada (Heartburn)', tipe: 'gejala' },
  { label: 'Regurgitasi asam lambung', tipe: 'gejala' },
  { label: 'Nyeri atau perih di ulu hati', tipe: 'gejala' },
  { label: 'Mual atau muntah', tipe: 'gejala' },
  { label: 'BAB cair > 3 kali sehari', tipe: 'gejala' },
  { label: 'Frekuensi BAB < 3 kali/minggu', tipe: 'gejala' },
  { label: 'Nyeri pindah ke perut kanan bawah', tipe: 'gejala' },
  { label: 'Demam tinggi (≥ 38°C)', tipe: 'gejala' },
  { label: 'Disfagia / sulit menelan', tipe: 'gejala' },
  { label: 'Muntah darah / BAB hitam', tipe: 'gejala' },
  { label: 'Durasi keluhan (hari)', tipe: 'durasi' },
];

export const DURATION_OPERATORS = [
  { value: 'GT', label: '> (Lebih dari)' },
  { value: 'GTE', label: '≥ (Minimal)' },
  { value: 'LTE', label: '≤ (Maksimal)' },
  { value: 'LT', label: '< (Kurang dari)' },
  { value: 'EQ', label: '= (Sama dengan)' },
];

export const DISEASE_OPTIONS = [
  { code: 'P01', label: 'GERD (Refluks Gastroesofageal)' },
  { code: 'P02', label: 'Gastritis / Dispepsia' },
  { code: 'P03', label: 'Diare Akut' },
  { code: 'P04', label: 'Konstipasi' },
  { code: 'P05', label: 'Apendisitis Akut' },
];

export const TRIAGE_OPTIONS: Array<{ code: TriageCode; label: string }> = [
  { code: 'T1', label: 'T1 — Gawat Darurat' },
  { code: 'T2', label: 'T2 — Perlu Konsultasi Dokter' },
  { code: 'T3', label: 'T3 — Perawatan Mandiri & Pemantauan' },
];

export function parameterTypeFor(paramLabel: string): 'gejala' | 'durasi' {
  return PARAMETER_OPTIONS.find((p) => p.label === paramLabel)?.tipe ?? 'gejala';
}

export async function fetchPakarClinicalDrafts(): Promise<PakarClinicalDraft[]> {
  const res = await api.get<{ items: PakarClinicalDraft[] }>('/api/pakar/clinical-content');
  return res.items;
}

export async function savePakarClinicalDraft(
  code: string,
  payload: ClinicalDraftPayload
): Promise<{ ok: true; item: PakarClinicalDraft; message: string }> {
  return api.put(`/api/pakar/clinical-content/${encodeURIComponent(code)}/draft`, payload);
}

export async function submitPakarClinicalDraft(
  code: string,
  payload: ClinicalDraftPayload
): Promise<{ ok: true; item: PakarClinicalDraft; releaseVersion: string; message: string }> {
  return api.post(`/api/pakar/clinical-content/${encodeURIComponent(code)}/submit`, payload);
}
