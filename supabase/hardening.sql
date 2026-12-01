-- Optional hardening for the public share-link endpoint (run once in the Supabase SQL editor).
-- Stops someone from filling your database with thousands of fake share links per minute.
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
