-- Goyu's AI stylist (Claude, via the goyu-ai Edge Function): per-person daily counts and an overall daily budget,
-- so the site owner's bill stays small. Applied to the Supabase project on 2026-12-27.
create table if not exists public.goyu_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  n integer not null default 0,
  primary key (user_id, day)
);
alter table public.goyu_ai_usage enable row level security;
-- no policies: visitors can't read or write it; only the server function (service role) can.
revoke all on public.goyu_ai_usage from anon, authenticated;

-- Count one AI request, if allowed. Returns 'ok', 'user_limit' or 'budget'.
create or replace function public.goyu_ai_take(p_user uuid, p_limit integer, p_budget integer)
returns text language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'utc')::date;
  total integer;
  mine integer;
begin
  perform pg_advisory_xact_lock(hashtext('goyu_ai_take'));
  select coalesce(sum(n), 0) into total from goyu_ai_usage where day = today;
  if total >= p_budget then return 'budget'; end if;
  select coalesce(n, 0) into mine from goyu_ai_usage where user_id = p_user and day = today;
  if coalesce(mine, 0) >= p_limit then return 'user_limit'; end if;
  insert into goyu_ai_usage (user_id, day, n) values (p_user, today, 1)
    on conflict (user_id, day) do update set n = goyu_ai_usage.n + 1;
  return 'ok';
end;
$$;
revoke all on function public.goyu_ai_take(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.goyu_ai_take(uuid, integer, integer) to service_role;
