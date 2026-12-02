alter table public.posts drop constraint posts_activity_kind_check;

alter table public.posts add constraint posts_activity_kind_check check (
  case
    when post_kind is null or post_kind = 'meal' then activity_name is null and activity_value is null
    when post_kind in ('study', 'reading') then
      workout_id is null and activity_name is not null and activity_name ~ '[^[:space:]]' and length(btrim(activity_name)) between 1 and 120
      and (activity_value is null or activity_value between 1 and 1440)
    when post_kind = 'steps' then
      workout_id is null and activity_name is null and activity_value is not null and activity_value between 1 and 150000
    else false
  end
);

create function public.remove_activity_post(target uuid)
returns void language sql set search_path = '' as $$
  update public.posts p set deleted_at = now()
  where p.id = target and p.user_id = (select auth.uid())
    and p.post_kind in ('study', 'reading') and p.deleted_at is null
$$;
revoke execute on function public.remove_activity_post(uuid) from public, anon;
grant execute on function public.remove_activity_post(uuid) to authenticated;

create or replace function app_private.valid_challenge_requirements(requirements jsonb, cadence text)
returns boolean language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(requirements) <> 'object' then false
    else not exists (
      select 1 from jsonb_each(requirements) as r(kind, rule)
      where not coalesce(
        kind in ('workout', 'meal', 'study', 'reading', 'steps') and jsonb_typeof(rule) = 'object'
        and jsonb_typeof(rule->'goal') = 'number'
        and case rule->>'mode'
          when 'post' then rule->>'goal' ~ '^[1-9][0-9]{0,9}$'
            and (rule->>'goal')::numeric between 1 and 2147483647
          when 'photo' then rule->>'goal' ~ '^[1-9][0-9]?$'
            and (rule->>'goal')::numeric between 1 and case when cadence = 'week' then 21 else 3 end
          else false
        end, false)
    )
  end
$$;
