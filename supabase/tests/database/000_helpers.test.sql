-- People and places the other files share. Test databases only: this never becomes a migration.
begin;
-- New functions start closed everywhere, so open the test tools only.
alter default privileges in schema extensions grant execute on functions to public;
create extension if not exists pgtap with schema extensions;
drop schema if exists tests cascade;
create schema tests;
alter default privileges in schema tests grant execute on functions to public;
grant usage on schema tests to anon, authenticated;
create table tests.names (name text primary key, id uuid not null);

create function tests.id(n text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare found_id uuid;
begin
  select id into found_id from tests.names where name = n;
  if found_id is null then raise exception 'tests: nothing is called %', n; end if;
  return found_id;
end $$;
create function tests.remember(n text, i uuid) returns uuid language sql security definer set search_path = '' as $$
  insert into tests.names values (n, i) on conflict (name) do update set id = excluded.id returning id $$;

create function tests.root() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); end $$;
create function tests.login(n text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', tests.id(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.logout() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
end $$;
create function tests.clock(at timestamptz) returns void language plpgsql as $$
begin perform set_config('habitato.clock', at::text, true); end $$;

create function tests.person(n text) returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values (i, i || '@tests.invalid', jsonb_build_object('full_name', 'Test ' || n));
  return tests.remember(n, i);
end $$;
create function tests.member(n text, community text, r public.member_role, place text default null,
  res public.residency_type default null, handler boolean default false, here boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  perform tests.person(n);
  insert into public.memberships (community_id, user_id, role, status, location_id, residency, handles_sensitive, lives_here, joined_at)
  values (tests.id(community), tests.id(n), r, 'active', case when place is not null then tests.id(place) end, res, handler, here, private.clock())
  returning id into m;
  return tests.remember('m:' || n, m);
end $$;
create function tests.place(n text, community text, k public.location_kind, parent text default null, gate boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid;
begin
  insert into public.locations (community_id, parent_id, kind, name, is_gate)
  values (tests.id(community), case when parent is not null then tests.id(parent) end, k, n, gate) returning id into i;
  return tests.remember(n, i);
end $$;
create function tests.category(community text, k text) returns uuid language sql volatile security definer set search_path = '' as $$
  select id from public.categories where community_id = tests.id(community) and key = k $$;

-- Reports as the signed-in person, and remembers the issue by name.
create function tests.report(n text, community text, cat text, place text default null,
  vis public.issue_visibility default 'community', anon boolean default false, hide_from uuid[] default '{}',
  pri public.issue_priority default 'medium') returns uuid language plpgsql as $$
begin
  return tests.remember(n, (public.create_issue(
    p_community => tests.id(community), p_title => 'Problem ' || n, p_description => 'Details of ' || n,
    p_category => tests.category(community, cat), p_location => case when place is not null then tests.id(place) end,
    p_priority => pri, p_visibility => vis, p_anonymous => anon, p_client_id => gen_random_uuid(),
    p_exclude => hide_from) ->> 'id')::uuid);
end $$;

-- "ok", or the refusal. Lets one check try many calls.
create function tests.try(statement text) returns text language plpgsql as $$
begin execute statement; return 'ok'; exception when others then return sqlerrm; end $$;

-- Two communities. "g" is gated and "h" is a hostel. Ends as root.
create function tests.world() returns void language plpgsql as $$
begin
  perform tests.root();
  truncate tests.names;
  perform tests.person('g_admin'); perform tests.person('h_admin');
  perform tests.login('g_admin');
  perform tests.remember('g', (public.create_community('Test Gated', 'test-gated', 'gated_community', 'TGA') ->> 'id')::uuid);
  perform tests.login('h_admin');
  perform tests.remember('h', (public.create_community('Test Hostel', 'test-hostel', 'hostel', 'THO') ->> 'id')::uuid);
  perform tests.root();
  perform tests.remember('m:g_admin', (select id from public.memberships where user_id = tests.id('g_admin')));
  perform tests.remember('m:h_admin', (select id from public.memberships where user_id = tests.id('h_admin')));
  -- These two admins are not Safe Desk handlers, so the tests can tell the roles apart.
  update public.memberships set handles_sensitive = false where user_id in (tests.id('g_admin'), tests.id('h_admin'));

  perform tests.place('Cedar', 'g', 'block'); perform tests.place('Aster', 'g', 'block');
  perform tests.place('C402', 'g', 'unit', 'Cedar'); perform tests.place('C403', 'g', 'unit', 'Cedar');
  perform tests.place('A101', 'g', 'unit', 'Aster');
  perform tests.place('Lobby', 'g', 'common_area'); perform tests.place('Gate 1', 'g', 'common_area', null, true);
  perform tests.place('Gate 2', 'g', 'common_area', null, true);
  perform tests.place('North', 'h', 'block'); perform tests.place('N1', 'h', 'unit', 'North');
  perform tests.place('N2', 'h', 'unit', 'North'); perform tests.place('Mess hall', 'h', 'common_area');

  perform tests.member('manager', 'g', 'manager'); perform tests.member('manager2', 'g', 'manager');
  perform tests.member('handler1', 'g', 'committee', handler => true);
  perform tests.member('handler2', 'g', 'committee', handler => true);
  perform tests.member('committee', 'g', 'committee');
  perform tests.member('staff', 'g', 'staff'); perform tests.member('staff2', 'g', 'staff');
  perform tests.member('guard', 'g', 'guard'); perform tests.member('guard2', 'g', 'guard');
  perform tests.member('resident', 'g', 'resident', 'A101', 'owner');
  perform tests.member('neighbour', 'g', 'resident', 'C403', 'tenant');
  perform tests.member('owner', 'g', 'resident', 'C402', 'owner', here => false);
  perform tests.member('tenant', 'g', 'resident', 'C402', 'tenant');
  perform tests.member('warden', 'h', 'manager', handler => true);
  perform tests.member('h_handler', 'h', 'committee', handler => true);
  perform tests.member('h_staff', 'h', 'staff');
  perform tests.member('student', 'h', 'resident', 'N1', 'student');
  perform tests.member('student2', 'h', 'resident', 'N2', 'student');
  insert into public.staff_categories values (tests.id('m:staff'), tests.category('g', 'plumbing'));
end $$;

-- At least one row about community "g" in every table that can hold one. Ends as root.
create function tests.fill() returns void language plpgsql as $$
declare pass jsonb;
begin
  perform tests.login('resident');
  perform tests.report('open', 'g', 'plumbing', 'Lobby');
  perform tests.report('done', 'g', 'cleaning', 'Lobby');
  perform tests.report('secret', 'g', 'conduct', null, 'sensitive', true, array[tests.id('handler2')]);
  perform tests.report('secret_open_to_both', 'g', 'conduct', null, 'sensitive', true);
  perform public.add_comment(tests.id('open'), 'It is getting worse', false);
  perform public.add_comment(tests.id('secret'), 'Please keep this quiet', false);
  perform public.add_attachment(tests.id('open'), 'report', tests.id('g') || '/' || tests.id('open') || '/aaaaaaaaaaaaaaaaaaaa.webp',
    tests.id('g') || '/' || tests.id('open') || '/bbbbbbbbbbbbbbbbbbbb.webp', 'image/webp', 1000, 800, 600);
  perform public.add_attachment(tests.id('secret'), 'report', tests.id('g') || '/' || tests.id('secret') || '/cccccccccccccccccccc.webp',
    tests.id('g') || '/' || tests.id('secret') || '/dddddddddddddddddddd.webp', 'image/webp', 1000, 800, 600);
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (tests.id('resident'), 'https://push.invalid/1', 'k', 'a');
  perform tests.login('neighbour'); perform public.toggle_support(tests.id('open'));
  perform tests.login('manager');
  perform public.assign_issue(tests.id('done'), tests.id('staff'));
  perform public.create_invite(tests.id('g'), p_role => 'resident', p_location => tests.id('C403'), p_residency => 'tenant');
  perform public.post_announcement(tests.id('g'), 'Water off on Sunday', 'From ten to noon.');
  perform tests.login('staff');
  perform public.transition_issue(tests.id('done'), 'in_progress', null);
  perform public.transition_issue(tests.id('done'), 'resolved', 'Swept and mopped');
  perform tests.login('resident');
  perform public.transition_issue(tests.id('done'), 'closed', null);
  perform public.rate_issue(tests.id('done'), 5, 'Quick');
  perform tests.login('handler1');
  perform public.request_disclosure(tests.id('secret_open_to_both'), 'A serious risk to someone''s safety');
  perform tests.login('tenant');
  pass := public.create_guest_pass(tests.id('g'), 'Meena', private.clock() - interval '1 minute', private.clock() + interval '3 hours');
  perform tests.remember('pass', (pass ->> 'id')::uuid);
  perform tests.login('guard');
  perform public.admit_guest(tests.id('pass'), tests.id('Gate 1'));
  perform tests.root();
  perform private.anchor_ledgers();
  insert into public.escalations (issue_id, cycle, level) values (tests.id('open'), 0, 1);
end $$;

commit;

begin;
set local search_path = extensions, public;
select plan(1);
select has_schema('tests', 'the shared helpers are ready');
select * from finish();
rollback;
