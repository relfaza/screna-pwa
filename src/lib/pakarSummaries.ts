import type { ScreeningClinicalMetadata, ShareOptions } from '../../shared/api';
import type { TriageCode } from '../../shared/types';
import { api } from './api';

export type PakarReviewStatus = 'Baru' | 'Ditinjau';
export type PakarStatusFilter = 'semua' | PakarReviewStatus;
export type PakarDateSort = 'tanggal_desc' | 'tanggal_asc';

export interface PakarSymptomAnswer {
  kode: string;
  label: string;
  jawaban: string;
  isRedFlag?: boolean;
}

export interface PakarRuleTrace {
  kode: string;
  judul: string;
  alasan: string;
  prioritas: number;
}

export interface PakarSummaryItem {
  id: number;
  kode: string;
  pasienNama: string;
  usiaTahun: number | null;
  tanggal: string;
  keluhanUtama: string;
  kodeTriase: TriageCode;
  labelTriase: string;
  dugaanUtama: string;
  aturanAktif: string[];
  status: PakarReviewStatus;
  sisaHariAkses: number;
  isExpired: boolean;
  alasanKedaluwarsa: 'expired' | 'revoked' | null;
  kedaluwarsa: string;
  jumlahDibuka: number;
}

export interface PakarSummaryDetail extends PakarSummaryItem {
  opsiData: ShareOptions;
  riwayatAlergi: string | null;
  lokasiNyeri: string | null;
  jamMakanTerakhir: string | null;
  cfDugaanAkhir: number | null;
  metadataKlinis: ScreeningClinicalMetadata | null;
  jawabanGejala: PakarSymptomAnswer[];
  faktaKontekstual: {
    durasiHari: number;
    durasiLabel: string;
    kelompokRentan: string;
    tandaWaspada: string;
    adaTandaWaspada: boolean;
  } | null;
  jejakAturan: PakarRuleTrace[];
  catatanDokter: string | null;
  catatanOlehNama: string | null;
  catatanWaktu: string | null;
}

export interface PakarSummaryStats {
  totalAktif: number;
  baruCount: number;
  t1BaruCount: number;
  ditinjauCount: number;
}

export interface PakarSummaryListResponse {
  items: PakarSummaryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  stats: PakarSummaryStats;
}

export interface FetchPakarSummariesParams {
  status: PakarStatusFilter;
  q: string;
  sort: PakarDateSort;
  page: number;
  pageSize?: number;
}

export async function fetchPakarSummaries(params: FetchPakarSummariesParams): Promise<PakarSummaryListResponse> {
  const qs = new URLSearchParams();
  if (params.status !== 'semua') qs.set('status', params.status);
  if (params.q.trim()) qs.set('q', params.q.trim());
  qs.set('sort', params.sort);
  qs.set('page', String(params.page));
  qs.set('pageSize', String(params.pageSize ?? 6));

  return api.get<PakarSummaryListResponse>(`/api/pakar/summaries?${qs}`);
}

export async function fetchPakarSummaryDetail(id: number): Promise<PakarSummaryDetail> {
  return api.get<PakarSummaryDetail>(`/api/pakar/summaries/${id}`);
}

export async function openPakarSummaryByCode(
  kode: string
): Promise<{ ok: true; detail: PakarSummaryDetail }> {
  return api.post('/api/pakar/summaries/open-code', { kode: kode.trim() });
}

export async function savePakarFollowUpNote(
  id: number,
  catatan: string
): Promise<{ ok: true; detail: PakarSummaryDetail; message: string }> {
  return api.post(`/api/pakar/summaries/${id}/note`, { catatan });
}

/** Format tanggal singkat Indonesia, mis. "19 Des 2026". */
export function formatPakarDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}
