-- Link issued tickets to the FlexPay plan that produced them.
--
-- Two purposes:
--  1) Correct issuance idempotency. The ticket adapter previously guarded against
--     duplicates by (buyer_id, event_id, ticket_type.name). That wrongly suppressed a
--     FlexPay ticket when the same buyer already had a ticket for that event/tier (e.g.
--     a separate full-payment purchase). Guarding on payment_plan_id makes each plan
--     issue its own ticket(s).
--  2) Lets the UI mark FlexPay tickets (payment_plan_id IS NOT NULL) distinctly from
--     normal full-payment tickets.
alter table public.tickets
  add column if not exists payment_plan_id uuid references public.payment_plans(id) on delete set null;

create index if not exists idx_tickets_payment_plan on public.tickets (payment_plan_id);
