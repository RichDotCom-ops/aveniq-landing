create table public.aveniq_cv_canvases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled canvas',
  notes text not null default '',
  objs jsonb not null default '[]'::jsonb,
  plan jsonb,
  share_id text,
  share_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index aveniq_cv_canvases_user_idx on public.aveniq_cv_canvases (user_id, updated_at desc);
alter table public.aveniq_cv_canvases enable row level security;
create policy cv_select_own on public.aveniq_cv_canvases for select to authenticated using ((select auth.uid()) = user_id);
create policy cv_insert_own on public.aveniq_cv_canvases for insert to authenticated with check ((select auth.uid()) = user_id);
create policy cv_update_own on public.aveniq_cv_canvases for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy cv_delete_own on public.aveniq_cv_canvases for delete to authenticated using ((select auth.uid()) = user_id);

create table public.aveniq_cv_shares (
  id text primary key,
  key text not null,
  title text not null default '',
  plan jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.aveniq_cv_shares enable row level security;

create function public.aveniq_cv_save_share(p_id text, p_key text, p_title text, p_plan jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_id !~ '^[A-Za-z0-9]{8,24}$' or length(coalesce(p_key,'')) < 16 then raise exception 'bad id'; end if;
  if jsonb_typeof(p_plan) <> 'object' or pg_column_size(p_plan) > 100000 then raise exception 'bad plan'; end if;
  insert into public.aveniq_cv_shares (id, key, title, plan)
  values (p_id, p_key, left(coalesce(p_title,''), 120), p_plan)
  on conflict (id) do update set title = excluded.title, plan = excluded.plan, updated_at = now()
  where public.aveniq_cv_shares.key = excluded.key;
  if not found then raise exception 'not allowed'; end if;
end $$;

create function public.aveniq_cv_get_share(p_id text)
returns table (title text, plan jsonb) language sql stable security definer set search_path = '' as $$
  select s.title, s.plan from public.aveniq_cv_shares s where s.id = p_id
$$;

create function public.aveniq_cv_unshare(p_id text, p_key text)
returns void language sql security definer set search_path = '' as $$
  delete from public.aveniq_cv_shares where id = p_id and key = p_key
$$;

revoke all on function public.aveniq_cv_save_share(text,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.aveniq_cv_get_share(text) from public, anon, authenticated;
revoke all on function public.aveniq_cv_unshare(text,text) from public, anon, authenticated;
grant execute on function public.aveniq_cv_save_share(text,text,text,jsonb) to anon, authenticated;
grant execute on function public.aveniq_cv_get_share(text) to anon, authenticated;
grant execute on function public.aveniq_cv_unshare(text,text) to anon, authenticated;
create table if not exists public.aveniq_cv_secrets (
  name text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.aveniq_cv_secrets enable row level security;
revoke all on table public.aveniq_cv_secrets from anon, authenticated;
-- 1) live rooms: the saved copy of a shared, live-edited canvas (anyone with the unguessable link can join)
create table if not exists public.aveniq_cv_rooms (
  id text primary key check (id ~ '^[A-Za-z0-9]{16,32}$'),
  owner_key text not null,
  state text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.aveniq_cv_rooms enable row level security;   -- no policies: only the functions below can touch it

create or replace function public.aveniq_cv_room_get(p_id text)
returns table (state text) language sql stable security definer set search_path = '' as $$
  select r.state from public.aveniq_cv_rooms r where r.id = p_id
$$;

create or replace function public.aveniq_cv_room_put(p_id text, p_key text, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_id !~ '^[A-Za-z0-9]{16,32}$' or length(coalesce(p_key,'')) < 16 then raise exception 'bad id'; end if;
  if length(coalesce(p_state,'')) > 600000 then raise exception 'too large'; end if;
  if not exists (select 1 from public.aveniq_cv_rooms where id = p_id)
     and (select count(*) from public.aveniq_cv_rooms where created_at > now() - interval '1 minute') > 30 then
    raise exception 'busy';
  end if;
  insert into public.aveniq_cv_rooms (id, owner_key, state) values (p_id, p_key, p_state)
  on conflict (id) do update set state = excluded.state, updated_at = now()
  where public.aveniq_cv_rooms.updated_at < now() - interval '1 second';
end $$;

create or replace function public.aveniq_cv_room_close(p_id text, p_key text)
returns void language sql security definer set search_path = '' as $$
  delete from public.aveniq_cv_rooms where id = p_id and owner_key = p_key
$$;

revoke all on function public.aveniq_cv_room_get(text) from public, anon, authenticated;
revoke all on function public.aveniq_cv_room_put(text,text,text) from public, anon, authenticated;
revoke all on function public.aveniq_cv_room_close(text,text) from public, anon, authenticated;
grant execute on function public.aveniq_cv_room_get(text) to anon, authenticated;
grant execute on function public.aveniq_cv_room_put(text,text,text) to anon, authenticated;
grant execute on function public.aveniq_cv_room_close(text,text) to anon, authenticated;

-- 2) realtime: only Aveniq live channels are allowed for the public key
create policy aveniq_live_receive on realtime.messages for select to anon, authenticated
  using ((select realtime.topic()) like 'aveniq-live-%' and realtime.messages.extension in ('broadcast','presence'));
create policy aveniq_live_send on realtime.messages for insert to anon, authenticated
  with check ((select realtime.topic()) like 'aveniq-live-%' and realtime.messages.extension in ('broadcast','presence'));

-- 3) canvases remember their live room
alter table public.aveniq_cv_canvases add column if not exists live_room text;
alter table public.aveniq_cv_canvases add column if not exists live_key text;

-- 4) flood guard on share links (public write endpoint)
create or replace function public.aveniq_cv_save_share(p_id text, p_key text, p_title text, p_plan jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_id !~ '^[A-Za-z0-9]{8,24}$' or length(coalesce(p_key,'')) < 16 then raise exception 'bad id'; end if;
  if jsonb_typeof(p_plan) <> 'object' or pg_column_size(p_plan) > 100000 then raise exception 'bad plan'; end if;
  if not exists (select 1 from public.aveniq_cv_shares where id = p_id)
     and (select count(*) from public.aveniq_cv_shares where created_at > now() - interval '1 minute') > 60 then
    raise exception 'busy';
  end if;
  insert into public.aveniq_cv_shares (id, key, title, plan)
  values (p_id, p_key, left(coalesce(p_title,''), 120), p_plan)
  on conflict (id) do update set title = excluded.title, plan = excluded.plan, updated_at = now()
  where public.aveniq_cv_shares.key = excluded.key;
  if not found then raise exception 'not allowed'; end if;
end $$;

-- 5) daily caps for the AI / speech functions (protects the Groq key from abuse)
create table if not exists public.aveniq_cv_usage (
  day date not null,
  kind text not null,
  n integer not null default 0,
  primary key (day, kind)
);
alter table public.aveniq_cv_usage enable row level security;
revoke all on table public.aveniq_cv_usage from anon, authenticated;