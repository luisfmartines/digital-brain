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
  order by position
$function$;

create or replace function public.challenge_photo_ranking(target uuid)
returns setof jsonb language sql stable set search_path = '' as $$
  select entry from app_private.challenge_photo_ranking(target) entry
  where (entry->>'position')::integer <= 100 or (entry->>'user_id')::uuid = (select auth.uid())
  order by (entry->>'position')::integer
$$;

create function public.challenge_photo_ranking_page(target uuid, page_offset integer default 0)
returns setof jsonb language sql stable set search_path = '' as $$
  select entry from app_private.challenge_photo_ranking(target) entry
  order by (entry->>'position')::integer
  limit 30 offset greatest(page_offset, 0)
$$;

revoke execute on function public.challenge_photo_ranking_page(uuid, integer) from public, anon;
grant execute on function public.challenge_photo_ranking_page(uuid, integer) to authenticated;
