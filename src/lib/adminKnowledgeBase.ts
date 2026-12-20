import type { KnowledgeBase } from '../../shared/types';
import { runRegressionSuite } from '../../shared/clinicalVignettes';
import { ApiError, api } from './api';
import { appendLocalFallbackAudit } from './adminAuditLog';

export type ConditionReleaseStatus = 'Draf' | 'Tervalidasi' | 'Terbit';

export interface ConditionReleaseItem {
  code: string;
  name: string;
  version: string;
  status: ConditionReleaseStatus;
  activeRulesCount: number;
  summary: string;
  regressionPassed: boolean | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface KbRegressionSummary {
  passed: boolean;
  needsRevision: boolean;
  passedCases: number;
  totalCases: number;
  tcPassed: number;
  tcTotal: number;
  vignettePassed: number;
  vignetteTotal: number;
  triageAccuracy: number;
  redFlagSensitivity: number;
  testedTargets: string[];
  executedAt: string;
}

export interface AdminKbListResponse {
  items: ConditionReleaseItem[];
  lastRegression: KbRegressionSummary | null;
}

export interface AdminKbRegressionResponse {
  ok: true;
  report: KbRegressionSummary;
  items: ConditionReleaseItem[];
}

export interface AdminKbPublishResponse {
  ok: true;
  item: ConditionReleaseItem;
  message: string;
}

const FALLBACK_KEY = 'screna.admin.kb.fallback';
const FALLBACK_REG_KEY = 'screna.admin.kb.regression.fallback';

function defaultFallbackItems(): ConditionReleaseItem[] {
  const now = new Date().toISOString();
  return [
    {
      code: 'P01',
      name: 'GERD',
      version: 'v2.4.0',
      status: 'Tervalidasi',
      activeRulesCount: 12,
      summary: '12 aturan aktif • Ambang durasi > 14 hari memicu eskalasi T2; disfagia/hematemesis memicu T1.',
      regressionPassed: null,
      publishedAt: null,
      updatedAt: now,
    },
    {
      code: 'P02',
      name: 'Gastritis',
      version: 'v2.1.3',
      status: 'Terbit',
      activeRulesCount: 9,
      summary: '9 aturan aktif • Evaluasi nyeri epigastrium, penggunaan OAINS, dan tanda perdarahan saluran cerna.',
      regressionPassed: true,
      publishedAt: now,
      updatedAt: now,
    },
    {
      code: 'P03',
      name: 'Diare Akut',
      version: 'v1.9.0',
      status: 'Draf',
      activeRulesCount: 11,
      summary: '11 aturan aktif • Penilaian frekuensi BAB cair, tanda dehidrasi berat, dan demam tinggi.',
      regressionPassed: null,
      publishedAt: null,
      updatedAt: now,
    },
    {
      code: 'P04',
      name: 'Konstipasi',
      version: 'v1.5.2',
      status: 'Tervalidasi',
      activeRulesCount: 8,
      summary: '8 aturan aktif • Skrining frekuensi defekasi, nyeri abdomen progresif, dan penurunan berat badan.',
      regressionPassed: null,
      publishedAt: null,
      updatedAt: now,
    },
    {
      code: 'P05',
      name: 'Apendisitis Akut',
      version: 'v3.0.1',
      status: 'Terbit',
      activeRulesCount: 7,
      summary: '7 aturan aktif • Deteksi nyeri kuadran kanan bawah, demam, dan mual/muntah akut (prioritas T1).',
      regressionPassed: true,
      publishedAt: now,
      updatedAt: now,
    },
  ];
}

function readFallbackItems(): ConditionReleaseItem[] {
  try {
    const raw = sessionStorage.getItem(FALLBACK_KEY);
    if (raw) return JSON.parse(raw) as ConditionReleaseItem[];
  } catch {
    // abaikan
  }
  const initial = defaultFallbackItems();
  saveFallbackItems(initial);
  return initial;
}

function saveFallbackItems(items: ConditionReleaseItem[]): void {
  try {
    sessionStorage.setItem(FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // abaikan
  }
}

function readFallbackRegression(): KbRegressionSummary | null {
  try {
    const raw = sessionStorage.getItem(FALLBACK_REG_KEY);
    return raw ? (JSON.parse(raw) as KbRegressionSummary) : null;
  } catch {
    return null;
  }
}

function saveFallbackRegression(summary: KbRegressionSummary): void {
  try {
    sessionStorage.setItem(FALLBACK_REG_KEY, JSON.stringify(summary));
  } catch {
    // abaikan
  }
}

function filterItems(items: ConditionReleaseItem[], q: string): ConditionReleaseItem[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return items;
  return items.filter(
    (item) =>
      item.name.toLowerCase().includes(needle) ||
      item.version.toLowerCase().includes(needle) ||
      item.code.toLowerCase().includes(needle)
  );
}

export async function fetchAdminKnowledgeBase(q = ''): Promise<AdminKbListResponse> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  try {
    return await api.get<AdminKbListResponse>(`/api/admin/knowledge-base${qs}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return {
        items: filterItems(readFallbackItems(), q),
        lastRegression: readFallbackRegression(),
      };
    }
    throw err;
  }
}

export async function runAdminKbRegression(): Promise<AdminKbRegressionResponse> {
  try {
    return await api.post<AdminKbRegressionResponse>('/api/admin/knowledge-base/regression', {});
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      const kb = await api.get<KnowledgeBase>('/api/kb');
      const report = runRegressionSuite(kb);
      const tcPassed = report.tcDetails.filter((tc) => tc.passed).length;
      const tcTotal = report.tcDetails.length;
      const vignettePassed = report.vignetteDetails.filter((v) => v.passed).length;
      const vignetteTotal = report.totalVignettes;
      const items = readFallbackItems();
      const validated = items.filter((item) => item.status === 'Tervalidasi');
      const updated = items.map((item) =>
        item.status === 'Tervalidasi'
          ? { ...item, regressionPassed: report.passed, updatedAt: new Date().toISOString() }
          : item
      );
      saveFallbackItems(updated);

      const summary: KbRegressionSummary = {
        passed: report.passed,
        needsRevision: !report.passed,
        passedCases: tcPassed + vignettePassed,
        totalCases: tcTotal + vignetteTotal,
        tcPassed,
        tcTotal,
        vignettePassed,
        vignetteTotal,
        triageAccuracy: report.triageAccuracy,
        redFlagSensitivity: report.redFlagSensitivity,
        testedTargets: validated.map((item) => `${item.name} ${item.version}`),
        executedAt: new Date().toISOString(),
      };
      saveFallbackRegression(summary);
      if (validated.length > 0) {
        for (const item of validated) {
          appendLocalFallbackAudit({
            aksi: 'Menjalankan Uji Regresi',
            entitas: `Basis Pengetahuan • ${item.name} ${item.version}`,
          });
        }
      } else {
        appendLocalFallbackAudit({ aksi: 'Menjalankan Uji Regresi', entitas: 'Basis Pengetahuan' });
      }
      return { ok: true, report: summary, items: updated };
    }
    throw err;
  }
}

export async function publishAdminKbCondition(code: string): Promise<AdminKbPublishResponse> {
  try {
    return await api.post<AdminKbPublishResponse>(`/api/admin/knowledge-base/${encodeURIComponent(code)}/publish`, {});
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      const items = readFallbackItems();
      const target = items.find((item) => item.code === code);
      if (!target) throw new ApiError(404, 'Kondisi basis pengetahuan tidak ditemukan.');
      if (target.status !== 'Tervalidasi') {
        throw new ApiError(400, 'Hanya versi berstatus Tervalidasi yang dapat dipublikasikan.');
      }
      const now = new Date().toISOString();
      const updatedItem: ConditionReleaseItem = {
        ...target,
        status: 'Terbit',
        regressionPassed: true,
        publishedAt: now,
        updatedAt: now,
      };
      saveFallbackItems(items.map((item) => (item.code === code ? updatedItem : item)));
      appendLocalFallbackAudit({
        aksi: 'Mempublikasikan Versi',
        entitas: `Basis Pengetahuan • ${updatedItem.name} ${updatedItem.version}`,
      });
      return {
        ok: true,
        item: updatedItem,
        message: `${updatedItem.name} ${updatedItem.version} berhasil dipublikasikan.`,
      };
    }
    throw err;
  }
}
