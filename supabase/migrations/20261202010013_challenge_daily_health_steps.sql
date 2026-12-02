alter table public.workout_challenges add column steps_per_day integer not null default 0
  check (steps_per_day >= 0);
grant update (steps_per_day) on public.workout_challenges to authenticated;

create table public.challenge_health_steps (
  user_id uuid not null references public.profiles(id) on delete cascade,
  record_date date not null,
  steps integer not null check (steps >= 0),
  primary key (user_id, record_date)
);
alter table public.challenge_health_steps enable row level security;

grant select, insert, update on public.challenge_health_steps to authenticated;

create policy challenge_health_steps_read_own on public.challenge_health_steps for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.has_active_steps_challenge()
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.workout_challenges c
    cross join (select (now() at time zone 'America/Sao_Paulo')::date as today, auth.uid() as actor) context
    where context.actor is not null and c.steps_per_day > 0
      and context.today >= c.starts_on and context.today < c.ends_on
      and (c.created_by = context.actor or exists (
        select 1 from public.workout_challenge_members m
        where m.challenge_id = c.id and m.user_id = context.actor
      ))
  );
$$;

create policy challenge_health_steps_insert_own on public.challenge_health_steps for insert to authenticated
  with check ((select auth.uid()) = user_id
    and record_date = (now() at time zone 'America/Sao_Paulo')::date
    and (select public.has_active_steps_challenge()));

create policy challenge_health_steps_update_own on public.challenge_health_steps for update to authenticated
  using ((select auth.uid()) = user_id and record_date = (now() at time zone 'America/Sao_Paulo')::date)
  with check ((select auth.uid()) = user_id
    and record_date = (now() at time zone 'America/Sao_Paulo')::date
    and (select public.has_active_steps_challenge()));

create function public.record_challenge_health_steps(day date, total integer)
returns void language sql security invoker set search_path = '' as $$
  insert into public.challenge_health_steps (user_id, record_date, steps)
    values ((select auth.uid()), day, total)
  on conflict (user_id, record_date) do update
    set steps = greatest(challenge_health_steps.steps, excluded.steps)
    where challenge_health_steps.steps < excluded.steps;
$$;

revoke execute on function public.has_active_steps_challenge(), public.record_challenge_health_steps(date, integer) from public, anon;
grant execute on function public.has_active_steps_challenge(), public.record_challenge_health_steps(date, integer) to authenticated;

create or replace function app_private.challenge_photo_ranking(target uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  with challenge as materialized (
    select c.*, case when workout_photo_cadence = 'week'
      and coalesce(requirements <> '{}'::jsonb, workout_photo_goal > 0) then 7 else 1 end as period_length,
      (now() at time zone 'America/Sao_Paulo')::date as today
    from public.workout_challenges c where id = target and (select auth.uid()) is not null
  ), requirements as materialized (
    select rule.key as kind, rule.value->>'mode' as mode, (rule.value->>'goal')::int as goal
    from challenge c cross join lateral jsonb_each(coalesce(c.requirements,
      case when c.workout_photo_goal > 0 then
        jsonb_build_object('workout', jsonb_build_object('mode', 'photo', 'goal', c.workout_photo_goal))
      else '{}'::jsonb end)) rule
    union all
    select 'health_steps', 'health', steps_per_day from challenge where period_length = 1 and steps_per_day > 0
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
  ), health_steps as materialized (
    select m.user_id, d.record_date, d.steps
    from challenge c cross join participants m
    join public.challenge_health_steps d on d.user_id = m.user_id
      and d.record_date >= greatest(c.starts_on, (m.joined_at at time zone 'America/Sao_Paulo')::date)
      and d.record_date < c.ends_on and d.record_date <= c.today
    where c.steps_per_day > 0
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
    union all
    select s.user_id, 'health_steps', s.record_date, s.steps
    from health_steps s cross join challenge c where c.period_length = 1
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
      case when p.id = (select auth.uid()) and c.steps_per_day > 0 then
        coalesce((select hs.steps from health_steps hs where hs.user_id = p.id and hs.record_date = c.today), 0)
      end as steps_today,
      case when c.period_length = 1 then count(*) filter (where d.completed)::int
        when p.id = (select auth.uid()) and c.steps_per_day > 0 then
          (select count(*)::int from health_steps hs where hs.user_id = p.id and hs.steps >= c.steps_per_day)
      end as completed_days,
      case when p.id = (select auth.uid()) then
        coalesce((jsonb_agg(d.progress) filter (where d.period = c.starts_on + ((c.today - c.starts_on) / c.period_length)))->0, '{}'::jsonb)
      end as period_progress
    from challenge c cross join participants m join public.profiles p on p.id = m.user_id
    left join periods d on d.user_id = p.id
    group by p.id, c.today, c.ends_on, c.starts_on, c.period_length, c.steps_per_day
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

CREATE OR REPLACE FUNCTION public.list_workout_challenges_with_photos(page_offset integer DEFAULT 0, featured_id uuid DEFAULT NULL::uuid)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'description', c.description, 'starts_on', c.starts_on,
    'ends_on', c.ends_on, 'duration_days', c.duration_days, 'photo_urls', c.photo_urls,
    'steps_per_day', c.steps_per_day,
    'personal_progress', case when c.created_by = me.id or membership.user_id is not null then (
      select entry - 'user_id' - 'display_name' - 'username' - 'avatar_url'
      from app_private.challenge_photo_ranking(c.id) entry
      where entry->>'user_id' = me.id::text
    ) end,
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
