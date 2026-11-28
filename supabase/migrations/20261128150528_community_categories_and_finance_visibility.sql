-- The profiles update policy already limits authenticated users to their own row.
grant update (hide_finances) on public.profiles to authenticated;

-- Keep the primary category for earlier app versions.
alter table public.communities add column additional_categories text[] not null default '{}'
  check (cardinality(additional_categories) <= 26
    and array_position(additional_categories, null) is null
    and array_position(additional_categories, '') is null);
grant update (additional_categories) on public.communities to authenticated;
create index communities_additional_categories_idx on public.communities using gin (additional_categories);

create function public.create_community_with_categories(
  draft_id uuid, community_name text, community_bio text, community_category text,
  additional_categories text[], cover_url text
)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved_cover text;
begin
  insert into public.communities (id, owner_id, name, bio, category, additional_categories, photo_url)
    values (draft_id, actor, trim(community_name), coalesce(trim(community_bio), ''),
      trim(community_category), additional_categories, cover_url)
    on conflict (id) do nothing;
  select c.photo_url into saved_cover from public.communities c where c.id = draft_id and c.owner_id = actor;
  if not found then raise exception 'Community unavailable'; end if;
  return saved_cover;
end
$$;

create function public.list_community_cards_with_categories(
  mine_only boolean, category_filter text default null, search_term text default null
)
returns table (
  id uuid, owner_id uuid, name text, bio text, category text,
  additional_categories text[], photo_url text, member_total integer
)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.owner_id, c.name, c.bio, c.category, c.additional_categories, c.photo_url,
    1 + (select count(*)::int from public.community_members m where m.community_id = c.id) as member_total
  from public.communities c
  cross join (select auth.uid() as id) me
  where me.id is not null
    and mine_only = (c.owner_id = me.id or exists (
      select 1 from public.community_members m where m.community_id = c.id and m.user_id = me.id
    ))
    and (category_filter is null or c.category = category_filter or c.additional_categories @> array[category_filter])
    and (nullif(trim(search_term), '') is null or strpos(lower(c.name), lower(trim(search_term))) > 0)
  order by member_total desc, c.created_at desc, c.id
  limit 60
$$;

revoke execute on function public.create_community_with_categories(uuid, text, text, text, text[], text),
  public.list_community_cards_with_categories(boolean, text, text) from public, anon;
grant execute on function public.create_community_with_categories(uuid, text, text, text, text[], text),
  public.list_community_cards_with_categories(boolean, text, text) to authenticated;

create or replace function app_private.welcome_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_notifications (recipient_id, kind, title)
  values (new.id, 'app', 'Seu perfil está pronto.');
  return new;
end
$$;

update public.app_notifications set title = 'Seu perfil está pronto.'
where kind = 'app' and title = 'Seu perfil está pronto. Confira o progresso do mês em Resumo mensal.';
