-- Pepe Rally: medals, driver profiles and the podium-days leaderboard.
-- Each run stores the day's "par" (the autopilot's time) so its medal can be shown later.
alter table public.rally_runs add column if not exists par integer check (par is null or par > 0);
create index if not exists rally_runs_player on public.rally_runs (player, day desc);

-- The 7-argument rally_save stays until the new edge function is live (dropped in the next migration).
create or replace function public.rally_save(p_day date, p_ver smallint, p_player text, p_name text, p_color text, p_ticks integer, p_inputs text, p_par integer)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.rally_runs as r (day, ver, player, name, color, ticks, inputs, par)
  values (p_day, p_ver, p_player, p_name, p_color, p_ticks, p_inputs, p_par)
  on conflict (day, ver, player) do update set
    name = excluded.name,
    color = excluded.color,
    par = excluded.par,
    inputs = case when excluded.ticks < r.ticks then excluded.inputs else r.inputs end,
    improved_at = case when excluded.ticks < r.ticks then now() else r.improved_at end,
    ticks = least(r.ticks, excluded.ticks);
$$;

-- Every day's final standings, using the newest rules version raced that day.
create or replace view public.rally_standings
with (security_invoker = true) as
with latest as (
  select day, max(ver) as ver from public.rally_runs group by day
)
select r.day, r.ver, r.player, r.name, r.color, r.ticks, r.par,
       row_number() over (partition by r.day order by r.ticks, r.improved_at) as rank,
       count(*) over (partition by r.day) as total
from public.rally_runs r
join latest l on l.day = r.day and l.ver = r.ver;

-- One driver's history (newest first).
create or replace function public.rally_profile(p_player text)
returns table (day date, ticks integer, par integer, rank bigint, total bigint, name text, color text)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.day, s.ticks, s.par, s.rank, s.total, s.name, s.color
  from public.rally_standings s
  where s.player = p_player
  order by s.day desc
  limit 90;
$$;

-- How many finished days each driver ended 1st, 2nd or 3rd.
create or replace function public.rally_hall(p_before date)
returns table (player text, name text, color text, firsts bigint, seconds bigint, thirds bigint, days bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with done as (
    select * from public.rally_standings where day < p_before
  ),
  latest_name as (
    select distinct on (player) player, name, color from done order by player, day desc
  )
  select d.player, n.name, n.color,
         count(*) filter (where d.rank = 1),
         count(*) filter (where d.rank = 2),
         count(*) filter (where d.rank = 3),
         count(*)
  from done d join latest_name n on n.player = d.player
  group by d.player, n.name, n.color
  having count(*) filter (where d.rank <= 3) > 0
  order by 4 desc, 5 desc, 6 desc, 7 desc
  limit 50;
$$;

revoke all on public.rally_standings from public, anon, authenticated;
grant select on public.rally_standings to service_role;
revoke execute on function public.rally_save(date, smallint, text, text, text, integer, text, integer) from public, anon, authenticated;
revoke execute on function public.rally_profile(text) from public, anon, authenticated;
revoke execute on function public.rally_hall(date) from public, anon, authenticated;
grant execute on function public.rally_save(date, smallint, text, text, text, integer, text, integer) to service_role;
grant execute on function public.rally_profile(text) to service_role;
grant execute on function public.rally_hall(date) to service_role;
