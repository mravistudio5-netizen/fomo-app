-- FOMO Likes + Comments + Replies migration
-- Run once in Supabase SQL Editor after the existing schema and social migrations.

create table if not exists public.poll_likes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint poll_likes_unique_user unique (poll_id, user_id)
);

create index if not exists poll_likes_poll_created_idx
  on public.poll_likes (poll_id, created_at desc);

alter table public.poll_likes enable row level security;

drop policy if exists "Users can read their own poll likes" on public.poll_likes;
create policy "Users can read their own poll likes"
  on public.poll_likes for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can like as themselves" on public.poll_likes;
create policy "Users can like as themselves"
  on public.poll_likes for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can unlike as themselves" on public.poll_likes;
create policy "Users can unlike as themselves"
  on public.poll_likes for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, delete on public.poll_likes to authenticated;

-- Extend existing comments table to support one-level replies.
alter table public.comments
  add column if not exists parent_comment_id uuid
  references public.comments(id) on delete cascade;

create index if not exists comments_parent_created_idx
  on public.comments (parent_comment_id, created_at asc);

-- Replace insert policy so a reply must target a comment on the same poll.
drop policy if exists "authenticated add comments" on public.comments;
drop policy if exists "Users can add comments and replies" on public.comments;
create policy "Users can add comments and replies"
  on public.comments for insert to authenticated
  with check (
    auth.uid() = user_id
    and (
      parent_comment_id is null
      or exists (
        select 1 from public.comments parent
        where parent.id = parent_comment_id
          and parent.poll_id = comments.poll_id
          and parent.parent_comment_id is null
      )
    )
  );

-- Return aggregate counts and the current user's like state without exposing liker IDs.
create or replace function public.get_poll_engagement(p_poll_id uuid)
returns table (likes_count bigint, comments_count bigint, my_liked boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.poll_likes l where l.poll_id = p_poll_id),
    (select count(*) from public.comments c where c.poll_id = p_poll_id),
    exists (
      select 1 from public.poll_likes l
      where l.poll_id = p_poll_id and l.user_id = auth.uid()
    );
$$;

revoke all on function public.get_poll_engagement(uuid) from public;
grant execute on function public.get_poll_engagement(uuid) to anon, authenticated;

-- Explicitly keep direct comment reads public and writes authenticated only.
grant select on public.comments to anon, authenticated;
grant insert, delete on public.comments to authenticated;
