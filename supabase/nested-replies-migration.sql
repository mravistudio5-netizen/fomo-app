-- FOMO nested replies + @mention identity
-- Run once in Supabase SQL Editor. Existing comments and replies remain intact.

create or replace function public.add_poll_comment(
  p_poll_id uuid,
  p_body text,
  p_parent_comment_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_comment_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in to comment';
  end if;

  if p_body is null or char_length(trim(p_body)) < 1 or char_length(trim(p_body)) > 500 then
    raise exception 'Comment must be 1–500 characters';
  end if;

  if not exists (
    select 1 from public.polls p
    where p.id = p_poll_id and p.status = 'active'
  ) then
    raise exception 'This poll is not available';
  end if;

  -- Any existing comment/reply in this poll may be replied to.
  -- New rows can only point to older rows, so cycles cannot be created.
  if p_parent_comment_id is not null and not exists (
    select 1 from public.comments parent
    where parent.id = p_parent_comment_id
      and parent.poll_id = p_poll_id
  ) then
    raise exception 'Reply target is invalid';
  end if;

  insert into public.comments(poll_id,user_id,body,parent_comment_id)
  values(p_poll_id,v_user_id,trim(p_body),p_parent_comment_id)
  returning id into v_comment_id;

  return v_comment_id;
end;
$$;

revoke all on function public.add_poll_comment(uuid,text,uuid) from public;
grant execute on function public.add_poll_comment(uuid,text,uuid) to authenticated;
