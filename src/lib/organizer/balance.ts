import "server-only";
import { adminSupabase } from "@/lib/supabase/admin";

export interface OrganizerBalance {
  /** Can be withdrawn now. */
  available: number;
  /** Unlocks when the event ends or the trip departs. */
  pending: number;
  /** FlexPay plans buyers are still paying off. */
  installmentsHeld: number;
  nextUnlockAt: string | null;
}

/** The rule lives in the organizer_balance() SQL function, which withdrawals use too. */
export async function getOrganizerBalance(organizerId: string): Promise<OrganizerBalance> {
  const { data, error } = await adminSupabase().rpc("organizer_balance", { p_vendor_id: organizerId }).single();
  if (error) throw new Error(`Balance lookup failed: ${error.message}`);
  const row = data as { available: number; pending: number; installments_held: number; next_unlock_at: string | null };
  return {
    available: Number(row.available),
    pending: Number(row.pending),
    installmentsHeld: Number(row.installments_held),
    nextUnlockAt: row.next_unlock_at,
  };
}
