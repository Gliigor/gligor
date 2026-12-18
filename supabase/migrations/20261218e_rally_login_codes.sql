-- Pepe Rally: a 4-digit login code in every login email, next to the link.
-- The code and link share a row, so using either one spends both.
alter table public.rally_login_tokens add column if not exists code_hash text;
alter table public.rally_login_tokens add column if not exists attempts int not null default 0;

-- Try the code from the newest login email for this address. Returns the email on a match.
-- Each code allows 5 tries and each address 10 wrong tries a day, so a code can't be guessed.
create or replace function public.rally_use_code(p_email text, p_hash text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t public.rally_login_tokens;
begin
  if (select coalesce(sum(attempts), 0) from public.rally_login_tokens
       where email = p_email and created_at > now() - interval '1 day') >= 10 then
    return null;
  end if;
  select * into t from public.rally_login_tokens
   where email = p_email and code_hash is not null
   order by created_at desc limit 1
   for update;
  if not found or t.used_at is not null or t.expires_at <= now() or t.attempts >= 5 then
    return null;
  end if;
  if t.code_hash = p_hash then
    update public.rally_login_tokens set used_at = now() where token_hash = t.token_hash;
    return p_email;
  end if;
  update public.rally_login_tokens set attempts = attempts + 1 where token_hash = t.token_hash;
  return null;
end;
$$;

revoke execute on function public.rally_use_code(text, text) from public, anon, authenticated;
grant execute on function public.rally_use_code(text, text) to service_role;
