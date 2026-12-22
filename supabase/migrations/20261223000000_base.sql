-- One small question the health check can ask before any table exists.
-- It returns nothing about anyone, so signed-out callers may run it.
create function public.ping()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select true $$;

revoke execute on function public.ping() from public, anon, authenticated;
grant execute on function public.ping() to anon, authenticated;
