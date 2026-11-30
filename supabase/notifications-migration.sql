-- FOMO Notifications
-- Run once in Supabase SQL Editor after social-migration.sql and engagement-migration.sql.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  notification_type text not null check (notification_type in ('follow','like','comment','reply')),
  poll_id uuid references public.polls(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  constraint notifications_no_self check (recipient_id <> actor_id)
);

create index if not exists notifications_recipient_created_idx
  on public.notifications(recipient_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications(recipient_id, is_read, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications"
  on public.notifications for select to authenticated
  using (auth.uid() = recipient_id);

drop policy if exists "Users mark own notifications read" on public.notifications;
create policy "Users mark own notifications read"
  on public.notifications for update to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

grant select on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;

create or replace function public.create_fomo_notification(
  p_recipient uuid,
  p_actor uuid,
  p_type text,
  p_poll uuid default null,
  p_comment uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_recipient is null or p_actor is null or p_recipient = p_actor then
    return;
  end if;
  if p_type not in ('follow','like','comment','reply') then
    return;
  end if;

  insert into public.notifications(recipient_id,actor_id,notification_type,poll_id,comment_id)
  values(p_recipient,p_actor,p_type,p_poll,p_comment);
end;
$$;

revoke all on function public.create_fomo_notification(uuid,uuid,text,uuid,uuid) from public;

create or replace function public.notify_new_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.create_fomo_notification(new.following_id,new.follower_id,'follow');
  return new;
end;
$$;

drop trigger if exists fomo_notify_follow on public.follows;
create trigger fomo_notify_follow
after insert on public.follows
for each row execute function public.notify_new_follow();

create or replace function public.notify_new_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_owner uuid;
begin
  select user_id into v_owner from public.polls where id = new.poll_id;
  perform public.create_fomo_notification(v_owner,new.user_id,'like',new.poll_id);
  return new;
end;
$$;

drop trigger if exists fomo_notify_like on public.poll_likes;
create trigger fomo_notify_like
after insert on public.poll_likes
for each row execute function public.notify_new_like();

create or replace function public.notify_new_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_parent_owner uuid;
begin
  select user_id into v_owner from public.polls where id = new.poll_id;

  if new.parent_comment_id is null then
    perform public.create_fomo_notification(v_owner,new.user_id,'comment',new.poll_id,new.id);
  else
    select user_id into v_parent_owner from public.comments where id = new.parent_comment_id;
    perform public.create_fomo_notification(v_parent_owner,new.user_id,'reply',new.poll_id,new.id);
  end if;

  return new;
end;
$$;

drop trigger if exists fomo_notify_comment on public.comments;
create trigger fomo_notify_comment
after insert on public.comments
for each row execute function public.notify_new_comment();

create or replace function public.get_my_notification_count()
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::bigint
  from public.notifications
  where recipient_id = auth.uid() and is_read = false;
$$;

revoke all on function public.get_my_notification_count() from public;
grant execute on function public.get_my_notification_count() to authenticated;

-- Enable realtime delivery for the notification unread badge.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;
