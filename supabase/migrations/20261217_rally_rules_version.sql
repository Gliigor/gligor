-- Pepe Rally: each physics/track version gets its own leaderboard, because runs
-- made under other rules can't be replayed. Older runs stay stored (ver = 1).
alter table public.rally_runs add column ver smallint not null default 1 check (ver between 1 and 999);
alter table public.rally_runs drop constraint rally_runs_pkey;
alter table public.rally_runs add primary key (day, ver, player);
drop index public.rally_runs_board;
create index rally_runs_board on public.rally_runs (day, ver, ticks, improved_at);

drop function public.rally_save(date, text, text, text, integer, text);
create function public.rally_save(p_day date, p_ver smallint, p_player text, p_name text, p_color text, p_ticks integer, p_inputs text)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.rally_runs as r (day, ver, player, name, color, ticks, inputs)
  values (p_day, p_ver, p_player, p_name, p_color, p_ticks, p_inputs)
  on conflict (day, ver, player) do update set
    name = excluded.name,
    color = excluded.color,
    inputs = case when excluded.ticks < r.ticks then excluded.inputs else r.inputs end,
    improved_at = case when excluded.ticks < r.ticks then now() else r.improved_at end,
    ticks = least(r.ticks, excluded.ticks);
$$;
revoke execute on function public.rally_save(date, smallint, text, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.rally_save(date, smallint, text, text, text, integer, text) to service_role;
