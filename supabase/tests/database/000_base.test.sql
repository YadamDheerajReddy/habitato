begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(4);

select has_function('public', 'ping', array[]::name[], 'ping exists');
select function_privs_are('public', 'ping', array[]::name[], 'anon', array['EXECUTE'], 'a signed-out visitor can ping');
select isnt_definer('public', 'ping', array[]::name[], 'ping has no extra rights');

set local role anon;
select is(public.ping(), true, 'the database answers');

select * from finish();
rollback;
