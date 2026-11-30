-- FOMO poll media: optional single photo or video per poll.
-- Run once in Supabase SQL Editor.

alter table public.polls
  add column if not exists media_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'poll-media',
  'poll-media',
  true,
  52428800,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update
set public = true,
    file_size_limit = 52428800,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Poll media owners upload" on storage.objects;
create policy "Poll media owners upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'poll-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Poll media is publicly readable" on storage.objects;
create policy "Poll media is publicly readable"
on storage.objects for select to public
using (bucket_id = 'poll-media');

drop policy if exists "Poll media owners delete" on storage.objects;
create policy "Poll media owners delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'poll-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- get_poll_feed returns the media URL with each poll.
drop function if exists public.get_poll_feed();

create function public.get_poll_feed()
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
  my_option_id uuid,
  media_url text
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
    mine.option_id,
    p.media_url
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
