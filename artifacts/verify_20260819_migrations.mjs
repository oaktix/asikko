import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}
const admin = createClient(url, key);

const results = [];
const check = async (name, fn) => {
  try {
    const { data, error } = await fn();
    if (error) {
      results.push({ name, ok: false, detail: error.message });
    } else {
      results.push({ name, ok: true, detail: JSON.stringify(data) ?? '' });
    }
  } catch (e) {
    results.push({ name, ok: false, detail: e.message });
  }
};

const DUMMY = '00000000-0000-0000-0000-000000000000';

// ── Reviews migration ────────────────────────────────────────────────
await check('reviews.ticket_id column', () => admin.from('reviews').select('ticket_id').limit(0));
await check('reviews.is_hidden column', () => admin.from('reviews').select('is_hidden').limit(0));
await check('event_rating_summary view', () => admin.from('event_rating_summary').select('*').limit(1));

// ── Waitlist migration ───────────────────────────────────────────────
await check('event_waitlist table', () => admin.from('event_waitlist').select('*').limit(0));
await check('event_waitlist.position column', () => admin.from('event_waitlist').select('position').limit(0));
await check('event_waitlist.claim_token column', () => admin.from('event_waitlist').select('claim_token').limit(0));
await check('waitlist_next_position RPC', () => admin.rpc('waitlist_next_position', { p_event_id: DUMMY }));

// ── Group ticketing migration ────────────────────────────────────────
await check('group_orders table', () => admin.from('group_orders').select('*').limit(0));
await check('group_orders.split_mode column', () => admin.from('group_orders').select('split_mode').limit(0));
await check('group_orders.invite_token column', () => admin.from('group_orders').select('invite_token').limit(0));
await check('group_order_members table', () => admin.from('group_order_members').select('*').limit(0));
await check('group_order_members.share_amount column', () => admin.from('group_order_members').select('share_amount').limit(0));
await check('group_order_paid_count RPC', () => admin.rpc('group_order_paid_count', { p_group_id: DUMMY }));

// ── FlexPay rider migration ──────────────────────────────────────────
await check('payment_plans.rider_enabled column', () => admin.from('payment_plans').select('rider_enabled').limit(0));
await check('payment_plans.rider_token column', () => admin.from('payment_plans').select('rider_token').limit(0));
await check('installments.paid_by_user_id column', () => admin.from('payment_plan_installments').select('paid_by_user_id').limit(0));
await check('installments.paid_by_name column', () => admin.from('payment_plan_installments').select('paid_by_name').limit(0));
await check('installments.paid_by_email column', () => admin.from('payment_plan_installments').select('paid_by_email').limit(0));

// ── Report ───────────────────────────────────────────────────────────
console.log('\nMigration verification report:\n');
let pass = 0;
for (const r of results) {
  console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.ok ? '' : ` — ${r.detail}`}`);
  if (r.ok) pass++;
}
console.log(`\n${pass}/${results.length} checks passed`);
process.exit(results.every((r) => r.ok) ? 0 : 1);