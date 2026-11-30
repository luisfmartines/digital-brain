CREATE OR REPLACE FUNCTION public.append_finished_workout_photo(session_id uuid, new_photo text)
 RETURNS text[]
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    and user_id = actor and deleted_at is null and milestone_key is null and audience is distinct from 'self';
  return saved;
end
$function$;
create or replace function public.community_streak_ranking(target uuid)
returns setof jsonb language sql stable set search_path = '' as $$
  select entry from app_private.community_streak_ranking(target) entry
  where (entry->>'position')::integer <= 3 or entry->>'user_id' = (select auth.uid())::text
  order by (entry->>'position')::integer
$$;

