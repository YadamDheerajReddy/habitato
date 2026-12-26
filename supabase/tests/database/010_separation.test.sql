-- Document 04, section 9: tests 1 to 4.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world();
select tests.fill();

-- Every table in public, with the rows in it that belong to community "g".
create temp table scope as
select c.relname as t, case
    when c.relname = 'communities' then format('id = %L', tests.id('g'))
    when c.relname = 'profiles' then format('id in (select id from tests.names where name in (''manager'', ''resident'', ''guard''))')
    when c.relname = 'staff_categories' then format('membership_id = %L', tests.id('m:staff'))
    when c.relname = 'push_subscriptions' then format('user_id = %L', tests.id('resident'))
    when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = c.relname and column_name = 'community_id')
      then format('community_id = %L', tests.id('g'))
    when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = c.relname and column_name = 'issue_id')
      then 'issue_id in (select id from tests.names where name in (''open'', ''done'', ''secret'', ''secret_open_to_both''))'
  end as belongs
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'status_transitions';
grant select on scope to anon, authenticated;
grant select on tests.names to anon, authenticated;

create function tests.count_rows(t text, belongs text) returns text language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from public.%I where %s', t, belongs) into n;
  return n::text;
exception when insufficient_privilege then return 'refused';
end $$;

select is(array_agg(t::text order by t), null, 'the fixture has rows to hide in every table')
from scope where belongs is null or tests.count_rows(t, belongs) = '0';

select tests.login('student');
select is(array_agg(t || '=' || tests.count_rows(t, belongs) order by t), null,
  '1. a member of another community reads zero rows from every table')
from scope where tests.count_rows(t, belongs) not in ('0', 'refused');
select tests.login('h_admin');
select is(array_agg(t || '=' || tests.count_rows(t, belongs) order by t), null,
  '1. and so does its admin')
from scope where tests.count_rows(t, belongs) not in ('0', 'refused');
select is(tests.try(format('select public.%s', call)), 'NOT_FOUND', '1. ' || call || ' answers "not found" from outside')
from unnest(array[
  format('add_comment(%L, ''hello'', false)', tests.id('open')), format('toggle_support(%L)', tests.id('open')),
  format('transition_issue(%L, ''acknowledged'', null)', tests.id('open')), format('verify_issue_ledger(%L)', tests.id('open')),
  format('ledger_payloads(%L)', tests.id('open')), format('community_pulse(%L)', tests.id('g')),
  format('community_metrics(%L, 30)', tests.id('g')), format('community_trends(%L, 30)', tests.id('g')), format('find_similar(%L, ''Problem open'')', tests.id('g')),
  format('assign_issue(%L, %L)', tests.id('open'), tests.id('staff')), format('set_priority(%L, ''low'', ''why'')', tests.id('open')),
  format('end_membership(%L, ''why'')', tests.id('m:resident')), format('update_member(%L, ''{}'')', tests.id('m:resident')),
  format('create_invite(%L)', tests.id('g')), format('post_announcement(%L, ''Hello'', ''World'')', tests.id('g'))]) as call;

select tests.logout();
select is(array_agg(t || '=' || tests.count_rows(t, belongs) order by t), null,
  '2. a signed-out visitor reads zero rows from every table')
from scope where tests.count_rows(t, belongs) not in ('0', 'refused');
select is(tests.count_rows('status_transitions', 'true'), 'refused', '2. not even the list of moves');

select tests.login('g_admin');
select throws_ok(format('update public.issues set title = ''Changed'' where id = %L', tests.id('open')), '42501', null, '3. an admin cannot update an issue directly');
select throws_ok('insert into public.issues (title) values (''Hello there'')', '42501', null, '3. or insert one');
select throws_ok('delete from public.issues', '42501', null, '3. or delete one');
select throws_ok('insert into public.issue_events (seq) values (1)', '42501', null, '3. or insert a ledger entry');
select throws_ok('update public.issue_events set note = ''x''', '42501', null, '3. or update one');
select throws_ok('update public.memberships set role = ''admin''', '42501', null, '3. or change a role directly');
select throws_ok('insert into public.guest_passes (party_size) values (1)', '42501', null, '3. or make a guest pass directly');

select tests.login('resident');
select cmp_ok((select count(*) from public.issues), '>=', 2::bigint, '4. an active member sees issues');
select tests.root();
update public.memberships set status = 'suspended' where id = tests.id('m:resident');
select tests.login('resident');
select is((select count(*) from public.issues), 0::bigint, '4. a suspended member sees none, at once');
select is((select count(*) from public.communities), 0::bigint, '4. not even the community');
select is(tests.try(format('select public.add_comment(%L, ''hi'', false)', tests.id('open'))), 'NOT_FOUND', '4. and cannot act');
select * from finish();
rollback;
