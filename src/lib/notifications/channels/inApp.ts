import { adminSupabase } from '@/lib/supabase/admin';
import type { NotificationPayload } from '../types';

/**
 * In-app inbox channel adapter.
 *
 * Inserts a row into public.notifications via the service-role client (writes
 * are service-role only by RLS). Never throws — returns false on any error.
 *
 * @returns true when the row was inserted, false otherwise.
 */
export async function sendViaInApp(
  userId: string,
  payload: NotificationPayload,
  type?: string,
): Promise<boolean> {
  if (!userId) return false;
  try {
    const { error } = await adminSupabase()
      .from('notifications')
      .insert({
        user_id: userId,
        type: type ?? 'notification',
        title: payload.title,
        body: payload.body ?? null,
        link: payload.link ?? null,
      });
    if (error) {
      console.error('⚠ in-app notification insert failed:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('⚠ in-app notification insert threw:', err);
    return false;
  }
}
