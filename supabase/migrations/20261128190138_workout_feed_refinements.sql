alter publication supabase_realtime add table public.app_notifications;

create function app_private.send_workout_invite(session_id uuid, friend_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  sent_at timestamptz := clock_timestamp();
  refreshed uuid;
begin
  if actor is null or friend_id is null or actor = friend_id
    or not app_private.is_friend(actor, friend_id)
    or not exists (
      select 1 from public.workouts w
      where w.id = session_id and w.user_id = actor and w.ended_at is null and w.deleted_at is null
    ) then
    raise exception 'Invitation unavailable';
  end if;

  update public.workout_collaborations
  set status = 'pending', created_at = sent_at
  where host_workout = session_id and inviter_id = actor and invitee_id = friend_id
    and (status = 'declined' or (status = 'pending' and created_at <= sent_at - interval '10 seconds'))
  returning id into refreshed;

  if refreshed is not null then
    update public.app_notifications
    set read_at = null, created_at = sent_at
    where invitation_id = refreshed and recipient_id = friend_id;
  else
    insert into public.workout_collaborations (host_workout, inviter_id, invitee_id, created_at)
    values (session_id, actor, friend_id, sent_at)
    on conflict (host_workout, invitee_id) do nothing;
  end if;
end
$$;

revoke execute on function app_private.send_workout_invite(uuid, uuid) from public, anon;
grant execute on function app_private.send_workout_invite(uuid, uuid) to authenticated;
create function public.send_workout_invite(session_id uuid, friend_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select app_private.send_workout_invite(session_id, friend_id)
$$;
revoke execute on function public.send_workout_invite(uuid, uuid) from public, anon;
grant execute on function public.send_workout_invite(uuid, uuid) to authenticated;

create function app_private.remove_finished_workout(session_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  removed_at timestamptz := clock_timestamp();
  removed_xp integer;
begin
  if actor is null then raise exception 'Workout unavailable'; end if;

  update public.workouts
  set deleted_at = removed_at
  where id = session_id and user_id = actor and ended_at is not null and deleted_at is null;
  if not found then
    if exists (select 1 from public.workouts where id = session_id and user_id = actor and ended_at is not null and deleted_at is not null) then
      return;
    end if;
    raise exception 'Workout unavailable';
  end if;

  update public.posts
  set deleted_at = removed_at
  where workout_id = session_id and user_id = actor and deleted_at is null;

  with removed_events as (
    delete from public.xp_events
    where ref_id = session_id and user_id = actor and source = 'workout'
    returning amount
  )
  select coalesce(sum(amount), 0) into removed_xp from removed_events;

  if removed_xp <> 0 then
    update public.profiles
    set xp = greatest(0, xp - removed_xp),
        level = floor((1 + sqrt(1 + greatest(0, xp - removed_xp) / 25.0)) / 2)::int
    where id = actor;
  end if;
end
$$;

revoke execute on function app_private.remove_finished_workout(uuid) from public, anon;
grant execute on function app_private.remove_finished_workout(uuid) to authenticated;
create function public.remove_finished_workout(session_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select app_private.remove_finished_workout(session_id)
$$;
revoke execute on function public.remove_finished_workout(uuid) from public, anon;
grant execute on function public.remove_finished_workout(uuid) to authenticated;

create function app_private.enforce_attachment_limit()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if coalesce(cardinality(new.photo_urls), 0) <= 3 then return new; end if;
  if tg_op = 'UPDATE' and new.photo_urls <@ old.photo_urls
    and cardinality(new.photo_urls) <= cardinality(old.photo_urls) then
    return new;
  end if;
  raise exception 'Too many attachments' using errcode = '23514';
end
$$;
revoke execute on function app_private.enforce_attachment_limit() from public, anon, authenticated;

create trigger limit_workout_attachments before insert or update of photo_urls on public.workouts
  for each row execute function app_private.enforce_attachment_limit();
create trigger limit_post_attachments before insert or update of photo_urls on public.posts
  for each row execute function app_private.enforce_attachment_limit();
create trigger limit_challenge_attachments before insert or update of photo_urls on public.workout_challenges
  for each row execute function app_private.enforce_attachment_limit();

create or replace function app_private.post_collaborators(post_ids uuid[])
returns table (post_id uuid, user_id uuid)
language sql stable security definer set search_path = '' as $$
  with recursive visible_posts as (
    select p.id as post_id, p.workout_id, p.user_id
    from public.posts p
    join public.workouts w on w.id = p.workout_id and w.deleted_at is null
    where auth.uid() is not null and cardinality(post_ids) <= 20 and p.id = any(post_ids)
      and p.deleted_at is null and p.milestone_key is null
      and app_private.can_view_post(auth.uid(), p.user_id, p.audience, p.discoverable)
  ), group_workouts(post_id, workout_id) as (
    select p.post_id, p.workout_id from visible_posts p
    union
    select g.post_id, neighbor.id
    from group_workouts g
    join public.workout_collaborations c
      on c.status = 'accepted' and g.workout_id in (c.host_workout, c.guest_workout)
    join public.workouts neighbor
      on neighbor.id = case when c.host_workout = g.workout_id then c.guest_workout else c.host_workout end
      and neighbor.deleted_at is null
  )
  select distinct g.post_id, w.user_id
  from group_workouts g
  join public.workouts w on w.id = g.workout_id
  join visible_posts p on p.post_id = g.post_id
  where w.user_id <> p.user_id
$$;

create or replace function app_private.respond_workout_invite(invitation uuid, accept boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  chosen public.workout_collaborations;
  source public.workouts;
  new_workout uuid;
  item record;
  exercise_key text;
begin
  if actor is null or accept is null then raise exception 'Invitation unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 11));
  select * into chosen from public.workout_collaborations where id = invitation and invitee_id = actor for update;
  if not found then raise exception 'Invitation unavailable'; end if;
  if chosen.status <> 'pending' then
    if accept and chosen.status = 'accepted' then return chosen.guest_workout; end if;
    return null;
  end if;
  if not accept then
    update public.workout_collaborations set status = 'declined' where id = chosen.id;
    update public.app_notifications set read_at = now() where invitation_id = chosen.id and recipient_id = actor;
    return null;
  end if;

  if chosen.created_at <= clock_timestamp() - interval '10 seconds' then return null; end if;

  select * into source from public.workouts
    where id = chosen.host_workout and user_id = chosen.inviter_id and ended_at is null and deleted_at is null for share;
  if not found or not app_private.is_friend(actor, chosen.inviter_id) then
    raise exception 'Invitation unavailable';
  end if;
  if exists (select 1 from public.workouts where user_id = actor and ended_at is null and deleted_at is null) then
    raise exception 'Finish your active workout first';
  end if;

  insert into public.workouts (user_id, name, started_at) values (actor, source.name, now()) returning id into new_workout;
  for item in
    select s.exercise_order, s.set_number, s.set_type, s.is_warmup, e.id, e.user_id, e.name, e.muscle_group,
      e.equipment, m.external_id
    from public.workout_sets s
    join public.exercises e on e.id = s.exercise_id and (e.user_id is null or e.user_id = chosen.inviter_id)
    left join public.exercise_media_links m on m.exercise_id = e.id and m.user_id = chosen.inviter_id
    where s.workout_id = source.id and s.user_id = chosen.inviter_id
    order by s.exercise_order, s.set_number
  loop
    exercise_key := item.id;
    if item.user_id is not null then
      exercise_key := actor::text || ':' || coalesce(item.external_id, 'copy:' || md5(item.id));
      insert into public.exercises (id, user_id, name, muscle_group, equipment)
      values (exercise_key, actor, item.name, item.muscle_group, item.equipment)
      on conflict (id) do nothing;
    end if;
    if item.external_id is not null then
      insert into public.exercise_media_links (user_id, exercise_id, external_id)
      values (actor, exercise_key, item.external_id) on conflict (user_id, exercise_id) do nothing;
    end if;
    insert into public.workout_sets (user_id, workout_id, exercise_id, exercise_order, set_number, set_type, is_warmup)
      values (actor, new_workout, exercise_key, item.exercise_order, item.set_number, item.set_type, item.is_warmup);
  end loop;
  update public.workout_collaborations set guest_workout = new_workout, status = 'accepted' where id = chosen.id;
  update public.app_notifications set read_at = now() where invitation_id = chosen.id and recipient_id = actor;
  return new_workout;
end
$$;
