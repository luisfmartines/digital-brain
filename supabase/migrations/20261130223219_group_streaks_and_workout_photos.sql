alter table public.workout_challenges
  add column workout_photo_goal smallint not null default 1 check (workout_photo_goal between 1 and 3);
grant update (workout_photo_goal) on public.workout_challenges to authenticated;

create function app_private.streak_length(days date[], cutoff date)
returns integer language sql immutable set search_path = '' as $$
  select coalesce(max(n), 0)::integer from (
    select max(day) as last_day, count(*) as n from (
      select day, day - row_number() over (order by day)::integer as run
      from (select distinct day from unnest(days) as day where day <= cutoff) as qualified
    ) grouped_days group by run
  ) runs where last_day >= cutoff - 1
$$;

create function app_private.community_streak_ranking(target uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  with calendar as (
    select (now() at time zone 'America/Sao_Paulo')::date as today
  ), participants as materialized (
    select owner_id as user_id, created_at as joined_at from public.communities where id = target
    union all
    select user_id, joined_at from public.community_members where community_id = target
  ), activity as (
    select p.user_id, log.log_date as day from participants p cross join calendar
    join public.habit_logs log on log.user_id = p.user_id and log.log_date between today - 27 and today
      and log.created_at >= p.joined_at
    join public.habits h on h.id = log.habit_id and h.user_id = p.user_id and h.deleted_at is null
    union
    select p.user_id, (t.completed_at at time zone 'America/Sao_Paulo')::date from participants p cross join calendar
    join public.tasks t on t.user_id = p.user_id and t.deleted_at is null
      and t.completed_at >= greatest(p.joined_at, ((today - 27)::timestamp at time zone 'America/Sao_Paulo'))
      and t.completed_at < ((today + 1)::timestamp at time zone 'America/Sao_Paulo')
    union
    select p.user_id, (w.ended_at at time zone 'America/Sao_Paulo')::date from participants p cross join calendar
    join public.workouts w on w.user_id = p.user_id and w.deleted_at is null
      and w.ended_at >= greatest(p.joined_at, ((today - 27)::timestamp at time zone 'America/Sao_Paulo'))
      and w.ended_at < ((today + 1)::timestamp at time zone 'America/Sao_Paulo')
  ), scores as (
    select p.id as user_id, p.display_name, p.username, p.avatar_url,
      app_private.streak_length(array_agg(a.day) filter (where a.day is not null), today) as streak,
      count(a.day)::integer as active_days
    from participants m join public.profiles p on p.id = m.user_id cross join calendar
    left join activity a on a.user_id = p.id
    where exists (select 1 from participants where user_id = (select auth.uid()))
    group by p.id, today
  ), ranked as (
    select *, row_number() over (order by streak desc, active_days desc, user_id) as position from scores
  )
  select to_jsonb(ranked) from ranked
  where position <= 100 or user_id = (select auth.uid())
  order by position
$$;

create function public.community_streak_ranking(target uuid)
returns setof jsonb language sql stable security invoker set search_path = '' as $$
  select * from app_private.community_streak_ranking(target)
$$;

create function app_private.challenge_photo_ranking(target uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  with challenge as materialized (
    select c.*, (now() at time zone 'America/Sao_Paulo')::date as today
    from public.workout_challenges c where id = target and (select auth.uid()) is not null
  ), participants as (
    select created_by as user_id, created_at as joined_at from challenge
    union all
    select m.user_id, m.joined_at from public.workout_challenge_members m
    join challenge c on c.id = m.challenge_id
  ), daily as (
    select m.user_id, (w.ended_at at time zone 'America/Sao_Paulo')::date as day, count(distinct o.id)::integer as photos
    from challenge c cross join participants m
    join public.workouts w on w.user_id = m.user_id and w.deleted_at is null
      and w.ended_at >= greatest(m.joined_at, (c.starts_on::timestamp at time zone 'America/Sao_Paulo'))
      and w.ended_at < (least(c.ends_on, c.today + 1)::timestamp at time zone 'America/Sao_Paulo')
    cross join lateral unnest(case when cardinality(w.photo_urls) > 0 then w.photo_urls else array[w.photo_url] end) as file(url)
    join storage.objects o on o.bucket_id = 'post-media'
      and o.name = split_part(file.url, '/storage/v1/object/public/post-media/', 2)
      and o.owner_id = m.user_id::text
      and o.created_at >= m.joined_at
      and (o.created_at at time zone 'America/Sao_Paulo')::date = (w.ended_at at time zone 'America/Sao_Paulo')::date
    group by m.user_id, day
  ), scores as (
    select p.id as user_id, p.display_name, p.username, p.avatar_url,
      app_private.streak_length(array_agg(d.day) filter (where d.photos >= c.workout_photo_goal), least(c.today, c.ends_on - 1)) as streak,
      count(*) filter (where d.photos >= c.workout_photo_goal)::integer as active_days,
      case when p.id = (select auth.uid()) then coalesce(max(d.photos) filter (where d.day = c.today), 0) end as today_photos
    from challenge c cross join participants m join public.profiles p on p.id = m.user_id
    left join daily d on d.user_id = p.id
    group by p.id, c.today, c.ends_on
  ), ranked as (
    select *, row_number() over (order by streak desc, active_days desc, user_id) as position from scores
  )
  select to_jsonb(ranked) from ranked
  where position <= 100 or user_id = (select auth.uid())
  order by position
$$;

create function public.challenge_photo_ranking(target uuid)
returns setof jsonb language sql stable security invoker set search_path = '' as $$
  select * from app_private.challenge_photo_ranking(target)
$$;

revoke execute on function app_private.streak_length(date[], date) from public, anon, authenticated;
revoke execute on function app_private.community_streak_ranking(uuid), app_private.challenge_photo_ranking(uuid),
  public.community_streak_ranking(uuid), public.challenge_photo_ranking(uuid) from public, anon;
grant usage on schema app_private to authenticated;
grant execute on function app_private.community_streak_ranking(uuid), app_private.challenge_photo_ranking(uuid),
  public.community_streak_ranking(uuid), public.challenge_photo_ranking(uuid) to authenticated;

create function public.append_finished_workout_photo(session_id uuid, new_photo text)
returns text[] language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved text[];
  photo_pattern text := '^https?://[^/?#]+/storage/v1/object/public/post-media/' ||
    actor || '/' || session_id || '-[0-9a-f-]{36}[.]jpg$';
begin
  if actor is null or new_photo is null or length(new_photo) > 2048 or new_photo !~ photo_pattern then
    raise exception 'Invalid photo';
  end if;
  select case when cardinality(w.photo_urls) > 0 then w.photo_urls
    when w.photo_url is not null then array[w.photo_url] else '{}'::text[] end
  into saved from public.workouts w
  where w.id = session_id and w.user_id = actor and w.ended_at is not null and w.deleted_at is null
  for update;
  if not found then raise exception 'Workout unavailable'; end if;
  if new_photo = any(saved) then return saved; end if;
  if cardinality(saved) >= 3 then raise exception 'Photo limit reached' using errcode = '23514'; end if;
  saved := array_append(saved, new_photo);
  update public.workouts set photo_urls = saved, photo_url = saved[1] where id = session_id and user_id = actor;
  update public.posts set photo_urls = saved, photo_url = saved[1] where workout_id = session_id
    and user_id = actor and deleted_at is null and milestone_key is null;
  return saved;
end
$$;
revoke execute on function public.append_finished_workout_photo(uuid,text) from public, anon;
grant execute on function public.append_finished_workout_photo(uuid,text) to authenticated;

create or replace function public.list_workout_challenges_with_photos(page_offset integer default 0, featured_id uuid default null)
returns setof jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'description', c.description, 'starts_on', c.starts_on,
    'ends_on', c.ends_on, 'duration_days', c.duration_days, 'photo_urls', c.photo_urls,
    'workout_photo_goal', c.workout_photo_goal,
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

