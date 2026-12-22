-- Document 04, section 9: tests 24, 26, 27, 28 and 29. Test 25 needs two connections: see scripts/db-race.mjs.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world();

-- A pass that could never exist, so the functions are tested and not only the table.
alter table public.guest_passes disable trigger check_guest_pass;
with p as (insert into public.guest_passes (community_id, host_id, location_id, guest_name, valid_from, valid_until)
  values (tests.id('h'), tests.id('student'), tests.id('N1'), 'Nobody', now(), now() + interval '1 hour') returning id)
select tests.remember('h_pass', id) from p;
insert into private.guest_secrets values (tests.id('h_pass'), repeat('a', 64), '123456');
alter table public.guest_passes enable trigger check_guest_pass;
create function tests.guest_answers(who text) returns text[] language plpgsql as $$
begin
  perform tests.login(who);
  return (select array_agg(distinct tests.try('select public.' || call)) from unnest(array[
    format('create_guest_pass(%L, ''Meena'', now(), now() + interval ''1 hour'')', tests.id('h')),
    format('check_guest_pass(%L, ''123456'')', tests.id('h')), format('get_my_pass(%L)', tests.id('h_pass')),
    format('cancel_guest_pass(%L)', tests.id('h_pass')), format('admit_guest(%L, %L)', tests.id('h_pass'), tests.id('Mess hall')),
    format('refuse_guest(%L, %L, ''No'')', tests.id('h_pass'), tests.id('Mess hall'))]) call);
end $$;
select is(tests.guest_answers(who), array['NOT_AVAILABLE'], '24. in a hostel every guest function answers NOT_AVAILABLE to the ' || who)
from unnest(array['h_admin', 'warden', 'h_handler', 'h_staff', 'student']) who;
select tests.logout();
select is(public.guest_pass_view(repeat('a', 64)), null, '24. and a link opens nothing');
select tests.login('h_admin');
select is(tests.try(format('select public.create_invite(%L, p_role => ''guard'')', tests.id('h'))), 'NOT_AVAILABLE', '24. nobody can be invited as a guard');
select is(tests.try(format('select public.update_member(%L, ''{"role": "guard"}'')', tests.id('m:h_staff'))), 'NOT_AVAILABLE', '24. or made one');
select is(tests.try(format('insert into public.locations (community_id, kind, name, is_gate) values (%L, ''common_area'', ''Back gate'', true)', tests.id('h'))), 'NOT_AVAILABLE', '24. and no place can be a gate');

-- 26
create temp table passes (n text primary key, id uuid, code text, token text); grant all on passes to authenticated, anon;
select tests.root();
create function tests.make_pass(n text, who text, starts interval, ends interval, entries integer default 1) returns void language plpgsql as $$
declare p jsonb;
begin
  perform tests.login(who);
  p := public.create_guest_pass(tests.id('g'), 'Guest ' || n, private.clock() + starts, private.clock() + ends, p_max_entries => entries);
  insert into passes values (n, (p ->> 'id')::uuid, p ->> 'code', p ->> 'token');
end $$;
select tests.login('h_admin');
select tests.root();
create function tests.state(n text) returns text language plpgsql as $$
begin
  perform tests.login('guard');
  return public.check_guest_pass(tests.id('g'), (select code from passes p where p.n = state.n)) ->> 'state';
end $$;
select tests.login('h_admin');
select tests.root();
create function tests.admit(n text) returns text language plpgsql as $$
declare answer jsonb;
begin
  perform tests.login('guard');
  answer := public.admit_guest((select id from passes p where p.n = admit.n), tests.id('Gate 1'));
  return (answer ->> 'admitted') || ' ' || (answer ->> 'state');
end $$;
select tests.login('h_admin');
select tests.make_pass('live', 'tenant', '20 minutes', '3 hours');
select tests.make_pass('early', 'tenant', '2 hours', '3 hours');
select tests.make_pass('cancelled', 'tenant', '0 minutes', '3 hours');
select tests.make_pass('short', 'tenant', '0 minutes', '1 hour');
select tests.make_pass('moved', 'neighbour', '0 minutes', '3 hours');
select tests.make_pass('many', 'tenant', '0 minutes', '2 days', 2);
select is(tests.state('live'), 'live', '26. a pass works from 30 minutes before its time');
select is(tests.admit('live'), 'true live', '26. and lets the guest in');
select is(tests.state('live'), 'used', '26. once');
select is(tests.admit('live'), 'false used', '26. a second time is refused');
select is(tests.state('early'), 'early', '26. too early');
select is(tests.admit('early'), 'false early', '26. is refused');
select tests.login('tenant'); select public.cancel_guest_pass((select id from passes where n = 'cancelled'));
select is(tests.admit('cancelled'), 'false cancelled', '26. a cancelled pass is refused');
select is(tests.admit('many'), 'true live', '26. a repeat pass works'); select is(tests.admit('many'), 'true live', '26. again');
select is(tests.admit('many'), 'false used', '26. until its entries run out');
select tests.login('manager'); select public.end_membership(tests.id('m:neighbour'), 'Lease ended');
select is(tests.admit('moved'), 'false cancelled', '26. a pass dies when its host moves out');
select tests.clock(now() + interval '90 minutes');
select is(tests.admit('short'), 'false expired', '26. an expired pass is refused');
select set_config('habitato.clock', '', true);
select tests.root();
select is((select count(*) from public.gate_entries where community_id = tests.id('g') and result = 'admitted'), 3::bigint, '26. only real entries are in the gate log');
select tests.person('g2_admin'); select tests.login('g2_admin');
select tests.remember('g2', (public.create_community('Second Gated', 'second-gated', 'gated_community', 'SGA') ->> 'id')::uuid);
select is(public.check_guest_pass(tests.id('g2'), (select code from passes where n = 'early')) ->> 'state', 'invalid', '26. another community''s code is simply not valid');
select is(public.check_guest_pass(tests.id('g2'), (select token from passes where n = 'early')) ->> 'state', 'invalid', '26. nor is its link');
select is(tests.try(format('select public.admit_guest(%L, %L)', (select id from passes where n = 'early'), tests.id('Gate 1'))), 'NOT_FOUND', '26. nor can they admit it');

select tests.login('guard');
select is((select count(*) from public.guest_passes), 0::bigint, '27. a guard cannot list passes');
select is((select count(*) from public.gate_entries), 3::bigint, '27. but sees the last 24 hours at the gate');
select is(tests.try(format('select public.get_my_pass(%L)', (select id from passes where n = 'early'))), 'NOT_FOUND', '27. a guard cannot fetch a link');
select tests.login('resident');
select is((select count(*) from public.guest_passes), 0::bigint, '27. a resident cannot see another resident''s passes');
select is(tests.try(format('select public.%s', call)), 'FORBIDDEN', '27. or call ' || split_part(call, '(', 1)) from unnest(array[
  format('check_guest_pass(%L, ''123456'')', tests.id('g')),
  format('admit_guest(%L, %L)', (select id from passes where n = 'early'), tests.id('Gate 1')),
  format('refuse_guest(%L, %L, ''No'')', (select id from passes where n = 'early'), tests.id('Gate 1'))]) call;
select tests.login('tenant');
select is(public.get_my_pass((select id from passes where n = 'early')) ->> 'token', (select token from passes where n = 'early'), '27. the host can fetch theirs again');
select tests.logout();
select is(public.guest_pass_view((select token from passes where n = 'early')) ->> 'guest_name', 'Guest early', '27. the guest''s page needs no sign-in');
select ok(public.guest_pass_view((select token from passes where n = 'early'))::text !~* 'C402|tenant', '27. and never shows the flat or the host');
select is(public.guest_pass_view((select token from passes where n = 'cancelled')) ->> 'code', null, '27. a cancelled pass hides its code');

select tests.login('owner');
select is(tests.try(format('select public.create_guest_pass(%L, ''Meena'', now(), now() + interval ''1 hour'')', tests.id('g'))), 'FORBIDDEN', '28. an owner who lives elsewhere cannot invite guests to the flat');
select tests.login('manager');
select is(tests.try(format('select public.create_guest_pass(%L, ''Meena'', now(), now() + interval ''1 hour'')', tests.id('g'))), 'FORBIDDEN', '28. nor can someone with no flat');
select tests.login('tenant');
select is(tests.try(format('select public.create_guest_pass(%L, ''Meena'', now(), now() + interval ''1 hour'')', tests.id('g'))), 'ok', '28. the tenant can');

select tests.login('guard2');
select is((select count(*) from generate_series(1, 10) n where public.check_guest_pass(tests.id('g'), 'wrong' || n) ->> 'state' = 'invalid'), 10::bigint, '29. ten wrong codes are each "not valid"');
select is(public.check_guest_pass(tests.id('g'), (select code from passes where n = 'early')) ->> 'state', 'wait', '29. then even a right one must wait');
select tests.root();
select is((select hits from private.rate_limits where key like 'gate:%' || tests.id('guard2')), 10, '29. and the count was kept');
select tests.clock(now() + interval '6 minutes'); select tests.login('guard2');
select is(public.check_guest_pass(tests.id('g'), (select code from passes where n = 'early')) ->> 'state', 'early', '29. five minutes later it works');
select tests.root(); select tests.clock(now() + interval '29 days'); select private.purge_guests();
select cmp_ok((select count(*) from public.guest_passes where community_id = tests.id('g')), '>', 0::bigint, '29. passes are kept for 30 days');
select tests.clock(now() + interval '34 days'); select private.purge_guests();
select is((select count(*) from public.guest_passes) + (select count(*) from public.gate_entries where community_id = tests.id('g')) + (select count(*) from private.guest_secrets), 0::bigint, '29. and then they, their codes and the log are gone');
select is((select count(*) from public.notifications where title like '%Guest %'), 0::bigint, '29. and so are the names in old notifications');
select * from finish();
rollback;
