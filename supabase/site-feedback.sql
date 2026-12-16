-- One shared feedback inbox for all of Tiffany's sites (Genius, Tiffo, Goyu, Koken...), applied as migration "site_feedback".
-- Anyone can send a note (problem, idea, or something they like), tagged with the site it came from. Only admins can read them.
-- Admins are listed in feedback_admins (add a row by hand in the dashboard; nobody can add themselves).

create table if not exists public.feedback_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.feedback_admins enable row level security;
revoke all on public.feedback_admins from anon, authenticated;
grant select on public.feedback_admins to authenticated;
create policy "Admins see their own admin row" on public.feedback_admins for select to authenticated using (user_id = auth.uid());

create table if not exists public.site_feedback (
  id uuid primary key default gen_random_uuid(),
  site text not null default 'genius' check (site ~ '^[a-z0-9-]{2,30}$'),
  kind text not null default 'problem' check (kind in ('problem', 'idea', 'love', 'other')),
  body text not null check (char_length(btrim(body)) between 3 and 2000),
  email text check (email is null or (char_length(email) <= 200 and email ~ '^\S+@\S+\.\S+$')),
  context jsonb not null default '{}'::jsonb check (pg_column_size(context) <= 2000),
  user_id uuid default auth.uid(),
  status text not null default 'new' check (status in ('new', 'seen', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists site_feedback_created_idx on public.site_feedback (site, created_at desc);
alter table public.site_feedback enable row level security;

revoke all on public.site_feedback from anon, authenticated;
grant insert (site, kind, body, email, context) on public.site_feedback to anon, authenticated;
grant select, delete on public.site_feedback to authenticated;
grant update (status) on public.site_feedback to authenticated;

create policy "Anyone can send feedback" on public.site_feedback for insert to anon, authenticated
  with check (status = 'new' and user_id is not distinct from auth.uid());
create policy "Admins read feedback" on public.site_feedback for select to authenticated
  using (exists (select 1 from public.feedback_admins a where a.user_id = auth.uid()));
create policy "Admins mark feedback" on public.site_feedback for update to authenticated
  using (exists (select 1 from public.feedback_admins a where a.user_id = auth.uid()));
create policy "Admins delete feedback" on public.site_feedback for delete to authenticated
  using (exists (select 1 from public.feedback_admins a where a.user_id = auth.uid()));

-- Spam guard: at most 5 notes per signed-in person per hour, and 120 per hour across all sites.
create or replace function public.site_feedback_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and (select count(*) from public.site_feedback where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_feedback' using errcode = 'P0001';
  end if;
  if (select count(*) from public.site_feedback where created_at > now() - interval '1 hour') >= 120 then
    raise exception 'too_many_feedback' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.site_feedback_rate() from public, anon, authenticated;
drop trigger if exists site_feedback_rate on public.site_feedback;
create trigger site_feedback_rate before insert on public.site_feedback for each row execute function public.site_feedback_rate();
