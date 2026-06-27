/**
 * Asikko Amplify — conversion-recording + notification glue used in the money
 * paths (webhook full-payment, free checkout, FlexPay plan completion).
 *
 * This wraps `recordConversion` and, when a conversion is recorded, fires a
 * best-effort `affiliate_sale` notification to the affiliate. EVERYTHING is
 * defensively wrapped and NEVER throws — these run inside checkout / webhook
 * paths and must not break ticket issuance.
 */
import { adminSupabase } from "@/lib/supabase/admin";
import { recordConversion, saleRecordedEmail } from "@/lib/referrals";
import { dispatchNotification } from "@/lib/notifications";

interface RecordAndNotifyInput {
  /** ref_code OR promo_code from purchase metadata (asikko_ref). */
  code: string | null | undefined;
  /** subject id — the event id for event_ticket campaigns. */
  subjectId: string;
  transactionId: string;
  buyerId: string | null | undefined;
  ticketValue: number;
  quantity: number;
  eventEnd: string | null | undefined;
  /** Event title for the email body (best-effort). */
  eventTitle?: string;
}

/**
 * Record a referral conversion for a completed purchase and notify the affiliate.
 * No-op when `code` is absent. Never throws.
 */
export async function recordConversionAndNotify(input: RecordAndNotifyInput): Promise<void> {
  try {
    const code = (input.code ?? "").trim();
    if (!code) return; // not an attributed sale — nothing to do.

    const result = await recordConversion({
      code,
      subjectId: input.subjectId,
      transactionId: input.transactionId,
      buyerId: input.buyerId ?? null,
      ticketValue: Number(input.ticketValue) || 0,
      quantity: Math.max(1, Number(input.quantity) || 1),
      eventEnd: input.eventEnd ?? null,
    });

    if (!result.recorded || !result.conversionId) return;

    // Best-effort affiliate "you made a sale" email. Resolve affiliate + commission
    // from the just-inserted conversion row.
    try {
      const admin = adminSupabase();
      const { data: conv } = await admin
        .from("referral_conversions")
        .select("affiliate_id, commission")
        .eq("id", result.conversionId)
        .maybeSingle();
      if (!conv?.affiliate_id) return;

      let affiliateName = "there";
      const { data: prof } = await admin
        .from("profiles")
        .select("full_name")
        .eq("id", conv.affiliate_id)
        .maybeSingle();
      if (prof?.full_name) affiliateName = prof.full_name;

      const eventTitle = input.eventTitle || "an event";
      const commission = Number(conv.commission) || 0;

      await dispatchNotification({
        userId: conv.affiliate_id,
        type: "affiliate_sale",
        payload: {
          subject: "You made a sale 💸",
          title: "You made a sale",
          body: `Someone bought a ticket to ${eventTitle} through your link. Commission: ₦${commission.toLocaleString()}.`,
          html: saleRecordedEmail({ affiliateName, eventTitle, commission }),
        },
      });
    } catch (notifyErr) {
      console.error("⚠ amplify: affiliate_sale notify failed (non-fatal):", notifyErr);
    }
  } catch (err) {
    console.error("⚠ amplify: recordConversionAndNotify threw (non-fatal):", err);
  }
}
