-- Old guest driver ids that were merged into an account. A browser that still holds one of
-- these ids (e.g. a second device that never logged in) must log in before it can save times,
-- so the same person can't show up twice on a leaderboard.
create table if not exists public.rally_player_aliases (
  player text primary key,
  account_id uuid not null references public.rally_accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.rally_player_aliases enable row level security;
revoke all on public.rally_player_aliases from public, anon, authenticated;

-- The account that owns a driver id, directly or through an old guest id.
create or replace function public.rally_account_by_player(p_player text)
returns setof public.rally_accounts
language sql stable set search_path = '' as $$
  select a.* from public.rally_accounts a where a.player = p_player
  union all
  select a.* from public.rally_player_aliases x join public.rally_accounts a on a.id = x.account_id
   where x.player = p_player and not exists (select 1 from public.rally_accounts b where b.player = p_player)
  limit 1;
$$;
revoke execute on function public.rally_account_by_player(text) from public, anon, authenticated;
grant execute on function public.rally_account_by_player(text) to service_role;

-- Merging a guest into an account now also remembers the guest id.
create or replace function public.rally_merge_player(p_from text, p_to text)
returns void language sql set search_path = '' as $$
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
  insert into public.rally_player_aliases (player, account_id)
  select p_from, a.id from public.rally_accounts a where a.player = p_to and p_from <> p_to
  on conflict (player) do nothing;
$$;
