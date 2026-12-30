import type { PgDatabase } from '../db/client';
import type { NotificationItem } from '../../shared/api';
import { toIso } from '../lib/http';

interface NotificationRow {
  id: number;
  tipe: 'DOCTOR_NOTE' | 'REMINDER' | 'SYSTEM';
  judul: string;
  pesan: string;
  session_id: number | null;
  dibaca: boolean;
  created_at: Date | string;
}

function mapNotification(row: NotificationRow): NotificationItem {
  return {
    id: Number(row.id),
    tipe: row.tipe,
    judul: row.judul,
    pesan: row.pesan,
    sessionId: row.session_id === null ? null : Number(row.session_id),
    dibaca: Boolean(row.dibaca),
    createdAt: toIso(row.created_at),
  };
}

export async function createNotification(
  db: PgDatabase,
  payload: {
    userId: number;
    tipe: 'DOCTOR_NOTE' | 'REMINDER' | 'SYSTEM';
    judul: string;
    pesan: string;
    sessionId?: number | null;
  }
): Promise<NotificationItem> {
  const { rows } = await db.query<NotificationRow>(
    `INSERT INTO notifikasi (user_id, tipe, judul, pesan, session_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, tipe, judul, pesan, session_id, dibaca, created_at`,
    [payload.userId, payload.tipe, payload.judul, payload.pesan, payload.sessionId ?? null]
  );
  return mapNotification(rows[0]);
}

export async function listNotifications(
  db: PgDatabase,
  userId: number,
  limit = 30
): Promise<NotificationItem[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
  const { rows } = await db.query<NotificationRow>(
    `SELECT id, tipe, judul, pesan, session_id, dibaca, created_at
     FROM notifikasi
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2`,
    [userId, safeLimit]
  );
  return rows.map(mapNotification);
}

export async function countUnreadNotifications(db: PgDatabase, userId: number): Promise<number> {
  const { rows } = await db.query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM notifikasi WHERE user_id = $1 AND dibaca = FALSE`,
    [userId]
  );
  return Number(rows[0]?.cnt ?? 0);
}

export async function markNotificationRead(
  db: PgDatabase,
  userId: number,
  notificationId: number
): Promise<boolean> {
  const res = await db.query(
    `UPDATE notifikasi SET dibaca = TRUE WHERE id = $1 AND user_id = $2`,
    [notificationId, userId]
  );
  return (res.rowCount ?? 0) > 0;
}
