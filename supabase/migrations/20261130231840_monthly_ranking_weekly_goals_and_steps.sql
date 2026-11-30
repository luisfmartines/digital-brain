alter table public.workout_challenges add column workout_photo_cadence text not null default 'day'
  check (workout_photo_cadence in ('day', 'week'));
alter table public.workout_challenges drop constraint workout_challenges_workout_photo_goal_check;
alter table public.workout_challenges add constraint workout_challenges_workout_photo_goal_check
  check (workout_photo_goal between 1 and (case when workout_photo_cadence = 'week' then 21 else 3 end));
grant update (workout_photo_cadence) on public.workout_challenges to authenticated;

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


create or replace function public.community_streak_ranking(target uuid)
returns setof jsonb language sql stable set search_path = '' as $$
  select entry from app_private.community_streak_ranking(target) entry
  where (entry->>'position')::integer <= 3 or entry->>'user_id' = (select auth.uid())::text
$$;

create function public.community_streak_ranking_page(target uuid, page_offset integer default 0)
returns setof jsonb language sql stable set search_path = '' as $$
  select entry from app_private.community_streak_ranking(target) entry
  order by (entry->>'position')::integer
  limit 30 offset greatest(page_offset, 0)
$$;
revoke execute on function public.community_streak_ranking_page(uuid,integer) from public, anon;
grant execute on function public.community_streak_ranking_page(uuid,integer) to authenticated;

CREATE OR REPLACE FUNCTION app_private.challenge_photo_ranking(target uuid)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with challenge as materialized (
    select c.*, case when workout_photo_cadence = 'week' then 7 else 1 end as period_length,
      (now() at time zone 'America/Sao_Paulo')::date as today
    from public.workout_challenges c where id = target and (select auth.uid()) is not null
  ), participants as (
    select created_by as user_id, created_at as joined_at from challenge
    union all
    select m.user_id, m.joined_at from public.workout_challenge_members m
    join challenge c on c.id = m.challenge_id
  ), daily as (
    select m.user_id, c.starts_on + (((w.ended_at at time zone 'America/Sao_Paulo')::date - c.starts_on) / c.period_length) as day, count(distinct o.id)::integer as photos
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
      app_private.streak_length(array_agg(d.day) filter (where d.photos >= c.workout_photo_goal), c.starts_on + ((least(c.today, c.ends_on - 1) - c.starts_on) / c.period_length)) as streak,
      count(*) filter (where d.photos >= c.workout_photo_goal)::integer as active_days,
      case when p.id = (select auth.uid()) then coalesce(max(d.photos) filter (where d.day = c.starts_on + ((c.today - c.starts_on) / c.period_length)), 0) end as period_photos,
      case when p.id = (select auth.uid()) and c.period_length = 1 then coalesce(max(d.photos) filter (where d.day = c.today), 0) end as today_photos
    from challenge c cross join participants m join public.profiles p on p.id = m.user_id
    left join daily d on d.user_id = p.id
    group by p.id, c.today, c.ends_on, c.starts_on, c.period_length
  ), ranked as (
    select *, row_number() over (order by streak desc, active_days desc, user_id) as position from scores
  )
  select to_jsonb(ranked) from ranked
  where position <= 100 or user_id = (select auth.uid())
  order by position
$function$;

CREATE OR REPLACE FUNCTION public.list_workout_challenges_with_photos(page_offset integer DEFAULT 0, featured_id uuid DEFAULT NULL::uuid)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'description', c.description, 'starts_on', c.starts_on,
    'ends_on', c.ends_on, 'duration_days', c.duration_days, 'photo_urls', c.photo_urls,
    'workout_photo_goal', c.workout_photo_goal, 'workout_photo_cadence', c.workout_photo_cadence,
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


create table public.daily_steps (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  log_date date not null,
  steps integer not null check (steps between 0 and 150000),
  primary key (user_id, log_date)
);
alter table public.daily_steps enable row level security;
revoke all on public.daily_steps from public, anon, authenticated;
grant select, insert, update on public.daily_steps to authenticated;
create policy "Owners manage daily steps" on public.daily_steps to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and log_date <= (now() at time zone 'America/Sao_Paulo')::date + 1);

