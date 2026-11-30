create table app_private.google_login_returns (
  ticket text primary key check (ticket ~ '^[0-9a-f]{64}$'),
  login_code text not null,
  expires_at timestamptz not null default now() + interval '5 minutes'
);
create index google_login_returns_expiration on app_private.google_login_returns (expires_at);
alter table app_private.google_login_returns enable row level security;
grant usage on schema app_private to service_role;
grant select, insert, delete on app_private.google_login_returns to service_role;

create function public.store_google_login_return(target_ticket text, auth_code text)
returns void language sql security invoker set search_path = '' as $$
  delete from app_private.google_login_returns where expires_at <= now();
  insert into app_private.google_login_returns(ticket, login_code)
    values (target_ticket, auth_code) on conflict (ticket) do nothing;
$$;

create function public.take_google_login_return(target_ticket text)
returns text language sql security invoker set search_path = '' as $$
  delete from app_private.google_login_returns where ticket = target_ticket and expires_at > now()
    returning login_code;
$$;

revoke execute on function public.store_google_login_return(text,text), public.take_google_login_return(text)
  from public, anon, authenticated;
grant execute on function public.store_google_login_return(text,text), public.take_google_login_return(text) to service_role;

