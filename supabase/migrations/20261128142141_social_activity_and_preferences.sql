alter table public.profiles add column hide_finances boolean not null default false;

alter table public.workout_challenges add column photo_urls text[] not null default '{}'
  check (cardinality(photo_urls) <= 6 and array_position(photo_urls, null) is null);
grant update (name, description, starts_on, duration_days, photo_urls), delete on public.workout_challenges to authenticated;
create policy "Owners can edit challenges" on public.workout_challenges for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
create policy "Owners can delete challenges" on public.workout_challenges for delete to authenticated
  using (created_by = (select auth.uid()));

create function public.list_workout_challenges_with_photos(page_offset integer default 0, featured_id uuid default null)
returns setof jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'description', c.description, 'starts_on', c.starts_on,
    'ends_on', c.ends_on, 'duration_days', c.duration_days, 'photo_urls', c.photo_urls,
    'participant_count', 1 + (select count(*) from public.workout_challenge_members m where m.challenge_id = c.id),
    'active_days', case when c.created_by = me.id or membership.user_id is not null then (
      select count(distinct (w.ended_at at time zone 'America/Sao_Paulo')::date)
      from public.workouts w where w.user_id = me.id and w.deleted_at is null
        and w.ended_at >= (c.starts_on::timestamp at time zone 'America/Sao_Paulo')
        and w.ended_at < (c.ends_on::timestamp at time zone 'America/Sao_Paulo')
    ) else 0 end,
    'joined', c.created_by = me.id or membership.user_id is not null,
    'is_creator', c.created_by = me.id,
    'closed', c.ends_on <= (now() at time zone 'America/Sao_Paulo')::date
  )
  from (
    select * from public.workout_challenges
    order by (id = featured_id) desc nulls last, created_at desc, id desc
    limit 20 offset greatest(page_offset, 0)
  ) c
  cross join (select auth.uid() as id) me
  left join public.workout_challenge_members membership on membership.challenge_id = c.id and membership.user_id = me.id
  where me.id is not null
  order by (c.id = featured_id) desc nulls last, c.created_at desc, c.id desc
$$;
revoke execute on function public.list_workout_challenges_with_photos(integer, uuid) from public, anon;
grant execute on function public.list_workout_challenges_with_photos(integer, uuid) to authenticated;

create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;

alter table public.posts add column audience text
  check (audience in ('everyone', 'club_friends', 'friends'));

create function app_private.is_friend(viewer uuid, author uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.follows f where f.follower_id = viewer and f.following_id = author)
     and exists (select 1 from public.follows f where f.follower_id = author and f.following_id = viewer)
$$;

create function app_private.shares_club(viewer uuid, author uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.communities c
    where (c.owner_id = viewer or exists (
      select 1 from public.community_members m where m.community_id = c.id and m.user_id = viewer
    )) and (c.owner_id = author or exists (
      select 1 from public.community_members m where m.community_id = c.id and m.user_id = author
    ))
  )
$$;

create function app_private.can_view_post(viewer uuid, author uuid, audience text, explore boolean)
returns boolean language sql stable security invoker set search_path = '' as $$
  select viewer is not null and (
    viewer = author or audience = 'everyone'
    or (audience = 'club_friends' and app_private.shares_club(viewer, author))
    or (audience in ('friends', 'club_friends') and app_private.is_friend(viewer, author))
    or (audience is null and (explore or exists (
      select 1 from public.follows f where f.follower_id = viewer and f.following_id = author
    )))
  )
$$;

create policy "Read posts shared with friends and clubs" on public.posts for select to authenticated
  using (audience is not null and deleted_at is null and milestone_key is null
    and app_private.can_view_post((select auth.uid()), user_id, audience, discoverable));
create policy "Respect chosen post audience" on public.posts as restrictive for select to authenticated
  using (audience is null or app_private.can_view_post((select auth.uid()), user_id, audience, discoverable));

create or replace function public.in_friends_feed(public.posts)
returns boolean language sql stable security invoker set search_path = '' as $$
  select $1.user_id = (select auth.uid())
    or exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = $1.user_id)
    or ($1.audience = 'club_friends' and app_private.shares_club((select auth.uid()), $1.user_id))
$$;

create function app_private.summed_habit_streak(target uuid)
returns bigint language sql stable security invoker set search_path = '' as $$
  with recursive clock as (
    select (now() at time zone 'America/Sao_Paulo')::date as today
  ), days as (
    select h.id, h.weekdays, (h.created_at at time zone 'America/Sao_Paulo')::date as first_day,
      clock.today as day, true as keep_going, false as completed
    from public.habits h cross join clock
    where h.user_id = target and h.deleted_at is null and h.archived_at is null and cardinality(h.weekdays) > 0
    union all
    select d.id, d.weekdays, d.first_day, d.day - 1, found.log_date is not null or
      not (extract(dow from d.day)::int = any(d.weekdays)) or d.day = clock.today,
      found.log_date is not null and extract(dow from d.day)::int = any(d.weekdays)
    from days d cross join clock
    left join public.habit_logs found on found.habit_id = d.id and found.log_date = d.day
    where d.keep_going and d.day >= d.first_day
  )
  select count(*) from days where completed
$$;
revoke execute on function app_private.summed_habit_streak(uuid) from public;

create function public.publish_post_with_audience(
  draft_id uuid, post_caption text, selected_photos text[], post_audience text,
  activity_category text, activity_name text, activity_minutes integer, activity_distance numeric
)
returns text[] language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved_photos text[];
  session_id uuid;
  finished_at timestamptz := now();
  photo_pattern text := '^https?://[^/?#]+/storage/v1/object/public/post-media/' ||
    actor || '/' || draft_id || '-[0-9a-f-]{36}[.]jpg$';
begin
  if actor is null or draft_id is null or post_audience is null or post_audience not in ('everyone', 'club_friends', 'friends') then raise exception 'Post unavailable'; end if;

  -- Serialize retries of the same draft so a successful request can reuse its attachments.
  perform pg_advisory_xact_lock(hashtextextended(draft_id::text, 0));
  select p.photo_urls into saved_photos from public.posts p where p.id = draft_id and p.user_id = actor;
  if found then return saved_photos; end if;

  if length(coalesce(post_caption, '')) > 1500 or
    selected_photos is null or cardinality(selected_photos) > 6 or
    exists (select 1 from unnest(selected_photos) p where p is null or length(p) > 2048 or p !~ photo_pattern)
  then
    raise exception 'Invalid post';
  end if;

  if activity_category is not null then
    if (activity_minutes is not null and activity_minutes not between 1 and 1440) or
      (activity_minutes is null and activity_distance is not null) or
      length(trim(activity_name)) > 80
    then
      raise exception 'Invalid activity';
    end if;
    session_id := draft_id;
    insert into public.workouts (id, user_id, name, started_at, ended_at, activity_category, distance_km, photo_url, photo_urls)
      values (session_id, actor, coalesce(nullif(trim(activity_name), ''), trim(activity_category)),
        finished_at - make_interval(mins => coalesce(activity_minutes, 0)),
        finished_at, trim(activity_category), activity_distance, selected_photos[1], selected_photos);
  elsif nullif(trim(post_caption), '') is null and cardinality(selected_photos) = 0 then
    raise exception 'Empty post';
  end if;

  insert into public.posts (id, user_id, workout_id, caption, photo_url, photo_urls, discoverable, audience)
    values (draft_id, actor, session_id, nullif(trim(post_caption), ''), selected_photos[1], selected_photos, post_audience = 'everyone', post_audience);
  return selected_photos;
end
$$;


revoke execute on function public.publish_post_with_audience(uuid, text, text[], text, text, text, integer, numeric) from public, anon;
grant execute on function public.publish_post_with_audience(uuid, text, text[], text, text, text, integer, numeric) to authenticated;

create or replace function public.read_profile_activity(viewer uuid, target uuid)
returns jsonb language sql stable set search_path = '' as $$
  with profile as (
    select p.id, p.share_profile_details, p.id = viewer or p.share_profile_details as can_read
    from public.profiles p where p.id = target
  ), bounds as (
    select date_trunc('week', now() at time zone 'America/Sao_Paulo') as current_week
  ), workouts as (
    select w.id, w.name, w.ended_at, w.photo_url,
      greatest(extract(epoch from (w.ended_at - w.started_at)) - coalesce(w.paused_seconds, 0), 0)::int as seconds
    from public.workouts w join profile p on p.id = w.user_id and p.can_read
    where w.ended_at is not null and w.deleted_at is null
  ), visible_workouts as (
    select w.* from workouts w
    where viewer = target or exists (
      select 1 from public.posts shared
      
      where shared.workout_id = w.id and shared.user_id = target and app_private.can_view_post(viewer, shared.user_id, shared.audience, shared.discoverable)
        and shared.deleted_at is null and shared.milestone_key is null
    )
  ), week_volume as (
    select (w.ended_at at time zone 'America/Sao_Paulo')::date as day,
      count(*) as workouts, sum(v.volume) as volume, sum(w.seconds) as seconds
    from workouts w cross join bounds b
    cross join lateral (
      select coalesce(sum(s.weight_kg * s.reps), 0) as volume
      from public.workout_sets s
      where s.workout_id = w.id and s.user_id = target and s.completed
    ) v
    where w.ended_at >= (b.current_week at time zone 'America/Sao_Paulo')
      and w.ended_at < ((b.current_week + interval '1 week') at time zone 'America/Sao_Paulo')
    group by (w.ended_at at time zone 'America/Sao_Paulo')::date
  ), recent as (
    select * from visible_workouts order by ended_at desc, id desc limit 6
  ), posts as (
    select f.id, f.created_at, f.photo_url, f.caption, f.workout_id, w.name as workout_name
    from public.posts f
    join profile p on p.id = f.user_id
    left join public.workouts w on w.id = f.workout_id and w.user_id = f.user_id and w.ended_at is not null and w.deleted_at is null
    where f.deleted_at is null and (f.milestone_key is null or p.can_read)
      and app_private.can_view_post(viewer, f.user_id, f.audience, f.discoverable)
    order by f.created_at desc, f.id desc limit 12
  ), photos as (
    select p.photo_url as url, coalesce(p.workout_name, 'Foto publicada') as name, p.created_at as at
    from posts p where p.photo_url is not null and viewer <> target
    union all
    select w.photo_url, w.name, w.ended_at from workouts w where w.photo_url is not null and viewer = target
  )
  select jsonb_build_object(
    'workoutCount', case when p.can_read then (select count(*) from workouts) end,
    'streak', case when p.can_read then app_private.summed_habit_streak(target) end,
    'followers', (select count(*) from public.follows f where f.following_id = target),
    'following', (select count(*) from public.follows f where f.follower_id = target),
    'weeks', case when p.can_read then (
      select jsonb_agg(jsonb_build_object('date', d.week::date, 'seconds', coalesce((
        select sum(w.seconds) from workouts w where w.ended_at >= (d.week at time zone 'America/Sao_Paulo')
          and w.ended_at < ((d.week + interval '1 week') at time zone 'America/Sao_Paulo')
      ), 0)) order by d.week)
      from generate_series(b.current_week - interval '5 weeks', b.current_week, interval '1 week') d(week)
    ) else '[]'::jsonb end,
    'weekVolume', case when p.can_read then (
      select jsonb_agg(jsonb_build_object('date', d.day::date,
        'volume', coalesce(v.volume, 0), 'workouts', coalesce(v.workouts, 0), 'seconds', coalesce(v.seconds, 0)) order by d.day)
      from generate_series(b.current_week, b.current_week + interval '6 days', interval '1 day') d(day)
      left join week_volume v on v.day = d.day::date
    ) else '[]'::jsonb end,
    'photos', coalesce((select jsonb_agg(to_jsonb(photo) order by photo.at desc)
      from (select * from photos order by at desc limit 6) photo), '[]'::jsonb),
    'workouts', coalesce((select jsonb_agg(jsonb_build_object(
      'id', w.id, 'name', w.name, 'ended_at', w.ended_at, 'seconds', w.seconds,
      'volume', coalesce((select sum(s.weight_kg * s.reps) from public.workout_sets s
        where s.workout_id = w.id and s.completed), 0),
      'exercises', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'sets', x.sets) order by x.exercise_order)
        from (select e.name, s.exercise_order, count(*) as sets
          from public.workout_sets s join public.exercises e on e.id = s.exercise_id
          where s.workout_id = w.id and s.user_id = target and s.completed
          group by s.exercise_order, e.id, e.name) x), '[]'::jsonb)
      ) order by w.ended_at desc, w.id desc) from recent w), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(to_jsonb(f) order by f.created_at desc, f.id desc) from posts f), '[]'::jsonb)
  )
  from profile p cross join bounds b
$$;


create or replace function public.copy_profile_workout(viewer uuid, source_workout uuid)
returns uuid language plpgsql set search_path = '' as $$
declare
  original public.workouts;
  new_routine uuid;
  item record;
  exercise_key text;
begin
  select w.* into original from public.workouts w join public.profiles p on p.id = w.user_id
  where w.id = source_workout and w.ended_at is not null and w.deleted_at is null
    and (w.user_id = viewer or (p.share_profile_details and exists (
      select 1 from public.posts shared
      
      where shared.workout_id = w.id and shared.user_id = w.user_id and app_private.can_view_post(viewer, shared.user_id, shared.audience, shared.discoverable)
        and shared.deleted_at is null and shared.milestone_key is null
    )))
    and exists (select 1 from public.workout_sets s where s.workout_id = w.id and s.user_id = w.user_id and s.completed);
  if not found then return null; end if;

  insert into public.workout_routines (user_id, name) values (viewer, original.name) returning id into new_routine;
  for item in
    select (row_number() over (order by g.exercise_order, e.id) - 1)::int as position,
      coalesce(nullif(g.work_sets, 0), g.sets) as sets, e.id, e.user_id, e.name, e.muscle_group, e.equipment, m.external_id
    from (select s.exercise_id, s.exercise_order, count(*)::int as sets,
      (count(*) filter (where not s.is_warmup))::int as work_sets
      from public.workout_sets s where s.workout_id = source_workout and s.user_id = original.user_id and s.completed
      group by s.exercise_id, s.exercise_order) g
    join public.exercises e on e.id = g.exercise_id and (e.user_id is null or e.user_id = original.user_id)
    left join public.exercise_media_links m on m.exercise_id = e.id and m.user_id = original.user_id
  loop
    exercise_key := item.id;
    if item.user_id is not null and item.user_id <> viewer then
      exercise_key := viewer::text || ':' || coalesce(item.external_id, 'copy:' || md5(item.id));
      insert into public.exercises (id, user_id, name, muscle_group, equipment)
      values (exercise_key, viewer, item.name, item.muscle_group, item.equipment)
      on conflict (id) do nothing;
    end if;
    if item.external_id is not null then
      insert into public.exercise_media_links (user_id, exercise_id, external_id)
      values (viewer, exercise_key, item.external_id) on conflict (user_id, exercise_id) do nothing;
    end if;
    insert into public.routine_exercises (user_id, routine_id, exercise_id, position, target_sets)
    values (viewer, new_routine, exercise_key, item.position, least(item.sets, 10));
  end loop;
  return new_routine;
end;
$$;
 
grant usage on schema app_private to service_role;
grant execute on function app_private.summed_habit_streak(uuid) to service_role;

create table public.workout_collaborations (
  id uuid primary key default gen_random_uuid(),
  host_workout uuid not null references public.workouts(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invitee_id uuid not null references public.profiles(id) on delete cascade,
  guest_workout uuid references public.workouts(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (host_workout, invitee_id),
  check (inviter_id <> invitee_id)
);
create index workout_collaborations_guest_idx on public.workout_collaborations (guest_workout) where guest_workout is not null;
alter table public.workout_collaborations enable row level security;
revoke all on public.workout_collaborations from public, anon, authenticated;
grant select, insert on public.workout_collaborations to authenticated;
create policy "Participants can read their invitations" on public.workout_collaborations for select to authenticated
  using ((select auth.uid()) in (inviter_id, invitee_id));
create policy "Owners can invite a friend to an active workout" on public.workout_collaborations for insert to authenticated
  with check (inviter_id = (select auth.uid()) and status = 'pending' and guest_workout is null
    and app_private.is_friend(inviter_id, invitee_id) and exists (
      select 1 from public.workouts w where w.id = host_workout and w.user_id = inviter_id
        and w.ended_at is null and w.deleted_at is null
    ));

create table public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('post', 'challenge', 'invite', 'app')),
  title text not null,
  post_id uuid references public.posts(id) on delete cascade,
  challenge_id uuid references public.workout_challenges(id) on delete cascade,
  invitation_id uuid references public.workout_collaborations(id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index app_notifications_recipient_idx on public.app_notifications (recipient_id, created_at desc);
alter table public.app_notifications enable row level security;
revoke all on public.app_notifications from public, anon, authenticated;
grant select, update (read_at) on public.app_notifications to authenticated;
grant all on public.app_notifications to service_role;
create policy "Read your notifications" on public.app_notifications for select to authenticated
  using (recipient_id = (select auth.uid()) and (post_id is null or exists (
    select 1 from public.posts p where p.id = post_id and p.deleted_at is null
  )));
create policy "Mark your notifications as read" on public.app_notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));

create function app_private.notify_post()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_notifications (recipient_id, actor_id, kind, title, post_id)
  select f.follower_id, new.user_id, 'post', 'Um amigo publicou no feed', new.id
  from public.follows f
  where f.following_id = new.user_id and app_private.is_friend(f.follower_id, new.user_id)
    and app_private.can_view_post(f.follower_id, new.user_id, new.audience, new.discoverable);
  return new;
end
$$;
create trigger notify_friend_post after insert on public.posts
  for each row when (new.deleted_at is null and new.milestone_key is null)
  execute function app_private.notify_post();

create function app_private.notify_challenge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_notifications (recipient_id, actor_id, kind, title, challenge_id)
  select p.id, new.created_by, 'challenge', 'Novo desafio: ' || new.name, new.id
  from public.profiles p where p.onboarding_completed and p.id <> new.created_by;
  return new;
end
$$;
create trigger notify_challenge_created after insert on public.workout_challenges
  for each row execute function app_private.notify_challenge();

create function app_private.notify_invite()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_notifications (recipient_id, actor_id, kind, title, invitation_id)
  select new.invitee_id, new.inviter_id, 'invite', 'Convite para treinar: ' || w.name, new.id
    from public.workouts w where w.id = new.host_workout;
  return new;
end
$$;
create trigger notify_workout_invited after insert on public.workout_collaborations
  for each row execute function app_private.notify_invite();

create function app_private.welcome_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_notifications (recipient_id, kind, title)
  values (new.id, 'app', 'Seu perfil está pronto. Confira o progresso do mês em Resumo mensal.');
  return new;
end
$$;
create trigger notify_onboarding_complete after update of onboarding_completed on public.profiles
  for each row when (new.onboarding_completed and old.onboarding_completed is distinct from true)
  execute function app_private.welcome_notification();

revoke execute on function app_private.notify_post(), app_private.notify_challenge(), app_private.notify_invite(),
  app_private.welcome_notification() from public, anon, authenticated;

create function app_private.respond_workout_invite(invitation uuid, accept boolean)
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

  select * into source from public.workouts
    where id = chosen.host_workout and user_id = chosen.inviter_id and deleted_at is null for share;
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
revoke execute on function app_private.respond_workout_invite(uuid, boolean) from public, anon;
grant execute on function app_private.respond_workout_invite(uuid, boolean) to authenticated;

create function public.respond_workout_invite(invitation uuid, accept boolean)
returns uuid language sql security invoker set search_path = '' as $$
  select app_private.respond_workout_invite(invitation, accept)
$$;
revoke execute on function public.respond_workout_invite(uuid, boolean) from public, anon;
grant execute on function public.respond_workout_invite(uuid, boolean) to authenticated;

create function app_private.post_collaborators(post_ids uuid[])
returns table (post_id uuid, user_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct p.id, case when c.host_workout = p.workout_id then c.invitee_id else c.inviter_id end
  from public.posts p
  join public.workout_collaborations c on c.host_workout = p.workout_id or c.guest_workout = p.workout_id
  join public.workouts host on host.id = c.host_workout and host.deleted_at is null
  join public.workouts guest on guest.id = c.guest_workout and guest.deleted_at is null
  where auth.uid() is not null and cardinality(post_ids) <= 20 and p.id = any(post_ids)
    and p.deleted_at is null and p.milestone_key is null and c.status = 'accepted'
    and app_private.can_view_post(auth.uid(), p.user_id, p.audience, p.discoverable)
$$;
revoke execute on function app_private.post_collaborators(uuid[]) from public, anon;
grant execute on function app_private.post_collaborators(uuid[]) to authenticated;

create function public.post_collaborators(post_ids uuid[])
returns table (post_id uuid, user_id uuid)
language sql stable security invoker set search_path = '' as $$
  select c.post_id, c.user_id from app_private.post_collaborators(post_ids) c
  join public.posts p on p.id = c.post_id
$$;
revoke execute on function public.post_collaborators(uuid[]) from public, anon;
grant execute on function public.post_collaborators(uuid[]) to authenticated;

alter table public.profiles drop constraint profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9._àáâãäçèéêëìíîïñòóôõöùúûüýÿ]{3,20}$');

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uname text := lower(normalize(nullif(new.raw_user_meta_data->>'username', ''), NFC));
  base text;
  i int := 0;
begin
  if uname is null or uname !~ '^[a-z0-9._àáâãäçèéêëìíîïñòóôõöùúûüýÿ]{3,20}$' then
    base := left(regexp_replace(lower(split_part(coalesce(new.email, 'user'), '@', 1)), '[^a-z0-9._àáâãäçèéêëìíîïñòóôõöùúûüýÿ]', '', 'g'), 14);
    if length(base) < 3 then base := 'user'; end if;
    uname := base;
  else
    base := left(uname, 14);
  end if;

  while exists (select 1 from public.profiles where username = uname) and i < 20 loop
    i := i + 1;
    uname := base || floor(random() * 9000 + 1000)::int::text;
  end loop;

  insert into public.profiles (id, display_name, avatar_url, username)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url',
    uname
  );
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.is_username_available(u text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select not exists (select 1 from public.profiles where username = lower(normalize(u, NFC)));
$function$
;

create function public.monthly_activity_summary(month_start date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with bounds as (
    select month_start as first_day, (month_start + interval '1 month')::date as next_month, auth.uid() as actor
    where extract(day from month_start) = 1 and auth.uid() is not null
  ), workouts as (
    select w.id, greatest(extract(epoch from (w.ended_at - w.started_at)) - coalesce(w.paused_seconds, 0), 0) as seconds
    from public.workouts w cross join bounds b
    where w.user_id = b.actor and w.deleted_at is null
      and w.ended_at >= (b.first_day::timestamp at time zone 'America/Sao_Paulo')
      and w.ended_at < (b.next_month::timestamp at time zone 'America/Sao_Paulo')
  )
  select jsonb_build_object(
    'habits', (select count(*) from public.habit_logs l
      where l.user_id = b.actor and l.log_date >= b.first_day and l.log_date < b.next_month),
    'tasks', (select count(*) from public.tasks t
      where t.user_id = b.actor and t.deleted_at is null
        and t.completed_at >= (b.first_day::timestamp at time zone 'America/Sao_Paulo')
        and t.completed_at < (b.next_month::timestamp at time zone 'America/Sao_Paulo')),
    'workouts', (select count(*) from workouts),
    'seconds', coalesce((select sum(seconds) from workouts), 0),
    'volume', coalesce((select sum(s.weight_kg * s.reps) from public.workout_sets s join workouts w on w.id = s.workout_id
      where s.user_id = b.actor and s.completed), 0),
    'reps', coalesce((select sum(s.reps) from public.workout_sets s join workouts w on w.id = s.workout_id
      where s.user_id = b.actor and s.completed), 0)
  ) from bounds b
$$;
revoke execute on function public.monthly_activity_summary(date) from public, anon;
grant execute on function public.monthly_activity_summary(date) to authenticated;





CREATE OR REPLACE FUNCTION public.leaderboard_week(from_ts timestamp with time zone, to_ts timestamp with time zone)
 RETURNS TABLE(user_id uuid, display_name text, username text, avatar_url text, volume_kg numeric, minutes integer, sets integer, workouts integer, xp integer, last_workout text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with members as (
    select auth.uid() as id
    union
    select following_id from public.follows where follower_id = auth.uid()
  ), fin as (
    select w.id, w.user_id, w.name, w.started_at,
           greatest(extract(epoch from (w.ended_at - w.started_at)) - w.paused_seconds, 0) as secs
      from public.workouts w
     where w.user_id in (select id from members)
       and w.ended_at is not null and w.deleted_at is null
       and w.ended_at >= from_ts and w.ended_at < to_ts
  )
  select p.id, p.display_name, p.username, p.avatar_url,
    coalesce((select sum(s.weight_kg * s.reps) from public.workout_sets s join fin d on d.id = s.workout_id
               where d.user_id = p.id and s.completed), 0)::numeric,
    (coalesce((select sum(d.secs) from fin d where d.user_id = p.id), 0) / 60)::int,
    coalesce((select count(*) from public.workout_sets s join fin d on d.id = s.workout_id
               where d.user_id = p.id and s.completed and not s.is_warmup), 0)::int,
    (select count(*) from fin d where d.user_id = p.id)::int,
    coalesce((select sum(x.amount) from public.xp_events x
               where x.user_id = p.id and x.source = 'workout'
                 and x.created_at >= from_ts and x.created_at < to_ts), 0)::int,
    (select d.name from fin d
      where d.user_id = p.id and (
        d.user_id = auth.uid() or exists (
          select 1 from public.posts shared
          where shared.workout_id = d.id and shared.user_id = d.user_id
            and shared.deleted_at is null and shared.milestone_key is null
            and app_private.can_view_post(auth.uid(), shared.user_id, shared.audience, shared.discoverable)
        )
      )
      order by d.started_at desc limit 1)
  from public.profiles p
  where p.id in (select id from members)
$function$;
