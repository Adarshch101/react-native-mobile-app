import { requireSupabase } from '../lib/supabase';

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  kind: 'order' | 'promo' | 'alert' | 'loyalty' | 'system';
  relatedPath: string | null;
  readAt: string | null;
  createdAt: string;
};

export async function listNotifications(limit = 30, offset = 0): Promise<AppNotification[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const safeOffset = Math.max(offset, 0);
  const { data, error } = await requireSupabase()
    .from('user_notifications')
    .select('id, title, body, kind, related_path, read_at, created_at')
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    kind: row.kind,
    relatedPath: row.related_path,
    readAt: row.read_at,
    createdAt: row.created_at,
  }));
}

export async function getUnreadNotificationCount(): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('user_notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  if (error) return 0;
  return count ?? 0;
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('user_notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function markAllNotificationsRead(): Promise<void> {
  const { error } = await requireSupabase()
    .from('user_notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
  if (error) throw error;
}

export async function deleteNotification(id: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('user_notifications')
    .delete()
    .eq('id', id);
  if (error) throw error;
}
