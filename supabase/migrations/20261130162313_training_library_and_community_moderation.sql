alter table public.tasks
  add column google_calendar_id text,
  add column google_calendar_name text,
  add constraint tasks_google_calendar_check check (
    (google_calendar_id is null and google_calendar_name is null) or
    (length(google_calendar_id) between 1 and 1024 and length(google_calendar_name) between 1 and 512
      and google_calendar_id is not null and google_calendar_name is not null)
  );

create table public.community_blocks (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (community_id, user_id)
);
create index community_blocks_user_idx on public.community_blocks(user_id);
alter table public.community_blocks enable row level security;
revoke all on public.community_blocks from public, anon, authenticated;
grant select, insert, delete on public.community_blocks to authenticated;

create policy "See your own or managed community blocks" on public.community_blocks
  for select to authenticated using (
    user_id = (select auth.uid()) or exists (
      select 1 from public.communities c where c.id = community_id and c.owner_id = (select auth.uid())
    )
  );
create policy "Owners can block other members" on public.community_blocks
  for insert to authenticated with check (
    user_id <> (select auth.uid()) and exists (
      select 1 from public.communities c where c.id = community_id and c.owner_id = (select auth.uid())
    )
  );
create policy "Owners can remove community blocks" on public.community_blocks
  for delete to authenticated using (
    exists (select 1 from public.communities c where c.id = community_id and c.owner_id = (select auth.uid()))
  );
create policy "Owners can remove members" on public.community_members
  for delete to authenticated using (
    exists (select 1 from public.communities c where c.id = community_id and c.owner_id = (select auth.uid()))
  );

create function app_private.reject_blocked_community_member()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.community_id::text || ':' || new.user_id::text, 0));
  if exists (select 1 from public.community_blocks b where b.community_id = new.community_id and b.user_id = new.user_id) then
    raise exception 'Community member blocked';
  end if;
  return new;
end
$$;
revoke execute on function app_private.reject_blocked_community_member() from public, anon, authenticated;
create trigger check_community_member_block before insert on public.community_members
  for each row execute function app_private.reject_blocked_community_member();


create function app_private.remove_blocked_community_member()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.community_id::text || ':' || new.user_id::text, 0));
  delete from public.community_members where community_id = new.community_id and user_id = new.user_id;
  return new;
end
$$;
revoke execute on function app_private.remove_blocked_community_member() from public, anon, authenticated;
create trigger remove_blocked_community_member after insert on public.community_blocks
  for each row execute function app_private.remove_blocked_community_member();

create function public.moderate_community_member(target_community uuid, target_member uuid, moderation text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if target_member is null or target_member = auth.uid() or moderation is null or moderation not in ('remove', 'block', 'unblock')
    or not exists (select 1 from public.communities c where c.id = target_community and c.owner_id = auth.uid()) then
    raise exception 'Community action unavailable';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(target_community::text || ':' || target_member::text, 0));
  if moderation = 'unblock' then
    delete from public.community_blocks where community_id = target_community and user_id = target_member;
    return;
  end if;
  if moderation = 'block' then
    insert into public.community_blocks (community_id, user_id) values (target_community, target_member) on conflict do nothing;
  end if;
  delete from public.community_members where community_id = target_community and user_id = target_member;
end
$$;
revoke execute on function public.moderate_community_member(uuid, uuid, text) from public, anon;
grant execute on function public.moderate_community_member(uuid, uuid, text) to authenticated;

alter table public.posts add column shared_routine jsonb;

create function public.publish_routine_post(draft_id uuid, source_routine uuid, post_caption text, post_audience text)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  snapshot jsonb;
begin
  if actor is null or draft_id is null or post_audience is null
    or post_audience not in ('everyone', 'club_friends', 'friends') or length(coalesce(post_caption, '')) > 1500 then
    raise exception 'Routine post unavailable';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(draft_id::text, 0));
  if exists (select 1 from public.posts p where p.id = draft_id and p.user_id = actor) then return; end if;
  select jsonb_build_object('name', r.name, 'exercises', coalesce((
    select jsonb_agg(jsonb_build_object('name', e.name, 'sets', re.target_sets, 'rest', re.rest_seconds, 'externalId', media.external_id)
      order by re.position, re.id)
    from public.routine_exercises re join public.exercises e on e.id = re.exercise_id
    left join public.exercise_media_links media on media.exercise_id = e.id and media.user_id = actor
    where re.routine_id = r.id
  ), '[]'::jsonb)) into snapshot
  from public.workout_routines r where r.id = source_routine and r.user_id = actor and r.deleted_at is null;
  if snapshot is null then raise exception 'Routine unavailable'; end if;

  insert into public.posts (id, user_id, caption, discoverable, audience, shared_routine)
  values (draft_id, actor, nullif(trim(post_caption), ''), post_audience = 'everyone', post_audience, snapshot);
end
$$;
revoke execute on function public.publish_routine_post(uuid, uuid, text, text) from public, anon;
grant execute on function public.publish_routine_post(uuid, uuid, text, text) to authenticated;

create function public.is_training_post(public.posts)
returns boolean language sql stable security invoker set search_path = '' as $$
  select $1.workout_id is not null or $1.shared_routine is not null
$$;
revoke execute on function public.is_training_post(public.posts) from public, anon;
grant execute on function public.is_training_post(public.posts) to authenticated;

create function public.import_library_plan(plan_key text, sessions jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  session jsonb;
  item jsonb;
  source_id text;
  exercise_key text;
  routine_key uuid;
  marker text;
  row_position integer;
  session_position integer := 0;
  imported integer := 0;
begin
  if actor is null or plan_key is null or plan_key !~ '^[a-z0-9-]{1,50}$'
    or jsonb_typeof(sessions) is distinct from 'array' or jsonb_array_length(sessions) not between 1 and 6 then
    raise exception 'Invalid library plan';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || ':library:' || plan_key, 0));

  for session in select value from jsonb_array_elements(sessions) loop
    session_position := session_position + 1;
    marker := 'library:' || plan_key || ':' || session_position;
    if exists (select 1 from public.workout_routines r where r.user_id = actor and r.deleted_at is null and r.tags @> array[marker]) then
      continue;
    end if;
    if nullif(trim(session->>'name'), '') is null or length(session->>'name') > 80
      or jsonb_typeof(session->'exercises') is distinct from 'array'
      or jsonb_array_length(session->'exercises') not between 1 and 12 then
      raise exception 'Invalid library session';
    end if;
    insert into public.workout_routines (user_id, name, focus, tags)
      values (actor, trim(session->>'name'), left(session->>'focus', 60), array[marker]) returning id into routine_key;
    row_position := 0;
    for item in select value from jsonb_array_elements(session->'exercises') loop
      source_id := item->>'externalId';
      if source_id is null or source_id !~ '^[A-Za-z0-9_-]{1,32}$' or nullif(trim(item->>'name'), '') is null
        or coalesce((item->>'sets')::int, 0) not between 1 and 10
        or coalesce((item->>'reps')::int, 0) not between 1 and 60
        or coalesce((item->>'rest')::int, 0) not between 15 and 600 then
        raise exception 'Invalid library exercise';
      end if;
      exercise_key := actor::text || ':' || source_id;
      insert into public.exercises (id, user_id, name, muscle_group, equipment)
        values (exercise_key, actor, left(item->>'name', 120), left(item->>'muscle', 40), left(item->>'equipment', 80))
        on conflict (id) do nothing;
      insert into public.exercise_media_links (user_id, exercise_id, external_id)
        values (actor, exercise_key, source_id) on conflict (user_id, exercise_id) do nothing;
      insert into public.routine_exercises (routine_id, exercise_id, position, target_sets, target_reps, rest_seconds)
        values (routine_key, exercise_key, row_position, (item->>'sets')::int, (item->>'reps')::int, (item->>'rest')::int);
      row_position := row_position + 1;
    end loop;
    imported := imported + 1;
  end loop;
  return imported;
end
$$;
revoke execute on function public.import_library_plan(text, jsonb) from public, anon;
grant execute on function public.import_library_plan(text, jsonb) to authenticated;
