-- FOMO comment and reply likes
-- Run once in Supabase SQL Editor.

create table if not exists public.comment_likes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint comment_likes_unique_user unique (comment_id, user_id)
);

create index if not exists comment_likes_comment_idx
  on public.comment_likes(comment_id);

alter table public.comment_likes enable row level security;

drop policy if exists "Users can read their own comment likes" on public.comment_likes;
create policy "Users can read their own comment likes"
  on public.comment_likes for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can like comments as themselves" on public.comment_likes;
create policy "Users can like comments as themselves"
  on public.comment_likes for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can unlike comments as themselves" on public.comment_likes;
create policy "Users can unlike comments as themselves"
  on public.comment_likes for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, delete on public.comment_likes to authenticated;

-- Return aggregate like counts and the signed-in user's state without exposing liker IDs.
create or replace function public.get_comment_like_stats(p_poll_id uuid)
returns table (comment_id uuid, likes_count bigint, my_liked boolean)
language sql
stable
security definer
set search_path = public
as $$
  select c.id,
         count(cl.id)::bigint,
         coalesce(bool_or(cl.user_id = auth.uid()), false)
  from public.comments c
  left join public.comment_likes cl on cl.comment_id = c.id
  where c.poll_id = p_poll_id
  group by c.id;
$$;

revoke all on function public.get_comment_like_stats(uuid) from public;
grant execute on function public.get_comment_like_stats(uuid) to anon, authenticated;
