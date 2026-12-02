alter table public.user_settings add column tally_onboarding jsonb
  check (tally_onboarding is null or jsonb_typeof(tally_onboarding) = 'object');

create function public.finish_tally_onboarding(answers jsonb, health_plan jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  completed boolean;
  modules text[];
  name text := btrim(answers->>'name');
  water integer := (health_plan->>'waterMl')::integer;
  salary numeric := (answers->>'salary')::numeric;
  days smallint := (answers->>'days')::smallint;
begin
  if actor is null then raise exception 'Autenticação necessária.' using errcode = '42501'; end if;

  select onboarding_completed into strict completed
    from public.profiles where id = actor for update;
  if completed then return; end if;

  if jsonb_typeof(answers) is distinct from 'object' or length(answers::text) > 6000
    or jsonb_typeof(health_plan) is distinct from 'object' or length(health_plan::text) > 2000
    or name is null or char_length(name) not between 1 and 60
    or water is null or water not between 250 and 15000 or water % 250 <> 0
    or salary not between 0 and 100000000 or days not between 1 and 7 then
    raise exception 'Respostas inválidas.' using errcode = '22023';
  end if;

  select array_agg(distinct module) into modules
    from jsonb_array_elements_text(answers->'modules') module;
  if modules is null or not modules <@ array['tasks', 'habits', 'finance', 'workouts', 'calendar']::text[] then
    raise exception 'Selecione pelo menos um módulo válido.' using errcode = '22023';
  end if;

  insert into public.user_settings (user_id, water_goal_ml, monthly_income, weekly_frequency, experience_level, training_goal, tally_onboarding)
  values (actor, water, case when 'finance' = any(modules) then salary end,
    case when 'workouts' = any(modules) then days end,
    case when 'workouts' = any(modules) and answers->>'trainingLevel' in ('beginner', 'intermediate', 'advanced') then answers->>'trainingLevel' end,
    case when 'workouts' = any(modules) then case answers->>'goal' when 'gain' then 'muscle_gain' when 'lose' then 'fat_loss' end end,
    jsonb_build_object('answers', answers, 'healthPlan', health_plan))
  on conflict (user_id) do update set water_goal_ml = excluded.water_goal_ml, monthly_income = excluded.monthly_income,
    weekly_frequency = excluded.weekly_frequency, experience_level = excluded.experience_level,
    training_goal = excluded.training_goal, tally_onboarding = excluded.tally_onboarding;

  if modules && array['tasks', 'habits']::text[] then
    insert into public.habits (user_id, name, icon, category)
    select actor, habit.name, habit.icon, habit.category
    from (values
      ('water', 'Beber ' || replace(trim_scale(water::numeric / 1000)::text, '.', ',') || ' L de água', 'water', 'health'),
      ('read', 'Ler', 'read', 'mindfulness'),
      ('meditation', 'Meditar', 'meditation', 'mindfulness'),
      ('sleep', 'Dormir cedo', 'moon', 'health'),
      ('deepwork', 'Estudar', 'deepwork', 'discipline'),
      ('custom', left(nullif(btrim(answers->>'customHabit'), ''), 60), 'deepwork', 'discipline')
    ) as habit(key, name, icon, category)
    where (answers->'habits') ? habit.key and habit.name is not null
      and not exists (
        select 1 from public.habits h where h.user_id = actor and h.deleted_at is null
          and (h.name = habit.name or (habit.key = 'water' and h.icon = 'water'))
      );
  end if;

  insert into public.xp_events (user_id, source, amount)
  select actor, 'onboarding', 100
  where not exists (select 1 from public.xp_events where user_id = actor and source = 'onboarding');

  update public.profiles
    set display_name = name, enabled_modules = modules, onboarding_completed = true
    where id = actor;
end;
$$;

revoke execute on function public.finish_tally_onboarding(jsonb, jsonb) from public, anon;
grant execute on function public.finish_tally_onboarding(jsonb, jsonb) to authenticated;
