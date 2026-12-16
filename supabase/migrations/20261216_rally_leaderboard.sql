-- Pepe Rally leaderboard, applied to the "gligor-games" Supabase project.
-- One row per player per day, holding their best verified run.
create table public.rally_runs (
  day date not null,
  player text not null check (player ~ '^[a-z0-9]{8,40}$'),
  name text not null check (char_length(name) between 1 and 16),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  ticks integer not null check (ticks > 0),
  inputs text not null check (char_length(inputs) <= 120000),
  created_at timestamptz not null default now(),
  improved_at timestamptz not null default now(),
  primary key (day, player)
);
create index rally_runs_board on public.rally_runs (day, ticks, improved_at);

-- Only the edge function (service role) reads or writes; nothing is open to the public API.
alter table public.rally_runs enable row level security;
revoke all on public.rally_runs from anon, authenticated;

-- Save a run, keeping the player's faster time and its key presses.
create or replace function public.rally_save(p_day date, p_player text, p_name text, p_color text, p_ticks integer, p_inputs text)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.rally_runs as r (day, player, name, color, ticks, inputs)
  values (p_day, p_player, p_name, p_color, p_ticks, p_inputs)
  on conflict (day, player) do update set
    name = excluded.name,
    color = excluded.color,
    inputs = case when excluded.ticks < r.ticks then excluded.inputs else r.inputs end,
    improved_at = case when excluded.ticks < r.ticks then now() else r.improved_at end,
    ticks = least(r.ticks, excluded.ticks);
$$;
revoke execute on function public.rally_save(date, text, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.rally_save(date, text, text, text, integer, text) to service_role;
