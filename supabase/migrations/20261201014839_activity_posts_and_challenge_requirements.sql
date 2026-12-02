alter table public.posts
  add column activity_name text,
  add column activity_value integer,
  drop constraint posts_post_kind_check;

alter table public.posts add constraint posts_activity_kind_check check (
  case
    when post_kind is null or post_kind = 'meal' then activity_name is null and activity_value is null
    when post_kind in ('study', 'reading') then
      workout_id is null and activity_name is not null and activity_name ~ '[^[:space:]]' and length(btrim(activity_name)) between 1 and 120
      and activity_value is not null and activity_value between 1 and 1440
    when post_kind = 'steps' then
      workout_id is null and activity_name is null and activity_value is not null and activity_value between 1 and 150000
    else false
  end
);
grant insert (activity_name, activity_value), select (activity_name, activity_value) on public.posts to authenticated;

create function public.publish_activity_post(draft_id uuid, post_caption text, selected_photos text[],
  post_audience text, activity_kind text, activity_name text, activity_value integer)
returns text[] language plpgsql set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved_photos text[];
  photo_pattern text := app_private.feed_attachment_pattern(actor, draft_id, post_audience);
begin
  if actor is null or draft_id is null or post_audience is null
    or post_audience not in ('everyone', 'club_friends', 'friends', 'clubs', 'self') then
    raise exception 'Post unavailable';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(draft_id::text, 0));
  select p.photo_urls into saved_photos from public.posts p where p.id = draft_id and p.user_id = actor;
  if found then return saved_photos; end if;

  if activity_kind is null or activity_kind not in ('study', 'reading', 'steps')
    or length(coalesce(post_caption, '')) > 1500 or selected_photos is null or cardinality(selected_photos) > 3
    or exists (select 1 from unnest(selected_photos) file where file is null or length(file) > 2048 or file !~ photo_pattern)
  then
    raise exception 'Invalid activity post';
  end if;

  insert into public.posts (id, user_id, caption, photo_url, photo_urls, discoverable, audience, post_kind, activity_name, activity_value)
    values (draft_id, actor, nullif(btrim(post_caption), ''), selected_photos[1], selected_photos,
      post_audience = 'everyone', post_audience, activity_kind, nullif(btrim(activity_name), ''), activity_value);
  return selected_photos;
end
$$;
revoke execute on function public.publish_activity_post(uuid,text,text[],text,text,text,integer) from public, anon;
grant execute on function public.publish_activity_post(uuid,text,text[],text,text,text,integer) to authenticated;

create index posts_activity_streak_idx on public.posts (user_id, post_kind, created_at desc)
  where deleted_at is null and post_kind in ('study', 'reading');

create function app_private.valid_challenge_requirements(requirements jsonb, cadence text)
returns boolean language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(requirements) <> 'object' then false
    else not exists (
      select 1 from jsonb_each(requirements) as r(kind, rule)
      where not coalesce(
        kind in ('workout', 'meal', 'study', 'reading', 'steps') and jsonb_typeof(rule) = 'object'
        and jsonb_typeof(rule->'goal') = 'number'
        and case rule->>'mode'
          when 'post' then rule->>'goal' = '1'
          when 'photo' then rule->>'goal' ~ '^[1-9][0-9]?$'
            and (rule->>'goal')::numeric between 1 and case when cadence = 'week' then 21 else 3 end
          else false
        end, false)
    )
  end
$$;
revoke execute on function app_private.valid_challenge_requirements(jsonb, text) from public, anon;
grant execute on function app_private.valid_challenge_requirements(jsonb, text) to authenticated, service_role;

alter table public.workout_challenges
  add column requirements jsonb,
  add constraint workout_challenges_requirements_check
    check (requirements is null or app_private.valid_challenge_requirements(requirements, workout_photo_cadence)),
  drop constraint workout_challenges_workout_photo_goal_check;
alter table public.workout_challenges add constraint workout_challenges_workout_photo_goal_check
  check (workout_photo_goal between 0 and case when workout_photo_cadence = 'week' then 21 else 3 end);
grant update (requirements) on public.workout_challenges to authenticated;

CREATE OR REPLACE FUNCTION public.list_workout_challenges_with_photos(page_offset integer DEFAULT 0, featured_id uuid DEFAULT NULL::uuid)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'description', c.description, 'starts_on', c.starts_on,
    'ends_on', c.ends_on, 'duration_days', c.duration_days, 'photo_urls', c.photo_urls,
    'requirements', c.requirements, 'workout_photo_goal', c.workout_photo_goal, 'workout_photo_cadence', c.workout_photo_cadence,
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
$function$;


create or replace function app_private.challenge_photo_ranking(target uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  with challenge as materialized (
    select c.*, case when workout_photo_cadence = 'week' then 7 else 1 end as period_length,
      (now() at time zone 'America/Sao_Paulo')::date as today
    from public.workout_challenges c where id = target and (select auth.uid()) is not null
  ), requirements as materialized (
    select rule.key as kind, rule.value->>'mode' as mode, (rule.value->>'goal')::int as goal
    from challenge c cross join lateral jsonb_each(coalesce(c.requirements,
      case when c.workout_photo_goal > 0 then
        jsonb_build_object('workout', jsonb_build_object('mode', 'photo', 'goal', c.workout_photo_goal))
      else '{}'::jsonb end)) rule
  ), participants as materialized (
    select created_by as user_id, created_at as joined_at from challenge
    union all
    select m.user_id, m.joined_at from public.workout_challenge_members m join challenge c on c.id = m.challenge_id
  ), posts as (
    select p.id, p.user_id, r.kind, r.mode, p.created_at as registered_at, m.joined_at,
      c.starts_on, c.period_length,
      case when cardinality(p.photo_urls) > 0 then p.photo_urls else array[p.photo_url] end as photos
    from challenge c cross join participants m
    join public.posts p on p.user_id = m.user_id
      and p.deleted_at is null and p.audience <> 'self'
      and p.created_at >= greatest(m.joined_at, (c.starts_on::timestamp at time zone 'America/Sao_Paulo'))
      and p.created_at < (least(c.ends_on, c.today + 1)::timestamp at time zone 'America/Sao_Paulo')
    left join public.workouts w on w.id = p.workout_id
    join requirements r on r.kind = coalesce(p.post_kind, case
      when w.ended_at is not null and w.deleted_at is null then 'workout' end)
  ), photo_sources as (
    select user_id, kind, registered_at, joined_at, starts_on, period_length, photos from posts where mode = 'photo'
    union all
    -- Keep photos attached to finished workouts eligible, including uploads added after publishing.
    select m.user_id, r.kind, w.ended_at, m.joined_at, c.starts_on, c.period_length,
      case when cardinality(w.photo_urls) > 0 then w.photo_urls else array[w.photo_url] end
    from challenge c cross join participants m
    join requirements r on r.kind = 'workout' and r.mode = 'photo'
    join public.workouts w on w.user_id = m.user_id and w.deleted_at is null
      and w.ended_at >= greatest(m.joined_at, (c.starts_on::timestamp at time zone 'America/Sao_Paulo'))
      and w.ended_at < (least(c.ends_on, c.today + 1)::timestamp at time zone 'America/Sao_Paulo')
    where c.requirements is null or not exists (
      select 1 from public.posts p where p.workout_id = w.id and p.user_id = m.user_id and p.audience = 'self'
    )
  ), evidence as (
    select user_id, kind, starts_on + (((registered_at at time zone 'America/Sao_Paulo')::date - starts_on) / period_length) as period,
      count(distinct id)::int as amount
    from posts where mode = 'post' group by user_id, kind, period
    union all
    select s.user_id, s.kind, s.starts_on + (((s.registered_at at time zone 'America/Sao_Paulo')::date - s.starts_on) / s.period_length),
      count(distinct o.id)::int
    from photo_sources s cross join lateral unnest(s.photos) file(url)
    join storage.objects o on o.bucket_id = 'post-media' and o.owner_id = s.user_id::text
      and o.name = split_part(file.url, '/storage/v1/object/public/post-media/', 2)
      and o.created_at >= s.joined_at
      and (o.created_at at time zone 'America/Sao_Paulo')::date = (s.registered_at at time zone 'America/Sao_Paulo')::date
    group by 1, 2, 3
  ), periods as (
    select e.user_id, e.period, jsonb_object_agg(e.kind, e.amount) as progress,
      count(*) filter (where e.amount >= r.goal) = (select count(*) from requirements) as completed
    from evidence e join requirements r using (kind)
    group by e.user_id, e.period
  ), scores as (
    select p.id as user_id, p.display_name, p.username, p.avatar_url,
      app_private.streak_length(array_agg(d.period) filter (where d.completed),
        c.starts_on + ((least(c.today, c.ends_on - 1) - c.starts_on) / c.period_length)) as streak,
      count(*) filter (where d.completed)::int as active_days,
      c.period_length,
      case when p.id = (select auth.uid()) then
        coalesce((jsonb_agg(d.progress) filter (where d.period = c.starts_on + ((c.today - c.starts_on) / c.period_length)))->0, '{}'::jsonb)
      end as period_progress
    from challenge c cross join participants m join public.profiles p on p.id = m.user_id
    left join periods d on d.user_id = p.id
    group by p.id, c.today, c.ends_on, c.starts_on, c.period_length
  ), ranked as (
    select *, row_number() over (order by streak desc, active_days desc, user_id) as position from scores
  )
  select (to_jsonb(ranked) - 'period_length') || jsonb_build_object(
    'period_photos', legacy.photos,
    'today_photos', case when period_length = 1 then legacy.photos end
  )
  from ranked cross join lateral (
    select case when user_id = (select auth.uid()) and exists (select 1 from requirements where kind = 'workout' and mode = 'photo')
      then coalesce((period_progress->>'workout')::int, 0) end as photos
  ) legacy
  order by position
$$;

CREATE OR REPLACE FUNCTION app_private.community_streak_ranking(target uuid)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with calendar as (
    select local_day as today, date_trunc('month', local_day)::date as month_start
    from (select (now() at time zone 'America/Sao_Paulo')::date as local_day) as dates
  ), participants as materialized (
    select owner_id as user_id, created_at as joined_at from public.communities where id = target
    union all
    select user_id, joined_at from public.community_members where community_id = target
  ), activity as (
    select p.user_id, log.log_date as day from participants p cross join calendar
    join public.habit_logs log on log.user_id = p.user_id and log.log_date between month_start and today
      and log.created_at >= p.joined_at
      and log.log_date >= (p.joined_at at time zone 'America/Sao_Paulo')::date
    join public.habits h on h.id = log.habit_id and h.user_id = p.user_id and h.deleted_at is null
    union
    select p.user_id, (t.completed_at at time zone 'America/Sao_Paulo')::date from participants p cross join calendar
    join public.tasks t on t.user_id = p.user_id and t.deleted_at is null
      and t.completed_at >= greatest(p.joined_at, ((month_start)::timestamp at time zone 'America/Sao_Paulo'))
      and t.completed_at < ((today + 1)::timestamp at time zone 'America/Sao_Paulo')
    union
    select p.user_id, (w.ended_at at time zone 'America/Sao_Paulo')::date from participants p cross join calendar
    join public.workouts w on w.user_id = p.user_id and w.deleted_at is null
      and w.ended_at >= greatest(p.joined_at, ((month_start)::timestamp at time zone 'America/Sao_Paulo'))
      and w.ended_at < ((today + 1)::timestamp at time zone 'America/Sao_Paulo')
    union
    select p.user_id, (post.created_at at time zone 'America/Sao_Paulo')::date
    from participants p cross join calendar
    join public.posts post on post.user_id = p.user_id and post.deleted_at is null
      and post.post_kind in ('reading', 'study') and post.audience <> 'self'
      and post.created_at >= greatest(p.joined_at, (month_start::timestamp at time zone 'America/Sao_Paulo'))
      and post.created_at < ((today + 1)::timestamp at time zone 'America/Sao_Paulo')
  ), scores as (
    select p.id as user_id, p.display_name, p.username, p.avatar_url,
      case when today = month_start and count(a.day) = 0 then 0
        else app_private.streak_length(array_agg(a.day) filter (where a.day is not null), today) end as streak,
      count(a.day)::integer as active_days
    from participants m join public.profiles p on p.id = m.user_id cross join calendar
    left join activity a on a.user_id = p.id
    where exists (select 1 from participants where user_id = (select auth.uid()))
    group by p.id, today, month_start
  ), ranked as (
    select *, row_number() over (order by streak desc, active_days desc, user_id) as position from scores
  )
  select to_jsonb(ranked) from ranked

  order by position
$function$;


grant execute on function app_private.streak_length(date[], date) to service_role;

create or replace function app_private.profile_streak(target uuid, viewer_id uuid)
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
  ), post_streaks as (
    select app_private.streak_length(
      array_agg((p.created_at at time zone 'America/Sao_Paulo')::date), clock.today) as length
    from public.posts p cross join clock
    where p.user_id = target and p.deleted_at is null and p.post_kind in ('reading', 'study')
      and app_private.can_view_post(viewer_id, p.user_id, p.audience, p.discoverable)
    group by p.post_kind, clock.today
  )
  select (select count(*) from days where completed) + coalesce((select sum(length) from post_streaks), 0)
$$;
revoke execute on function app_private.profile_streak(uuid, uuid) from public, anon, authenticated;
grant execute on function app_private.profile_streak(uuid, uuid) to service_role;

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
    'streak', case when p.can_read then app_private.profile_streak(target, viewer) end,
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
