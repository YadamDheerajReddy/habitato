-- What the outside world can reach. A new function or table fails here until someone decides who may use it.
begin;
set local search_path = extensions, public;
select no_plan();
select is((select array_agg(format('%s.%s', n.nspname, c.relname)) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private') and c.relkind = 'r' and not c.relrowsecurity), null, 'every table has row security on');

create function pg_temp.callable(who text, s text) returns text[] language sql as $$
  select coalesce(array_agg(distinct p.proname::text order by p.proname::text), '{}') from pg_proc p
  where p.pronamespace = s::regnamespace and has_function_privilege(who, p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') $$;
select is(pg_temp.callable('anon', 'public'), array['guest_pass_view', 'ping'], 'signed out, only these two functions can be called');
select is(pg_temp.callable('anon', 'private'), '{}', 'and nothing private');
select is(pg_temp.callable('authenticated', 'public'), array['add_attachment', 'add_blocks', 'add_comment', 'admit_guest', 'assign_issue', 'cancel_guest_pass',
  'check_guest_pass', 'community_metrics', 'community_pulse', 'create_community', 'create_guest_pass', 'create_invite', 'create_issue',
  'decide_disclosure', 'decide_request', 'demo_fast_forward', 'disclosed_name', 'end_membership', 'find_similar', 'get_my_pass', 'guest_pass_view',
  'import_invites', 'ledger_payloads', 'list_issues', 'merge_issue', 'my_places', 'ping', 'post_announcement', 'preview_invite', 'rate_issue', 'redeem_invite', 'refuse_guest',
  'remove_place', 'request_disclosure', 'revoke_invite', 'set_priority', 'set_up_community', 'start_upload', 'toggle_support', 'transition_issue', 'update_member', 'verify_issue_ledger'], 'signed in, exactly these');
select is(pg_temp.callable('service_role', 'public'), array['worker_claim_jobs', 'worker_finish_job'], 'the worker gets its two');
select is(pg_temp.callable('authenticated', 'private'), array['can_view', 'clock', 'has_role', 'is_open', 'may_read_internal', 'my_communities', 'photo_issue', 'photo_owner', 'place_label', 'shares_community'], 'row security uses only these helpers');
select is((select array_agg(p.oid::regprocedure::text) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  and not coalesce(p.proconfig @> array['search_path=""'], false)), null, 'every function fixes its search path');

select is((select array_agg(format('%s %s', g.privilege_type, g.table_name)) from information_schema.role_table_grants g
  where g.table_schema in ('public', 'private') and g.grantee in ('anon', 'PUBLIC')), null, 'signed out, no table can be touched');
select is((select array_agg(format('%s %s', lower(g.privilege_type), g.table_name) order by g.privilege_type, g.table_name) from information_schema.role_table_grants g
  where g.table_schema = 'public' and g.grantee = 'authenticated' and g.privilege_type <> 'SELECT'),
  array['delete locations', 'delete push_subscriptions'], 'signed in, whole-table writes are limited to these');
select is((select array_agg(format('%s %s.%s', lower(g.privilege_type), g.table_name, g.column_name) order by g.table_name, g.privilege_type, g.column_name)
  from information_schema.column_privileges g where g.table_schema = 'public' and g.grantee = 'authenticated' and g.privilege_type in ('INSERT', 'UPDATE')),
  array['update categories.default_assignee_id', 'update categories.default_priority', 'update categories.icon', 'update categories.is_active', 'update categories.name', 'update categories.sort_order',
    'update communities.safe_contacts',
    'insert locations.community_id', 'insert locations.is_gate', 'insert locations.kind', 'insert locations.map_shape', 'insert locations.name', 'insert locations.parent_id', 'insert locations.sort_order',
    'update locations.is_gate', 'update locations.map_shape', 'update locations.name', 'update locations.sort_order',
    'update profiles.avatar_path', 'update profiles.full_name', 'update profiles.locale',
    'insert push_subscriptions.auth', 'insert push_subscriptions.endpoint', 'insert push_subscriptions.p256dh', 'insert push_subscriptions.user_id',
    'update sla_policies.ack_minutes', 'update sla_policies.resolve_minutes'], 'and to these columns');

-- The few direct writes still belong to the right people.
select tests.world();
create function tests.changed(statement text) returns bigint language plpgsql as $$
declare n bigint; begin execute statement; get diagnostics n = row_count; return n; end $$;
select tests.login('g_admin');
select is(tests.changed('update public.sla_policies set ack_minutes = 20'), 4::bigint, 'an admin changes their own deadlines, and nobody else''s');
select is(tests.changed('update public.communities set safe_contacts = ''[{"name": "Helpline"}]'''), 1::bigint, 'and their own outside contacts');
select is(tests.try(format('update public.categories set is_active = false where id = %L', tests.category('g', 'conduct'))) like '%sensitive_stays_on%', true, 'but conduct cannot be turned off');
select is(tests.changed('update public.profiles set full_name = ''Mine'''), 1::bigint, 'anyone renames only themself');
select is(tests.try(format('insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (%L, ''https://x.invalid'', ''k'', ''a'')', tests.id('resident'))) like '%row-level security%', true, 'and subscribes only their own phone');
select tests.login('manager');
select is(tests.changed('update public.sla_policies set ack_minutes = 1') + tests.changed('update public.categories set name = ''X''') + tests.changed('update public.locations set name = ''X''') + tests.changed('delete from public.locations'), 0::bigint, 'a manager changes none of the rules');
select is(tests.try(format('insert into public.locations (community_id, kind, name) values (%L, ''block'', ''New'')', tests.id('g'))) like '%row-level security%', true, 'or the places');

-- A visitor from the API cannot move the clock.
select tests.root();
select ok(pg_get_functiondef('private.clock'::regproc) ~ 'session_user = ''authenticator''', 'the test clock is ignored for API requests');
select * from finish();
rollback;
