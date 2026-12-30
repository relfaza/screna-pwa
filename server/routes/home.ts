import { Elysia } from 'elysia';
import type { AppContext } from '../context';
import type { HomeEducationItem, HomeResponse, NotificationItem } from '../../shared/api';
import { notFound, parseIntParam, requireUser } from '../lib/http';
import { SESSION_SELECT, type SessionRow, toSummary } from '../services/sessionService';
import {
  countUnreadNotifications,
  listNotifications,
  markNotificationRead,
} from '../services/notificationService';

/**
 * Endpoint agregat Beranda Android (GET /api/home, T23) & daftar notifikasi pasien (T22/T24).
 */
export const homeRoutes = ({ db, kb }: AppContext) =>
  new Elysia({ prefix: '/api' })
    .get('/home', async ({ headers }): Promise<HomeResponse> => {
      const user = await requireUser(db, headers, { roles: ['pasien'] });
      const [unreadCount, items, lastSessionRes] = await Promise.all([
        countUnreadNotifications(db, user.id),
        listNotifications(db, user.id, 10),
        db.query<SessionRow>(
          `${SESSION_SELECT} WHERE s.user_id = $1 ORDER BY s.created_at DESC, s.id DESC LIMIT 1`,
          [user.id]
        ),
      ]);

      const sesiTerakhir = lastSessionRes.rows[0]
        ? toSummary(lastSessionRes.rows[0], user.pengingatAktif)
        : null;

      const edukasi: HomeEducationItem[] = kb.kb.diseases.map((d) => ({
        code: d.code,
        judul: d.name,
        ringkasan: d.shortDescription,
        triageRange: d.triageRange,
        doList: d.educationDo ?? [],
        avoidList: d.educationAvoid ?? [],
        seeDoctorList: d.educationSeeDoctor ?? [],
      }));

      return {
        profil: user,
        notifikasi: { unreadCount, items },
        sesiTerakhir,
        edukasi,
        versiKb: kb.kb.version,
        versiKbUpdatedAt: kb.kb.updatedAt,
      };
    })
    .get('/notifications', async ({ headers }): Promise<NotificationItem[]> => {
      const user = await requireUser(db, headers, { roles: ['pasien'] });
      return listNotifications(db, user.id, 50);
    })
    .patch('/notifications/:id/read', async ({ headers, params }) => {
      const user = await requireUser(db, headers, { roles: ['pasien'] });
      const id = parseIntParam(params.id, 'ID notifikasi');
      const ok = await markNotificationRead(db, user.id, id);
      if (!ok) throw notFound('Notifikasi tidak ditemukan.');
      return { ok: true };
    });
