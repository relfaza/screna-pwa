import type {
  UserRole,
  ContextFact,
  ContextFactChip,
  DiseaseInfo,
  DoctorVerificationStatus,
  EducationGuideDef,
  KbStatus,
  MythFactDef,
  PathwayDefinition,
  RegressionReport,
  RuleDefinition,
  ScreeningResult,
  SymptomInfo,
  TriageCode,
  TriageInfo,
  UserProfile,
} from './types';

/** Kontrak data REST API Healio (dipakai web Svelte & dicerminkan di klien Android). */

export interface AuthResponse {
  token: string;
  user: UserProfile;
  /** Hanya untuk aplikasi Android: refresh token (30 hari, dirotasi) dan masa berlaku token akses. */
  refreshToken?: string;
  accessExpiresIn?: number;
}

/** Respons langkah kirim OTP (pendaftaran / atur ulang kata sandi). */
export interface OtpChallenge {
  ref: string;
  /** Tujuan pengiriman yang disamarkan, mis. d***@healio.id. */
  dikirimKe: string;
  kedaluwarsa: string;
  kirimUlangDetik: number;
  /** Hanya pada mode pengembangan (belum ada layanan email/SMS). */
  kodeUji?: string;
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

/** Metadata klinis tambahan dari aplikasi Android (K4/K5/K10/K13) untuk tampilan detail Ahli Pakar. */
export interface ScreeningClinicalMetadata {
  subjectType?: 'SELF' | 'FAMILY';
  subjectLabel?: string;
  subjectAge?: number | null;
  subjectGender?: 'L' | 'P' | null;
  hasDrugRiskFactor?: boolean;
  triggers?: string[];
  rawAnswers?: Record<string, { label: string; cfUser: number }>;
  cfFinal?: number | null;
  suspectedCf?: Array<{ code: string; name: string; cf: number }>;
  skippedAfterRedFlag?: boolean;
}

export interface SaveScreeningRequest extends InferRequest {
  complaintCategory: string;
  durationSeconds?: number;
  consent: boolean;
  clientUuid?: string;
  painLocation?: string;
  lastMealTime?: string;
  secondaryComplaintCategory?: string;
  clinicalMetadata?: ScreeningClinicalMetadata;
}

export interface NotificationItem {
  id: number;
  tipe: 'DOCTOR_NOTE' | 'REMINDER' | 'SYSTEM';
  judul: string;
  pesan: string;
  sessionId: number | null;
  dibaca: boolean;
  createdAt: string;
}

export interface HomeNotifications {
  unreadCount: number;
  items: NotificationItem[];
}

export interface HomeEducationItem {
  code: string;
  judul: string;
  ringkasan: string;
  triageRange: string;
  doList: string[];
  avoidList: string[];
  seeDoctorList: string[];
}

export interface HomeResponse {
  profil: UserProfile;
  notifikasi: HomeNotifications;
  sesiTerakhir: SessionSummary | null;
  edukasi: HomeEducationItem[];
  versiKb: number;
  versiKbUpdatedAt?: string;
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
  catatanRevisiAdmin?: string | null;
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

export interface KbContributor {
  userId: number;
  nama: string;
  spesialisasi?: string | null;
  instansi?: string | null;
  terakhirUbah: string;
}

export interface KbVersionDetail {
  meta: KbVersionMeta;
  rules: RuleDefinition[];
  symptoms: SymptomInfo[];
  diseases: DiseaseInfo[];
  triageLevels: TriageInfo[];
  contextFacts: ContextFact[];
  disclaimer: string;
  educationGuides: EducationGuideDef[];
  pathways?: PathwayDefinition[];
  /** Pakar yang mengubah draf ini; mereka tidak boleh menjadi validatornya (prinsip empat mata). */
  kontributor: KbContributor[];
  lastRegression: RegressionReport | null;
}

/** Tambah/ubah gejala pada draf. Gejala red flag wajib berkategori RED_FLAG saja & selalu YES_NO. */
export interface SymptomUpsertRequest {
  question: string;
  label: string;
  explanation: string;
  isRedFlag: boolean;
  painRegion: string | null;
  complaintCategories: string[];
  answerType?: string | null;
  promptHint?: string | null;
  options?: import('./types').SymptomOptionDef[] | null;
  questionsByPathway?: Record<string, string> | null;
  femaleReproductiveOnly?: boolean | null;
}

/** Ubah konfigurasi jalur pertanyaan, gerbang adaptif (showIf), urutan red flag, dan chip durasi F01. */
export type PathwayUpdateRequest = Omit<import('./types').PathwayDefinition, 'code'>;

/** Ubah deskripsi & edukasi penyakit pada draf (kode penyakit tetap). */
export interface DiseaseUpdateRequest {
  name: string;
  shortDescription: string;
  triageRange: string;
  relatedSymptoms: string[];
  educationDo: string[];
  educationAvoid: string[];
  educationSeeDoctor: string[];
  overview?: string;
  typicalSymptoms?: string[];
  causesAndTriggers?: string[];
  emergencySigns?: string[];
  mythsVsFacts?: MythFactDef[];
  references?: string[];
}

/** Ubah teks & pengingat tingkat triase pada draf (kode & warna tetap). */
export interface TriageUpdateRequest {
  name: string;
  timeframe: string;
  recommendation: string;
  reminderHours: number | null;
  dontList: string[];
}

/** Ubah fakta konteks (mis. pilihan cepat ambang durasi) pada draf. */
export interface ContextFactUpdateRequest {
  label: string;
  description?: string;
  quickChips?: ContextFactChip[];
}

/** Tambah syarat konteks / faktor risiko klinis baru pada draf (menuju validasi dokter lain & persetujuan Admin). */
export interface ContextFactCreateRequest {
  label: string;
  description?: string;
  type?: 'BOOLEAN';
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
  cfPakar?: number | null;
}

export type EducationGuideUpsertRequest = Omit<EducationGuideDef, 'code'>;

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

export interface AdminUserItem {
  id: number;
  nama: string;
  email: string;
  peran: UserRole;
  aktif: boolean;
  alasanNonaktif: string | null;
  statusVerifikasi: DoctorVerificationStatus | null;
  createdAt: string;
  jumlahSkrining: number;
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
