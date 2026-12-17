-- Pepe Rally: a driver name picked once for the account (used on every device).
alter table public.rally_accounts add column if not exists name text check (name is null or length(name) between 1 and 16);
