-- FlexPay refunds are paid out manually by an admin via bank transfer. Capture the
-- payout destination on the request so the admin has everything needed to send the money.
alter table public.flexpay_refund_requests
  add column if not exists bank_name text,
  add column if not exists account_number text,
  add column if not exists account_name text;
