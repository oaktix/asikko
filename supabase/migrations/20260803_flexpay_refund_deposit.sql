-- The initial FlexPay payment (reservation deposit) is non-refundable. Record the
-- deposit amount on each refund request so the approved-refund breakdown is stable
-- (refundable = total paid - reservation deposit - processing fees).
alter table public.flexpay_refund_requests
  add column if not exists reservation_deposit numeric(12,2);
