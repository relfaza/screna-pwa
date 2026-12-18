import type {
  DoctorVerificationStatus,
  KbStatus,
  RegressionReport,
  RuleDefinition,
  ScreeningResult,
  TriageCode,
  UserProfile,
} from './types';

/** Kontrak data REST API Healio (dipakai web Svelte & dicerminkan di klien Android). */

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface RegisterRequest {
  nama: string;
  email: string;
  password: string;
  noHp?: string;
  peran: 'pasien' | 'dokter';
  tahunLahir?: number;
  kelompokRentanManual?: boolean;
  disclaimerDisetujui: boolean;
  nomorStr?: string;
  spesialisasi?: string;
  instansi?: string;
}

export interface InferRequest {
  answers: Record<string, boolean>;
  durationDays: number;
  isVulnerable: boolean;
  hasAlarmSigns: boolean;
}

export interface SaveScreeningRequest extends InferRequest {
  complaintCategory: string;
  durationSeconds?: number;
  consent: boolean;
}

export interface SessionSummary {
  id: number;
  createdAt: string;
  keluhanUtama: string;
  triageCode: TriageCode;
  triageName: string;
  triageColor: string;
  isRedFlag: boolean;
  dugaanUtama: string | null;
  dugaanUtamaNama: string | null;
  kbVersion: number;
  nextCheckAt: string | null;
  activeShares: number;
}

export interface SessionAnswer {
  code: string;
  label: string;
  answer: boolean;
  isRedFlag: boolean;
}

export type ShareStatus = 'AKTIF' | 'KEDALUWARSA' | 'DICABUT';

export interface ShareOptions {
  jawaban: boolean;
  jejakAturan: boolean;
  konteks: boolean;
}

export interface ShareInfo {
  id: number;
  sessionId: number;
  token: string;
  status: ShareStatus;
  doctorId: number | null;
  doctorName: string | null;
  options: ShareOptions;
  durasiHari: number;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastOpenedAt: string | null;
  openCount: number;
  doctorNote: string | null;
  doctorNoteAt: string | null;
}

export interface PatientShareItem extends ShareInfo {
  keluhanUtama: string;
  triageCode: TriageCode;
  sessionCreatedAt: string;
}

export interface SessionDetail {
  summary: SessionSummary;
  result: ScreeningResult;
  answers: SessionAnswer[];
  durationSeconds: number;
  shares: ShareInfo[];
}

export interface CreateShareRequest {
  sessionId: number;
  doctorId?: number | null;
  options: ShareOptions;
  durasiHari: 1 | 3 | 7;
  consent: boolean;
}

export interface DoctorListItem {
  id: number;
  nama: string;
  spesialisasi: string;
  instansi: string;
}

export interface DoctorInboxItem {
  shareId: number;
  token: string;
  status: ShareStatus;
  patientName: string;
  patientAge: number | null;
  keluhanUtama: string;
  triageCode: TriageCode;
  triageName: string;
  triageColor: string;
  isRedFlag: boolean;
  dugaanUtamaNama: string | null;
  sharedAt: string;
  expiresAt: string;
  openCount: number;
  hasNote: boolean;
}

export interface DoctorShareView {
  share: ShareInfo;
  patient: { nama: string; usia: number | null };
  summary: SessionSummary;
  result: ScreeningResult;
  /** null bila pasien tidak mengizinkan berbagi jawaban. */
  answers: SessionAnswer[] | null;
}

export interface KbVersionMeta {
  versi: number;
  status: KbStatus;
  catatan: string | null;
  dibuatOleh: string | null;
  divalidasiDokter: string | null;
  dipublikasikanOleh: string | null;
  ujiRegresiLulus: boolean;
  sensitivitasRedFlag: number | null;
  akurasiTriase: number | null;
  jumlahAturan: number;
  createdAt: string;
  updatedAt: string;
}

export interface KbVersionDetail {
  meta: KbVersionMeta;
  rules: RuleDefinition[];
  lastRegression: RegressionReport | null;
}

export interface RuleUpsertRequest {
  code?: string;
  type: RuleDefinition['type'];
  priority: number;
  expression?: string;
  conclusion: string;
  conclusionLabel: string;
  explanation: string;
  premises: RuleDefinition['premises'];
}

export interface AdminDoctorItem {
  userId: number;
  nama: string;
  email: string;
  noHp: string | null;
  nomorStr: string;
  spesialisasi: string;
  instansi: string;
  status: DoctorVerificationStatus;
  catatan: string | null;
  registeredAt: string;
  verifiedAt: string | null;
}

export interface AdminStats {
  users: { pasien: number; dokter: number; admin: number };
  pendingDoctors: number;
  totalScreenings: number;
  redFlagScreenings: number;
  triageDistribution: Record<string, number>;
  diseaseDistribution: Array<{ code: string; name: string; count: number }>;
  averageDurationSeconds: number;
  activeShares: number;
  publishedKbVersion: number;
  dbMode: 'postgres' | 'pglite';
}

export interface AuditEntry {
  id: number;
  waktu: string;
  userName: string | null;
  peran: string | null;
  aksi: string;
  entitas: string;
  entitasId: string | null;
  detail: string | null;
  ip: string | null;
}

export interface ApiError {
  error: string;
  detail?: unknown;
}
