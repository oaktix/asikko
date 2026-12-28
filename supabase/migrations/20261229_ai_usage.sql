-- Daily limits for paid AI calls. Written only by the server. Safe to re-run.
create table if not exists public.ai_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  day date not null default ((now() at time zone 'Africa/Lagos')::date),
  used integer not null default 0,
  primary key (user_id, kind, day)
);
alter table public.ai_usage enable row level security;

create or replace function public.consume_ai_quota(p_user_id uuid, p_kind text, p_limit integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_used integer;
begin
  insert into public.ai_usage as a (user_id, kind, used) values (p_user_id, p_kind, 1)
  on conflict (user_id, kind, day) do update set used = a.used + 1 where a.used < p_limit
  returning a.used into v_used;
  return v_used is not null;
end; $$;

revoke all on function public.consume_ai_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, text, integer) to service_role;
notify pgrst, 'reload schema';
