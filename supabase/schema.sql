-- FOMO production-minded starter schema.
-- Run this entire file in Supabase SQL Editor. Uses RLS and a transactional vote RPC.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'FOMO User' check (char_length(display_name) between 1 and 40),
  preferred_language text not null default 'en' check (preferred_language in ('en','hi','mr')),
  created_at timestamptz not null default now()
);

create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  question text not null check (char_length(question) between 8 and 180),
  category text not null default 'lifestyle' check (category in ('fashion','food','tech','lifestyle','local')),
  language text not null default 'en' check (language in ('en','hi','mr')),
  status text not null default 'active' check (status in ('active','closed','removed')),
  created_at timestamptz not null default now(),
  closes_at timestamptz
);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  position smallint not null check (position in (1,2)),
  unique (poll_id, position)
);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (poll_id, user_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 300),
  status text not null default 'pending' check (status in ('pending','reviewed','actioned')),
  created_at timestamptz not null default now()
);

create index if not exists polls_created_at_idx on public.polls(created_at desc);
create index if not exists polls_category_created_idx on public.polls(category, created_at desc);
create index if not exists options_poll_id_idx on public.poll_options(poll_id);
create index if not exists votes_poll_id_idx on public.votes(poll_id);
create index if not exists comments_poll_id_idx on public.comments(poll_id, created_at);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email,'@',1), 'FOMO User'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.votes enable row level security;
alter table public.comments enable row level security;
alter table public.reports enable row level security;

drop policy if exists "profiles public read" on public.profiles;
create policy "profiles public read" on public.profiles for select using (true);
drop policy if exists "profile owner update" on public.profiles;
create policy "profile owner update" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "active polls public read" on public.polls;
create policy "active polls public read" on public.polls for select using (status = 'active' or auth.uid() = user_id);
drop policy if exists "authenticated create polls" on public.polls;
create policy "authenticated create polls" on public.polls for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "owner update own polls" on public.polls;
create policy "owner update own polls" on public.polls for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "owner delete own polls" on public.polls;
create policy "owner delete own polls" on public.polls for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "poll options public read" on public.poll_options;
create policy "poll options public read" on public.poll_options for select using (true);
drop policy if exists "poll owner inserts options" on public.poll_options;
create policy "poll owner inserts options" on public.poll_options for insert to authenticated
with check (exists(select 1 from public.polls p where p.id = poll_id and p.user_id = auth.uid()));

drop policy if exists "votes public read" on public.votes;
create policy "votes public read" on public.votes for select using (true);
-- No direct client insert/update/delete policies on votes. Vote only through RPC.

drop policy if exists "comments public read" on public.comments;
create policy "comments public read" on public.comments for select using (true);
drop policy if exists "authenticated add comments" on public.comments;
create policy "authenticated add comments" on public.comments for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "owner delete own comments" on public.comments;
create policy "owner delete own comments" on public.comments for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "authenticated report poll" on public.reports;
create policy "authenticated report poll" on public.reports for insert to authenticated with check (auth.uid() = reporter_id);
drop policy if exists "reporter reads own reports" on public.reports;
create policy "reporter reads own reports" on public.reports for select to authenticated using (auth.uid() = reporter_id);

create or replace function public.cast_vote(p_poll_id uuid, p_option_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'You must sign in to vote';
  end if;

  if not exists (
    select 1 from public.poll_options o
    join public.polls p on p.id = o.poll_id
    where o.id = p_option_id and p.id = p_poll_id
      and p.status = 'active'
      and (p.closes_at is null or p.closes_at > now())
  ) then
    raise exception 'This poll option is not available';
  end if;

  insert into public.votes (poll_id, option_id, user_id)
  values (p_poll_id, p_option_id, v_user_id);
exception
  when unique_violation then
    raise exception 'You have already voted in this poll';
end;
$$;

revoke all on function public.cast_vote(uuid,uuid) from public;
grant execute on function public.cast_vote(uuid,uuid) to authenticated;

grant select on public.profiles, public.polls, public.poll_options, public.votes, public.comments to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant insert, update, delete on public.polls to authenticated;
grant insert on public.poll_options to authenticated;
grant insert, delete on public.comments to authenticated;
grant insert on public.reports to authenticated;

-- Create a poll and its two options atomically.
create or replace function public.create_poll(p_question text, p_option_a text, p_option_b text, p_category text default 'lifestyle', p_language text default 'en')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_poll_id uuid;
begin
  if v_user_id is null then raise exception 'Sign in to create a poll'; end if;
  if char_length(trim(p_question)) < 8 or char_length(trim(p_question)) > 180 then raise exception 'Question must be 8–180 characters'; end if;
  if char_length(trim(p_option_a)) < 1 or char_length(trim(p_option_a)) > 80 then raise exception 'Option A must be 1–80 characters'; end if;
  if char_length(trim(p_option_b)) < 1 or char_length(trim(p_option_b)) > 80 then raise exception 'Option B must be 1–80 characters'; end if;
  if p_category not in ('fashion','food','tech','lifestyle','local') then raise exception 'Invalid category'; end if;
  if p_language not in ('en','hi','mr') then raise exception 'Invalid language'; end if;

  insert into public.polls(user_id,question,category,language)
  values(v_user_id,trim(p_question),p_category,p_language)
  returning id into v_poll_id;

  insert into public.poll_options(poll_id,label,position)
  values(v_poll_id,trim(p_option_a),1),(v_poll_id,trim(p_option_b),2);

  return v_poll_id;
end;
$$;

revoke all on function public.create_poll(text,text,text,text,text) from public;
grant execute on function public.create_poll(text,text,text,text,text) to authenticated;


-- Security hardening: do not expose individual voter IDs through the public API.
drop policy if exists "votes public read" on public.votes;
revoke select on public.votes from anon, authenticated;

create or replace function public.get_poll_feed()
returns table (
  id uuid,
  user_id uuid,
  question text,
  category text,
  created_at timestamptz,
  option_a_id uuid,
  option_a_label text,
  option_b_id uuid,
  option_b_label text,
  votes_a bigint,
  votes_b bigint,
  my_option_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.user_id,
    p.question,
    p.category,
    p.created_at,
    oa.id,
    oa.label,
    ob.id,
    ob.label,
    coalesce(stats.votes_a, 0)::bigint,
    coalesce(stats.votes_b, 0)::bigint,
    mine.option_id
  from public.polls p
  join public.poll_options oa on oa.poll_id = p.id and oa.position = 1
  join public.poll_options ob on ob.poll_id = p.id and ob.position = 2
  left join lateral (
    select
      count(*) filter (where v.option_id = oa.id) as votes_a,
      count(*) filter (where v.option_id = ob.id) as votes_b
    from public.votes v
    where v.poll_id = p.id
  ) stats on true
  left join lateral (
    select v.option_id
    from public.votes v
    where v.poll_id = p.id and v.user_id = auth.uid()
    limit 1
  ) mine on true
  where p.status = 'active'
  order by p.created_at desc
  limit 50;
$$;

revoke all on function public.get_poll_feed() from public;
grant execute on function public.get_poll_feed() to anon, authenticated;
