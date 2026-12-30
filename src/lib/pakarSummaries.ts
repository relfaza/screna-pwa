import type { ScreeningClinicalMetadata, ShareOptions } from '../../shared/api';
import type { KbStatus, TriageCode } from '../../shared/types';
import { api } from './api';

export type PakarReviewStatus = 'Baru' | 'Ditinjau';
export type PakarStatusFilter = 'semua' | PakarReviewStatus;
export type PakarTriageFilter = 'semua' | TriageCode;
export type PakarDateSort = 'tanggal_desc' | 'tanggal_asc';
export type PakarUrgencyKey = 'darurat' | 'konsultasi' | 'mandiri';

export interface PakarSymptomAnswer {
  kode: string;
  label: string;
  jawaban: string;
  isRedFlag?: boolean;
  isPositif?: boolean;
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
  kelompokRentan?: boolean;
  adaTandaBahaya?: boolean;
  menungguMenit?: number;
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
  t2BaruCount?: number;
  t3BaruCount?: number;
  ditinjauCount: number;
}

export interface PakarPriorityCase {
  id: number;
  kode: string;
  pasienNama: string;
  usiaTahun: number | null;
  keluhanUtama: string;
  urgensi: PakarUrgencyKey;
  labelPenanganan: string;
  dugaanUtama: string;
  menungguMenit: number;
  sisaJamAkses: number;
  kelompokRentan: boolean;
  adaTandaBahaya: boolean;
  alasanBahaya: string | null;
  lewatiPertanyaan: boolean;
}

export interface PakarDailyTrendPoint {
  tanggal: string;
  labelHari: string;
  total: number;
  darurat: number;
  konsultasi: number;
  mandiri: number;
}

export interface PakarClinicalOverview {
  antrean: {
    totalAktif: number;
    belumDitinjau: number;
    sudahDitinjau: number;
    gawatDaruratBaru: number;
    konsultasiBaru: number;
    mandiriBaru: number;
    tingkatPenyelesaianPersen: number;
    rataRataResponMenit: number | null;
    akanKedaluwarsa24Jam: number;
    prioritasTeratas: PakarPriorityCase[];
  };
  populasi: {
    totalSkrining: number;
    skriningHariIni: number;
    skrining7Hari: number;
    skrining7HariSebelumnya: number;
    tren7HariPersen: number;
    persentaseTandaBahaya: number;
    kasusBahaya7Hari: number;
    persentaseKelompokRentan: number;
    rataRataDurasiDetik: number;
    kasusLewatiSetelahBahaya: number;
    trenHarian: PakarDailyTrendPoint[];
    distribusiPenanganan: {
      darurat: { jumlah: number; persen: number };
      konsultasi: { jumlah: number; persen: number };
      mandiri: { jumlah: number; persen: number };
    };
    distribusiKeluhan: Array<{ label: string; jumlah: number; persen: number }>;
    distribusiDugaan: Array<{
      nama: string;
      jumlah: number;
      persen: number;
      rataKeyakinanPersen: number | null;
    }>;
    tandaBahayaTersering: Array<{ label: string; jumlah: number; persenDariBahaya: number }>;
    gejalaTersering: Array<{ label: string; jumlah: number; persen: number }>;
    lokasiNyeriTersering: Array<{ label: string; jumlah: number; persen: number }>;
    aturanTersering: Array<{ label: string; jenisLabel: string; jumlah: number; persen: number }>;
  };
  tataKelola: {
    versiAktif: number;
    terakhirDiperbarui: string;
    jumlahPertanyaan: number;
    jumlahTandaBahaya: number;
    jumlahAturan: number;
    jumlahPanduanEdukasi: number;
    jumlahJalurAktif: number;
    sensitivitasAktif: number | null;
    ketepatanAktif: number | null;
    drafTerbuka: {
      versi: number;
      status: KbStatus;
      ujiKeamananLulus: boolean;
      sensitivitasBahaya: number | null;
      ketepatanPenanganan: number | null;
      butuhValidasiSaya: boolean;
      sayaPenyusun: boolean;
      catatanRevisiAdmin: string | null;
      penyusun: string[];
    } | null;
    riwayatVersi: Array<{
      versi: number;
      status: KbStatus;
      catatan: string | null;
      catatanRevisiAdmin: string | null;
      ujiKeamananLulus: boolean;
      sensitivitasBahaya: number | null;
      ketepatanPenanganan: number | null;
      jumlahAturan: number;
      penyusun: string[];
      validatorNama: string | null;
      penerbitNama: string | null;
      sayaPenyusun: boolean;
      butuhValidasiSaya: boolean;
      diperbaruiPada: string;
    }>;
  };
  kontribusiSaya: {
    jumlahVersiDisusun: number;
    jumlahValidasiSelesai: number;
    totalAktivitas: number;
    terakhirAktif: string | null;
  };
  aktivitasTerbaru: Array<{
    id: number;
    waktu: string;
    aksi: string;
    ringkasan: string;
  }>;
  updatedAt: string;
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
  triage?: PakarTriageFilter;
  q: string;
  sort: PakarDateSort;
  page: number;
  pageSize?: number;
}

export async function fetchPakarOverview(): Promise<PakarClinicalOverview> {
  return api.get<PakarClinicalOverview>('/api/pakar/overview');
}

export async function fetchPakarSummaries(params: FetchPakarSummariesParams): Promise<PakarSummaryListResponse> {
  const qs = new URLSearchParams();
  if (params.status !== 'semua') qs.set('status', params.status);
  if (params.triage && params.triage !== 'semua') qs.set('triage', params.triage);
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
