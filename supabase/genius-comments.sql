-- Resume & Blog Genius: blog comments (applied as migration "genius_comments").
-- Visitors can comment on live posts. Spam guard: length limits, a rate limit, links held for review.
-- Owners see every comment on their own blogs and can approve, hide or delete them, or turn comments off (per blog or per post).

-- Settings live in genius_sites.data (no change to existing tables):
--   data.commentMode: "open" (default) | "review" (hold every comment) | "off"
--   data.commentsOff: [post ids with comments switched off]

create table if not exists public.genius_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.genius_posts(id) on delete cascade,
  site_id uuid not null references public.genius_sites(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  body text not null check (char_length(btrim(body)) between 2 and 2000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now()
);
create index if not exists genius_comments_post_idx on public.genius_comments (post_id, created_at);
create index if not exists genius_comments_site_idx on public.genius_comments (site_id, created_at desc);
alter table public.genius_comments enable row level security;

-- Least privilege: visitors may read the public columns and add a comment, nothing else.
revoke all on public.genius_comments from anon, authenticated;
grant select (id, post_id, name, body, status, created_at) on public.genius_comments to anon;
grant insert (post_id, site_id, name, body) on public.genius_comments to anon;
grant select, insert (post_id, site_id, name, body), delete on public.genius_comments to authenticated;
grant update (status) on public.genius_comments to authenticated;

create policy "Anyone reads approved comments on live posts" on public.genius_comments for select to anon, authenticated
  using (status = 'approved' and exists (select 1 from public.genius_posts p join public.genius_sites s on s.id = p.site_id
    where p.id = genius_comments.post_id and p.published and s.published));
create policy "Owners read comments on their blogs" on public.genius_comments for select to authenticated
  using (exists (select 1 from public.genius_sites s where s.id = genius_comments.site_id and s.user_id = (select auth.uid())));
create policy "Anyone comments on live posts that allow it" on public.genius_comments for insert to anon, authenticated
  with check (exists (select 1 from public.genius_posts p join public.genius_sites s on s.id = p.site_id
    where p.id = genius_comments.post_id and p.site_id = genius_comments.site_id and p.published and s.published
      and coalesce(s.data->>'commentMode', 'open') <> 'off'
      and not (coalesce(s.data->'commentsOff', '[]'::jsonb) ? p.id::text)));
create policy "Owners moderate comments" on public.genius_comments for update to authenticated
  using (exists (select 1 from public.genius_sites s where s.id = genius_comments.site_id and s.user_id = (select auth.uid())))
  with check (exists (select 1 from public.genius_sites s where s.id = genius_comments.site_id and s.user_id = (select auth.uid())));
create policy "Owners delete comments" on public.genius_comments for delete to authenticated
  using (exists (select 1 from public.genius_sites s where s.id = genius_comments.site_id and s.user_id = (select auth.uid())));

-- New comments: decide the status here (a visitor can't choose it), and slow down floods and repeats.
create or replace function public.genius_comment_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare mode text;
begin
  new.status := 'approved'; new.created_at := now(); new.name := btrim(new.name); new.body := btrim(new.body);
  if (select count(*) from public.genius_comments c where c.post_id = new.post_id and c.created_at > now() - interval '2 minutes') >= 6 then
    raise exception 'Lots of comments just now. Please try again in a few minutes.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.genius_comments c where c.site_id = new.site_id and lower(c.body) = lower(new.body) and c.created_at > now() - interval '1 day') then
    raise exception 'That comment is already here.' using errcode = 'P0001';
  end if;
  select coalesce(s.data->>'commentMode', 'open') into mode from public.genius_sites s where s.id = new.site_id;
  if mode = 'review'
     or new.body ~* '(https?://|www\.|\.(com|net|ru|xyz|top|biz|info)\M)'
     or new.body ~* '\m(casino|viagra|crypto|bitcoin|loan|forex|seo services|backlinks?)\M'
     or new.body ~ '(.)\1{9,}' then
    new.status := 'pending';
  end if;
  return new;
end $$;
revoke execute on function public.genius_comment_guard() from public, anon, authenticated;
drop trigger if exists genius_comment_guard on public.genius_comments;
create trigger genius_comment_guard before insert on public.genius_comments for each row execute function public.genius_comment_guard();

-- Moderation can only change the status, never the words or who wrote them.
create or replace function public.genius_comment_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  new.post_id := old.post_id; new.site_id := old.site_id; new.name := old.name; new.body := old.body; new.created_at := old.created_at;
  return new;
end $$;
revoke execute on function public.genius_comment_lock() from public, anon, authenticated;
drop trigger if exists genius_comment_lock on public.genius_comments;
create trigger genius_comment_lock before update on public.genius_comments for each row execute function public.genius_comment_lock();
