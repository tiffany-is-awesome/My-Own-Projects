-- Resume & Blog Genius: saved sites (resumes + blogs) and blog posts.
-- Applied 15 Dec 2026 to the shared project (migrations "genius_tables", "genius_public_read_grants" and "genius_versions").
-- Safe to read top to bottom; it describes exactly what is live.

-- 1) Sites: one row per resume or blog. Its live link is genius/view.html?s=<slug>.
create table if not exists public.genius_sites (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('resume','blog')),
  slug       text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  title      text not null default '' check (char_length(title) <= 120),
  template   text not null default 'classic' check (template ~ '^[a-z0-9-]{1,30}$'),
  data       jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 200000),
  published  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists genius_sites_user_idx on public.genius_sites (user_id);

-- 2) Blog posts belong to a blog site. Live link: view.html?s=<site slug>&p=<post slug>.
create table if not exists public.genius_posts (
  id           uuid primary key default gen_random_uuid(),
  site_id      uuid not null references public.genius_sites(id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title        text not null default '' check (char_length(title) <= 200),
  slug         text not null check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$'),
  excerpt      text not null default '' check (char_length(excerpt) <= 400),
  body         text not null default '' check (char_length(body) <= 100000),
  cover_url    text not null default '' check (char_length(cover_url) <= 500),
  published    boolean not null default false,
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (site_id, slug)
);
create index if not exists genius_posts_site_idx on public.genius_posts (site_id);
create index if not exists genius_posts_user_idx on public.genius_posts (user_id);

-- 3) Housekeeping triggers: bump updated_at, stamp the first publish date, block reserved addresses.
create or replace function public.genius_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_table_name = 'genius_posts' then
    if new.published and new.published_at is null then
      new.published_at := now();
    end if;
  end if;
  return new;
end $$;

create or replace function public.genius_reserved_slug() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.slug in ('admin','api','app','auth','blog','dashboard','edit','editor','help','login',
                  'logout','new','null','resume','root','settings','signin','signup','support',
                  'undefined','view','www') then
    raise exception 'That address is reserved. Please pick another.' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists genius_sites_touch on public.genius_sites;
create trigger genius_sites_touch before insert or update on public.genius_sites for each row execute function public.genius_touch();
drop trigger if exists genius_posts_touch on public.genius_posts;
create trigger genius_posts_touch before insert or update on public.genius_posts for each row execute function public.genius_touch();
drop trigger if exists genius_sites_reserved on public.genius_sites;
create trigger genius_sites_reserved before insert or update of slug on public.genius_sites for each row execute function public.genius_reserved_slug();

-- 4) Row Level Security: owners do everything with their own rows; anyone may read what is published.
alter table public.genius_sites enable row level security;
alter table public.genius_posts enable row level security;

create policy "Owners read own sites"   on public.genius_sites for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add sites"        on public.genius_sites for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change own sites" on public.genius_sites for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete own sites" on public.genius_sites for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Anyone reads live sites" on public.genius_sites for select to anon, authenticated using (published);

create policy "Owners read own posts"   on public.genius_posts for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add posts"        on public.genius_posts for insert to authenticated with check (
  (select auth.uid()) = user_id and exists (select 1 from public.genius_sites s where s.id = site_id and s.user_id = (select auth.uid())));
create policy "Owners change own posts" on public.genius_posts for update to authenticated using ((select auth.uid()) = user_id) with check (
  (select auth.uid()) = user_id and exists (select 1 from public.genius_sites s where s.id = site_id and s.user_id = (select auth.uid())));
create policy "Owners delete own posts" on public.genius_posts for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Anyone reads live posts" on public.genius_posts for select to anon, authenticated using (
  published and exists (select 1 from public.genius_sites s where s.id = site_id and s.published));

-- 5) Least privilege. TRUNCATE ignores RLS, and visitors only need to read a few columns
--    (never user_id, so nobody can map live sites to account ids).
revoke truncate, trigger, references on public.genius_sites, public.genius_posts from anon, authenticated;
revoke all on public.genius_sites, public.genius_posts from anon;
grant select (id, kind, slug, title, template, data, published, updated_at) on public.genius_sites to anon;
grant select (id, site_id, title, slug, excerpt, body, cover_url, published, published_at, updated_at) on public.genius_posts to anon;

-- 6) Version history: snapshots of a site (and, for blogs, its posts). Private to the owner, never public.
create table if not exists public.genius_versions (
  id         uuid primary key default gen_random_uuid(),
  site_id    uuid not null references public.genius_sites(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label      text not null default '' check (char_length(label) <= 80),
  auto       boolean not null default true,
  template   text not null default 'classic' check (template ~ '^[a-z0-9-]{1,30}$'),
  data       jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 200000),
  posts      jsonb not null default '[]'::jsonb check (pg_column_size(posts) <= 1000000),
  created_at timestamptz not null default now()
);
create index if not exists genius_versions_site_idx on public.genius_versions (site_id, created_at desc);
create index if not exists genius_versions_user_idx on public.genius_versions (user_id);

alter table public.genius_versions enable row level security;
create policy "Owners read own versions"   on public.genius_versions for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add versions"        on public.genius_versions for insert to authenticated with check (
  (select auth.uid()) = user_id and exists (select 1 from public.genius_sites s where s.id = site_id and s.user_id = (select auth.uid())));
create policy "Owners rename own versions" on public.genius_versions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete own versions" on public.genius_versions for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.genius_versions from anon;
revoke truncate, trigger, references on public.genius_versions from authenticated;

-- 7) Pictures people upload (backgrounds, photos, post images). Migration "genius_media_bucket".
--    Public bucket so live sites can show them; each person can only list, add and delete files in their own folder (<user id>/...).
--    The editor shrinks pictures before upload (max 1600px), and the bucket refuses files over 2 MB or that aren't images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('genius-media', 'genius-media', true, 2097152, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;
create policy "Genius: list own pictures" on storage.objects for select to authenticated
  using (bucket_id = 'genius-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Genius: add own pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'genius-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Genius: delete own pictures" on storage.objects for delete to authenticated
  using (bucket_id = 'genius-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 8) Private details (migration "genius_private", 15 Dec 2026). Contact details a person marks private
--    live here instead of in genius_sites.data, so the public API never returns them. Owner-only.
create table if not exists public.genius_private (
  site_id    uuid primary key references public.genius_sites(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists genius_private_user_idx on public.genius_private (user_id);
alter table public.genius_private enable row level security;
create policy "Owners read own private details"   on public.genius_private for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add private details"        on public.genius_private for insert to authenticated with check (
  (select auth.uid()) = user_id and exists (select 1 from public.genius_sites s where s.id = site_id and s.user_id = (select auth.uid())));
create policy "Owners change own private details" on public.genius_private for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete own private details" on public.genius_private for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.genius_private from anon;
revoke truncate, trigger, references on public.genius_private from authenticated;

-- 9) Team editing (migrations "genius_team_editing", "genius_team_versions_owner_read", "genius_members_grants", 16 Dec 2026).
--    Owners invite helpers by email (genius_members). genius_priv.is_member() (security definer, not in the API schema)
--    lets editors read/update shared sites and posts and save versions; a trigger keeps user_id, slug, published and kind
--    owner-only. Helpers never see genius_private. Full SQL is in the migration history.

-- 10) Newsletter subscribers (migration "genius_subscribers", 16 Dec 2026).
--     Visitors (anon or signed in) may only INSERT (site_id, email) for a published blog; owners read and delete their list.
--     Emails are lowercased and checked; unique (site_id, email), so a repeat sign-up returns 23505 ("already on the list").
--     Full SQL is in the migration history.
