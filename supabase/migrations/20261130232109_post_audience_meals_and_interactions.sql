alter table public.posts drop constraint posts_audience_check;
alter table public.posts add constraint posts_audience_check check (audience in ('everyone', 'club_friends', 'friends', 'clubs', 'self'));
alter table public.posts add column post_kind text check (post_kind is null or post_kind = 'meal');
grant insert (post_kind), select (post_kind) on public.posts to authenticated;

CREATE OR REPLACE FUNCTION app_private.can_view_post(viewer uuid, author uuid, audience text, explore boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select viewer is not null and (
    viewer = author or audience = 'everyone'
    or (audience in ('club_friends', 'clubs') and app_private.shares_club(viewer, author))
    or (audience in ('friends', 'club_friends') and app_private.is_friend(viewer, author))
    or (audience is null and (explore or exists (
      select 1 from public.follows f where f.follower_id = viewer and f.following_id = author
    )))
  )
$function$;

CREATE OR REPLACE FUNCTION public.in_friends_feed(posts)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select $1.user_id = (select auth.uid())
    or exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = $1.user_id)
    or ($1.audience in ('club_friends', 'clubs') and app_private.shares_club((select auth.uid()), $1.user_id))
$function$;


-- Private feed attachments share the existing private, per-owner JPEG bucket and its deletion lifecycle.
drop policy "Photos in shared workouts" on storage.objects;
create policy "Photos in shared workouts" on storage.objects for select to authenticated using (
  bucket_id = 'exercise-photos' and (storage.foldername(name))[2] is distinct from 'private-posts' and exists (
    select 1 from public.exercises e where e.photo_path = objects.name and e.user_id <> (select auth.uid())
  )
);

create function app_private.feed_attachment_pattern(actor uuid, draft uuid, audience text)
returns text language sql immutable set search_path = '' as $$
  select case when audience = 'self' then '^private-post:' || actor || '/private-posts/'
    else '^https?://[^/?#]+/storage/v1/object/public/post-media/' || actor || '/' end
    || draft || '-[0-9a-f-]{36}[.]jpg$'
$$;
revoke execute on function app_private.feed_attachment_pattern(uuid, uuid, text) from public, anon;
grant execute on function app_private.feed_attachment_pattern(uuid, uuid, text) to authenticated;

CREATE OR REPLACE FUNCTION public.publish_post_with_audience(draft_id uuid, post_caption text, selected_photos text[], post_audience text, activity_category text, activity_name text, activity_minutes integer, activity_distance numeric)
 RETURNS text[]
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  saved_photos text[];
  session_id uuid;
  finished_at timestamptz := now();
  photo_pattern text := app_private.feed_attachment_pattern(actor, draft_id, post_audience);
begin
  if actor is null or draft_id is null or post_audience is null or post_audience not in ('everyone', 'club_friends', 'friends', 'clubs', 'self') then raise exception 'Post unavailable'; end if;

  -- Serialize retries of the same draft so a successful request can reuse its attachments.
  perform pg_advisory_xact_lock(hashtextextended(draft_id::text, 0));
  select p.photo_urls into saved_photos from public.posts p where p.id = draft_id and p.user_id = actor;
  if found then return saved_photos; end if;

  if length(coalesce(post_caption, '')) > 1500 or
    selected_photos is null or cardinality(selected_photos) > 6 or
    exists (select 1 from unnest(selected_photos) p where p is null or length(p) > 2048 or p !~ photo_pattern)
  then
    raise exception 'Invalid post';
  end if;

  if activity_category is not null then
    if (activity_minutes is not null and activity_minutes not between 1 and 1440) or
      (activity_minutes is null and activity_distance is not null) or
      length(trim(activity_name)) > 80
    then
      raise exception 'Invalid activity';
    end if;
    session_id := draft_id;
    insert into public.workouts (id, user_id, name, started_at, ended_at, activity_category, distance_km, photo_url, photo_urls)
      values (session_id, actor, coalesce(nullif(trim(activity_name), ''), trim(activity_category)),
        finished_at - make_interval(mins => coalesce(activity_minutes, 0)),
        finished_at, trim(activity_category), activity_distance,
        case when post_audience <> 'self' then selected_photos[1] end,
        case when post_audience <> 'self' then selected_photos else '{}'::text[] end);
  elsif nullif(trim(post_caption), '') is null and cardinality(selected_photos) = 0 then
    raise exception 'Empty post';
  end if;

  insert into public.posts (id, user_id, workout_id, caption, photo_url, photo_urls, discoverable, audience)
    values (draft_id, actor, session_id, nullif(trim(post_caption), ''), selected_photos[1], selected_photos, post_audience = 'everyone', post_audience);
  return selected_photos;
end
$function$;


create function public.publish_meal_post(draft_id uuid, post_caption text, selected_photos text[], post_audience text)
returns text[] language plpgsql set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved_photos text[];
  photo_pattern text := app_private.feed_attachment_pattern(actor, draft_id, post_audience);
begin
  if actor is null or draft_id is null or post_audience is null or post_audience not in ('everyone', 'club_friends', 'friends', 'clubs', 'self') then
    raise exception 'Post unavailable';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(draft_id::text, 0));
  select p.photo_urls into saved_photos from public.posts p where p.id = draft_id and p.user_id = actor;
  if found then return saved_photos; end if;

  if length(coalesce(post_caption, '')) > 1500 or selected_photos is null or cardinality(selected_photos) > 3
    or (nullif(trim(post_caption), '') is null and cardinality(selected_photos) = 0)
    or exists (select 1 from unnest(selected_photos) p where p is null or length(p) > 2048 or p !~ photo_pattern)
  then
    raise exception 'Invalid meal post';
  end if;

  insert into public.posts (id, user_id, caption, photo_url, photo_urls, discoverable, audience, post_kind)
    values (draft_id, actor, nullif(trim(post_caption), ''), selected_photos[1], selected_photos, post_audience = 'everyone', post_audience, 'meal');
  return selected_photos;
end
$$;
revoke execute on function public.publish_meal_post(uuid,text,text[],text) from public, anon;
grant execute on function public.publish_meal_post(uuid,text,text[],text) to authenticated;

-- Keep the existing kind for clients that have not yet updated.
alter table public.app_notifications add column interaction text check (interaction in ('like', 'comment'));
create unique index app_notifications_one_post_like on public.app_notifications (recipient_id, actor_id, post_id)
  where interaction = 'like';

create function app_private.notify_post_interaction()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  action text := case when TG_TABLE_NAME = 'post_likes' then 'like' else 'comment' end;
begin
  insert into public.app_notifications (recipient_id, actor_id, kind, title, post_id, interaction)
  select p.user_id, new.user_id, 'app',
    coalesce(nullif(person.display_name, ''), person.username, 'Alguém')
      || case when action = 'like' then ' curtiu ' else ' comentou em ' end
      || case when p.workout_id is not null or p.shared_routine is not null then 'seu treino' else 'sua publicação' end,
    p.id, action
  from public.posts p join public.profiles person on person.id = new.user_id
  where p.id = new.post_id and p.deleted_at is null and p.user_id <> new.user_id
    and app_private.can_view_post(new.user_id, p.user_id, p.audience, p.discoverable)
  on conflict (recipient_id, actor_id, post_id) where interaction = 'like' do nothing;
  return new;
end
$$;
revoke execute on function app_private.notify_post_interaction() from public, anon, authenticated;
create trigger notify_post_liked after insert on public.post_likes
  for each row execute function app_private.notify_post_interaction();
create trigger notify_post_commented after insert on public.post_comments
  for each row execute function app_private.notify_post_interaction();

