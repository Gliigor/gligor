-- Cal.com-afspraken. Eén rij per boeking (uid van Cal.com). Een verplaatsing
-- maakt in Cal.com een nieuwe boeking: de oude krijgt status "verplaatst" en
-- de nieuwe verwijst ernaar met previous_uid.

create table bookings (
  id uuid primary key default gen_random_uuid(),
  uid text not null unique,
  client_id uuid references clients (id) on delete cascade,
  title text not null default '',
  start_at timestamptz not null,
  end_at timestamptz,
  name text not null default '',
  email text not null default '',
  phone text,
  notes text not null default '',
  meeting_url text,
  status text not null default 'gepland' check (status in ('gepland', 'verplaatst', 'geannuleerd')),
  previous_uid text,
  -- De laatste payload van Cal.com (webhook of API), voor naslag.
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_start_idx on bookings (start_at);
create index bookings_client_idx on bookings (client_id, start_at);
create trigger bookings_touch before update on bookings for each row execute function touch_updated_at();

alter table bookings enable row level security;
revoke all on bookings from anon;
grant select, insert, update, delete on bookings to authenticated;
create policy bookings_admin on bookings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- AVG-verwijdering: ook boekingen die (nog) niet aan de klant hangen, op e-mailadres
-- ---------------------------------------------------------------------------
create or replace function public.forget_client(p_client_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('role', true), 'none') in ('anon', 'authenticated') and not public.is_admin() then
    raise exception 'geen toegang';
  end if;
  delete from bookings
  where client_id = p_client_id
     or (email <> '' and lower(email) = (select lower(email) from clients where id = p_client_id));
  update gifts set client_label = '(verwijderde klant)', description = '' where client_id = p_client_id;
  update clients set referred_by = null where referred_by = p_client_id;
  delete from clients where id = p_client_id;
  update audit_log set old_data = null, new_data = null where client_id = p_client_id;
  insert into audit_log (table_name, record_id, client_id, action, actor)
  values ('clients', p_client_id, p_client_id, 'vergeten (AVG)', auth.uid());
end;
$$;
