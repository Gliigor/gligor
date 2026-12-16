-- Whitepaper (lead magnet) en mailinglijst.
--
-- Een bezoeker van gligor.ai laat naam en e-mail achter en krijgt de whitepaper
-- per mail. Hij wordt een lead (bron "whitepaper") met een belactie in Vandaag,
-- krijgt twee opvolgmails (dag 3 en dag 7) zolang hij nog geen afspraak heeft,
-- en komt op de mailinglijst als hij daar apart toestemming voor gaf.

-- Nieuwe bron voor leads.
alter table clients drop constraint clients_lead_source_check;
alter table clients add constraint clients_lead_source_check
  check (lead_source in ('handmatig', 'website', 'cal', 'email', 'intakelink', 'whitepaper'));

-- Nieuwe soort e-mail: de whitepapermail en de opvolgmails.
alter table emails drop constraint emails_kind_check;
alter table emails add constraint emails_kind_check
  check (kind in ('sjabloon', 'ticket', 'herinnering', 'nieuwsbrief', 'digest', 'los', 'mijlpaal', 'intakelink', 'whitepaper'));

-- ---------------------------------------------------------------------------
-- Mailinglijst
-- ---------------------------------------------------------------------------
-- Eén regel per e-mailadres. Klanten krijgen de nieuwsbrief als bestaande klant
-- (zonder vinkje); alle anderen alleen met newsletter_consent. Wie zich afmeldt,
-- krijgt niets meer, ook geen opvolgmails.
create table subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null default '',
  company text not null default '',
  client_id uuid references clients (id) on delete set null,
  source text not null default 'handmatig' check (source in ('whitepaper', 'klant', 'handmatig')),
  -- Antwoord op "Gebruik je al AI?" in het formulier.
  ai_usage text check (ai_usage in ('nee', 'soms', 'dagelijks')),
  newsletter_consent boolean not null default false,
  consent_at timestamptz,
  whitepaper_sent_at timestamptz,
  -- Geheim in de afmeldlink; geen login nodig om je af te melden.
  unsubscribe_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index subscribers_email_unique on subscribers (lower(email));
create index subscribers_client_idx on subscribers (client_id) where client_id is not null;

alter table subscribers enable row level security;
revoke all on subscribers from anon;
grant select, insert, update, delete on subscribers to authenticated;
create policy subscribers_admin on subscribers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create trigger subscribers_touch before update on subscribers for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
-- AVG-verwijdering: een klant vergeten haalt hem ook van de mailinglijst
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
  delete from subscribers
  where client_id = p_client_id
     or lower(email) = (select lower(email) from clients where id = p_client_id);
  update gifts set client_label = '(verwijderde klant)', description = '' where client_id = p_client_id;
  update clients set referred_by = null where referred_by = p_client_id;
  delete from clients where id = p_client_id;
  update audit_log set old_data = null, new_data = null where client_id = p_client_id;
  insert into audit_log (table_name, record_id, client_id, action, actor)
  values ('clients', p_client_id, p_client_id, 'vergeten (AVG)', auth.uid());
end;
$$;
