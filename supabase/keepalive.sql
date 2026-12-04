-- Keep-alive for the free Supabase plan (paused after a week of low activity).
-- One row, one timestamp. Nobody can read or change the table directly (RLS on, no policies);
-- the only way in is public.keepalive(), which just stamps the time. No user data is touched.
create table if not exists public.keepalive (
  id int primary key default 1 check (id = 1),
  pinged_at timestamptz not null default now(),
  pings bigint not null default 0
);
alter table public.keepalive enable row level security;
revoke all on public.keepalive from anon, authenticated;

create or replace function public.keepalive()
returns timestamptz
language sql
security definer
set search_path = ''
as $$
  insert into public.keepalive (id, pinged_at, pings) values (1, now(), 1)
  on conflict (id) do update set pinged_at = now(), pings = public.keepalive.pings + 1
  returning pinged_at;
$$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon;
-- The security advisor flags this (a SECURITY DEFINER function callable without signing in). That's intended:
-- it takes no input and can only update this one timestamp row.
comment on function public.keepalive() is 'Intentionally callable without signing in: takes no input and only stamps the time in public.keepalive (one row). Used by the GitHub keep-alive job so the free project is not paused.';
