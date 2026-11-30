create function app_private.feed_workout_xp(post_ids uuid[])
returns table (post_id uuid, amount integer)
language sql stable security definer set search_path = '' as $$
  select p.id, sum(x.amount)::integer
  from public.posts p
  join public.workouts w on w.id = p.workout_id and w.user_id = p.user_id
  join public.xp_events x on x.ref_id = w.id and x.user_id = w.user_id and x.source = 'workout'
  where (select auth.uid()) is not null and cardinality(post_ids) <= 20 and p.id = any(post_ids)
    and p.deleted_at is null and p.milestone_key is null
    and w.deleted_at is null and w.ended_at is not null
    and app_private.can_view_post((select auth.uid()), p.user_id, p.audience, p.discoverable)
  group by p.id
$$;
revoke execute on function app_private.feed_workout_xp(uuid[]) from public, anon;
grant execute on function app_private.feed_workout_xp(uuid[]) to authenticated;

create function public.feed_workout_xp(post_ids uuid[])
returns table (post_id uuid, amount integer)
language sql stable security invoker set search_path = '' as $$
  select award.post_id, award.amount from app_private.feed_workout_xp(post_ids) award
  join public.posts visible on visible.id = award.post_id
$$;
revoke execute on function public.feed_workout_xp(uuid[]) from public, anon;
grant execute on function public.feed_workout_xp(uuid[]) to authenticated;
