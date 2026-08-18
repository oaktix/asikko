-- ============================================================================
-- FlexPay Rider / Pocket — let someone else pay an installment.
--
-- The plan holder can enable a shareable "rider link". A rider (no ASIKKO
-- account required) opens the link, sees the plan's remaining balance, pays an
-- installment, and their name/email is recorded against that installment so the
-- holder can see who contributed.
-- ============================================================================

-- Rider switch + shareable token on the plan.
alter table public.payment_plans
  add column if not exists rider_enabled boolean not null default false;

alter table public.payment_plans
  add column if not exists rider_token text;

create unique index if not exists idx_payment_plans_rider_token
  on public.payment_plans (rider_token) where rider_token is not null;

-- Who actually paid each installment (rider vs. the plan holder) + a note.
alter table public.payment_plan_installments
  add column if not exists paid_by_user_id uuid references public.profiles(id) on delete set null;

alter table public.payment_plan_installments
  add column if not exists paid_by_name text;      -- "Paid by Aunty Ngozi"

alter table public.payment_plan_installments
  add column if not exists paid_by_email text;     -- rider's email (public landing page)