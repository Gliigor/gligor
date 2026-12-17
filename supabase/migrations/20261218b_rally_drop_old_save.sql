-- The edge function now always sends p_par; the old 7-argument version is unused.
drop function if exists public.rally_save(date, smallint, text, text, text, integer, text);
