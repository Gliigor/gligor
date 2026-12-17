-- Pepe Rally accounts: log in with a link sent by email (no password).
-- An account owns one driver id ("player"), so its times follow you to any device.
create table if not exists public.rally_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and length(email) <= 254),
  player text not null unique check (player ~ '^[a-z0-9]{8,40}$'),
  created_at timestamptz not null default now()
);

-- One-time login links. Only a hash of the token is stored.
create table if not exists public.rally_login_tokens (
  token_hash text primary key,
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists rally_login_tokens_email on public.rally_login_tokens (email, created_at desc);

-- Signed-in browsers. Only a hash of the session token is stored.
create table if not exists public.rally_sessions (
  token_hash text primary key,
  account_id uuid not null references public.rally_accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

alter table public.rally_accounts enable row level security;
alter table public.rally_login_tokens enable row level security;
alter table public.rally_sessions enable row level security;
revoke all on public.rally_accounts, public.rally_login_tokens, public.rally_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.rally_accounts, public.rally_login_tokens, public.rally_sessions to service_role;

-- Use a login link once: returns its email if it was valid and unused.
create or replace function public.rally_use_token(p_hash text)
returns text
language sql
security invoker
set search_path = ''
as $$
  update public.rally_login_tokens
     set used_at = now()
   where token_hash = p_hash and used_at is null and expires_at > now()
  returning email;
$$;

-- Move a browser's anonymous runs onto an account's driver id, keeping the faster time per day.
create or replace function public.rally_merge_player(p_from text, p_to text)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.rally_runs as r (day, ver, player, name, color, ticks, inputs, par, created_at, improved_at)
  select day, ver, p_to, name, color, ticks, inputs, par, created_at, improved_at
    from public.rally_runs where player = p_from
  on conflict (day, ver, player) do update set
    ticks = excluded.ticks,
    inputs = excluded.inputs,
    par = excluded.par,
    improved_at = excluded.improved_at
  where excluded.ticks < r.ticks;
  delete from public.rally_runs where player = p_from;
$$;

-- Old login links are useless after a day.
create or replace function public.rally_cleanup_tokens()
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.rally_login_tokens where created_at < now() - interval '1 day';
$$;

revoke execute on function public.rally_use_token(text), public.rally_merge_player(text, text), public.rally_cleanup_tokens() from public, anon, authenticated;
grant execute on function public.rally_use_token(text), public.rally_merge_player(text, text), public.rally_cleanup_tokens() to service_role;
