CREATE OR REPLACE FUNCTION public.read_shared_profile(target uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', p.id, 'name', p.display_name, 'username', p.username, 'avatar', p.avatar_url,
    'bio', p.bio, 'level', p.level, 'sharing', p.share_profile_details,
    'completion', case when p.share_profile_details then (
      select round(100.0 * count(*) filter (where exists (
        select 1 from public.habit_logs log
        where log.user_id = target and log.habit_id = h.id and log.log_date = d.day
      )) / nullif(count(*), 0))
      from public.habits h
      cross join lateral (
        select (now() at time zone 'America/Sao_Paulo')::date - n as day
        from generate_series(1, 30) n
      ) d
      where h.user_id = target and h.deleted_at is null and h.archived_at is null
        and d.day >= (h.created_at at time zone 'America/Sao_Paulo')::date
        and extract(dow from d.day)::integer = any(h.weekdays)
    ) end,
    'routines', case when p.share_profile_details then coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'focus', r.focus,
        'exercises', coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', x.name, 'sets', re.target_sets, 'reps', coalesce(re.target_reps, re.reps_max, re.reps_min),
            'rest', re.rest_seconds, 'externalId', media.external_id
          ) order by re.position, re.id)
          from public.routine_exercises re
          join public.exercises x on x.id = re.exercise_id
          left join public.exercise_media_links media on media.exercise_id = x.id and media.user_id = target
          where re.routine_id = r.id and re.user_id = target and (x.user_id is null or x.user_id = target)
        ), '[]'::jsonb)
      ) order by r.created_at desc, r.id)
      from public.workout_routines r where r.user_id = target and r.deleted_at is null
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.profiles p where p.id = target
$function$;
