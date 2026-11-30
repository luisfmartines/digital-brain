create or replace function app_private.community_streak_ranking(target uuid)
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
      and log.log_date >= (p.joined_at at time zone 'America/Sao_Paulo')::date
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


