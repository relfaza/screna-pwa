import { Elysia } from 'elysia';
import type { AppContext } from '../context';
import { requireUser } from '../lib/http';

export interface AdminOperationalOverview {
  users: {
    total: number;
    pakar: number;
    admin: number;
    anonim: number;
    pendingPakar: number;
  };
  screenings: {
    today: number;
    yesterday: number;
    total: number;
    trendPercent: number;
  };
  redFlag: {
    percentage: number;
    todayCases: number;
    totalCases: number;
  };
  triage: {
    T1: { count: number; percentage: number };
    T2: { count: number; percentage: number };
    T3: { count: number; percentage: number };
  };
  kb: {
    publishedVersion: number;
    rulesCount: number;
    symptomsCount: number;
  };
  updatedAt: string;
}

function calcPercentages(t1: number, t2: number, t3: number): { T1: number; T2: number; T3: number } {
  const total = t1 + t2 + t3;
  if (total <= 0) return { T1: 0, T2: 0, T3: 0 };
  const p1 = Math.round((t1 / total) * 100);
  const p2 = Math.round((t2 / total) * 100);
  const p3 = Math.max(0, 100 - p1 - p2);
  return { T1: p1, T2: p2, T3: p3 };
}

export const adminOverviewRoutes = ({ db, kb }: AppContext) =>
  new Elysia({ prefix: '/api/admin' }).get('/overview', async ({ headers }): Promise<AdminOperationalOverview> => {
    await requireUser(db, headers, { roles: ['admin'] });

    const roleRows = await db.query<{ peran: string; n: number }>(
      'SELECT peran, COUNT(*)::int AS n FROM users GROUP BY peran'
    );
    const pendingRes = await db.query<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM profil_dokter WHERE status_verifikasi = 'PENDING'"
    );
    const countRole = (peran: string) => roleRows.rows.find((r) => r.peran === peran)?.n ?? 0;
    const pakar = countRole('dokter');
    const admin = countRole('admin');
    const anonim = countRole('pasien');
    const pendingPakar = pendingRes.rows[0]?.n ?? 0;

    const screeningRows = await db.query<{
      total: number;
      today: number;
      yesterday: number;
      red_total: number;
      red_today: number;
      alarm_today: number;
    }>(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE)::int AS today,
              COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE - INTERVAL '1 day' AND created_at < CURRENT_DATE)::int AS yesterday,
              COUNT(*) FILTER (WHERE is_red_flag)::int AS red_total,
              COUNT(*) FILTER (WHERE is_red_flag AND created_at >= CURRENT_DATE)::int AS red_today,
              COUNT(*) FILTER (WHERE (is_red_flag OR tanda_waspada) AND created_at >= CURRENT_DATE)::int AS alarm_today
       FROM sesi_skrining`
    );

    const s = screeningRows.rows[0] ?? {
      total: 0,
      today: 0,
      yesterday: 0,
      red_total: 0,
      red_today: 0,
      alarm_today: 0,
    };

    const triageRows = await db.query<{ kode_triase: string; n: number }>(
      'SELECT kode_triase, COUNT(*)::int AS n FROM sesi_skrining GROUP BY kode_triase'
    );
    const t1 = triageRows.rows.find((x) => x.kode_triase === 'T1')?.n ?? 0;
    const t2 = triageRows.rows.find((x) => x.kode_triase === 'T2')?.n ?? 0;
    const t3 = triageRows.rows.find((x) => x.kode_triase === 'T3')?.n ?? 0;
    const pct = calcPercentages(t1, t2, t3);

    const trendPercent =
      s.yesterday > 0
        ? Math.round(((s.today - s.yesterday) / s.yesterday) * 100)
        : s.today > 0
          ? 100
          : 0;

    const redFlagPercent = s.total > 0 ? Math.round((s.red_total / s.total) * 1000) / 10 : 0;

    return {
      users: {
        total: pakar + admin + anonim,
        pakar,
        admin,
        anonim,
        pendingPakar,
      },
      screenings: {
        today: s.today,
        yesterday: s.yesterday,
        total: s.total,
        trendPercent,
      },
      redFlag: {
        percentage: redFlagPercent,
        todayCases: s.red_today > 0 ? s.red_today : s.alarm_today,
        totalCases: s.red_total,
      },
      triage: {
        T1: { count: t1, percentage: pct.T1 },
        T2: { count: t2, percentage: pct.T2 },
        T3: { count: t3, percentage: pct.T3 },
      },
      kb: {
        publishedVersion: kb.kb.version,
        rulesCount: kb.kb.rules.length,
        symptomsCount: kb.kb.symptoms.length,
      },
      updatedAt: new Date().toISOString(),
    };
  });
