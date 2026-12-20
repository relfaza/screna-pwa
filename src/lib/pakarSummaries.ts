import type { TriageCode } from '../../shared/types';
import { api } from './api';

export type PakarReviewStatus = 'Baru' | 'Ditinjau';
export type PakarStatusFilter = 'semua' | PakarReviewStatus;
export type PakarDateSort = 'tanggal_desc' | 'tanggal_asc';

export interface PakarSummaryItem {
  id: number;
  kode: string;
  usiaTahun: number;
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
}

export interface PakarSummaryListResponse {
  items: PakarSummaryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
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
  qs.set('pageSize', String(params.pageSize ?? 3));

  return api.get<PakarSummaryListResponse>(`/api/pakar/summaries?${qs}`);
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
