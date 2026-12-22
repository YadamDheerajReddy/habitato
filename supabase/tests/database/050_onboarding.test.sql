-- Document 04, section 9: tests 19 to 23.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world();
select tests.person('kiran'), tests.person('newstaff'), tests.person('newtenant'), tests.person('guesser');
create temp table codes (n text, code text); grant all on codes to authenticated;

select tests.login('manager');
select is(tests.try(format('select public.create_invite(%L, p_kind => ''poster'', p_role => ''staff'', p_location => %L)', tests.id('g'), tests.id('Cedar'))), 'FORBIDDEN', '19. a manager''s poster cannot ask for staff');
select tests.login('g_admin');
select is(tests.try(format('select public.create_invite(%L, p_kind => ''poster'', p_role => ''staff'')', tests.id('g'))), 'INVALID_INPUT', '19. nor can an admin''s');
insert into codes select 'poster', public.create_invite(tests.id('g'), p_kind => 'poster', p_location => tests.id('Cedar'), p_auto_approve => true) ->> 'code';
select tests.login('kiran');
select is(public.redeem_invite((select code from codes where n = 'poster'), tests.id('A101'), 'tenant') ->> 'code', 'INVALID_INPUT', '19. a poster for Cedar does not open Aster');
select is(public.redeem_invite((select code from codes where n = 'poster'), tests.id('C402'), 'tenant') ->> 'status', 'pending', '19. a poster always makes a pending member, even when asked to approve automatically');
select is((select role::text from public.memberships where user_id = tests.id('kiran')), 'resident', '19. who is a resident');
select is((select count(*) from public.issues), 0::bigint, '19. and sees nothing yet');
select is((select count(*) from public.communities), 0::bigint, '19. at all');
select tests.login('manager');
select is((select count(*) from public.notifications where url like '%people%'), 1::bigint, '19. the manager is told someone is waiting');
select tests.root(); select tests.remember('m:kiran', (select id from public.memberships where user_id = tests.id('kiran'))); select tests.login('manager');
select is(tests.try(format('select public.decide_request(%L, false, null)', tests.id('m:kiran'))), 'NOTE_REQUIRED', '19. refusing needs a reason');
select public.decide_request(tests.id('m:kiran'), true, null);
select tests.login('kiran');
select is((select count(*) from public.communities), 1::bigint, '19. approval opens the door');

select tests.login('manager');
select is(tests.try(q), 'FORBIDDEN', '20. a manager cannot ' || what) from (values
  ('invite staff', format('select public.create_invite(%L, p_role => ''staff'')', tests.id('g'))),
  ('invite a manager', format('select public.create_invite(%L, p_role => ''manager'')', tests.id('g'))),
  ('invite an admin', format('select public.create_invite(%L, p_role => ''admin'')', tests.id('g'))),
  ('promote a resident', format('select public.update_member(%L, ''{"role": "staff"}'')', tests.id('m:resident'))),
  ('promote themself', format('select public.update_member(%L, ''{"role": "admin"}'')', tests.id('m:manager'))),
  ('make a handler', format('select public.update_member(%L, ''{"handles_sensitive": true}'')', tests.id('m:manager'))),
  ('change staff', format('select public.update_member(%L, ''{"status": "suspended"}'')', tests.id('m:staff'))),
  ('remove staff', format('select public.end_membership(%L, ''Bye'')', tests.id('m:staff'))),
  ('remove an admin', format('select public.end_membership(%L, ''Bye'')', tests.id('m:g_admin')))) as v (what, q);
select tests.login('g_admin');
insert into codes select 'staff', public.create_invite(tests.id('g'), p_role => 'staff', p_auto_approve => false, p_category_ids => array[tests.category('g', 'electrical')]) ->> 'code';
select tests.login('newstaff');
select is(public.redeem_invite((select code from codes where n = 'staff')) ->> 'status', 'pending', '20. a staff invite may wait for approval');
select tests.root(); select tests.remember('m:newstaff', (select id from public.memberships where user_id = tests.id('newstaff'))); select tests.login('manager');
select is(tests.try(format('select public.decide_request(%L, true, null)', tests.id('m:newstaff'))), 'FORBIDDEN', '20. a manager cannot approve staff');
select tests.login('committee');
select is(tests.try(format('select public.create_invite(%L, p_location => %L, p_residency => ''tenant'')', tests.id('g'), tests.id('C402'))), 'FORBIDDEN', '20. the committee cannot invite anyone');
select tests.login('g_admin');
select public.decide_request(tests.id('m:newstaff'), true, null);
select is((select count(*) from public.staff_categories where membership_id = tests.id('m:newstaff')), 1::bigint, '20. the admin can, and the work they handle is copied');
select is(tests.try(format('select public.end_membership(%L, ''Bye'')', tests.id('m:g_admin'))), 'LAST_ADMIN', '20. the last admin cannot leave');
select is(tests.try(format('select public.update_member(%L, ''{"role": "committee"}'')', tests.id('m:g_admin'))), 'LAST_ADMIN', '20. or step down');

-- 21. One flat, three people, three separate lives.
select tests.login('owner'); select tests.report('by_owner', 'g', 'plumbing', 'C402', 'private');
select tests.login('tenant'); select tests.report('by_tenant', 'g', 'plumbing', 'C402', 'private');
select tests.login('manager'); select public.end_membership(tests.id('m:tenant'), 'Lease ended');
insert into codes select 'tenant', public.create_invite(tests.id('g'), p_location => tests.id('C402'), p_residency => 'tenant', p_invitee_name => 'New tenant') ->> 'code';
select tests.login('newtenant');
select is(public.redeem_invite((select code from codes where n = 'tenant'), tests.id('A101'), 'owner') ->> 'status', 'active', '21. a personal invite lets the person straight in');
select results_eq('select location_id, residency from public.memberships where user_id = auth.uid()', format('values (%L::uuid, ''tenant''::public.residency_type)', tests.id('C402')), '21. to the flat on the invite, whatever the browser sent');
select is(public.redeem_invite((select code from codes where n = 'tenant')) ->> 'code', 'INVALID_CODE', '21. and works once');
select tests.report('by_newtenant', 'g', 'plumbing', 'C402', 'private');
select is((select array_agg(title) from public.issues), array['Problem by_newtenant'], '21. the new tenant sees only their own');
select tests.login('owner');
select is((select array_agg(title) from public.issues), array['Problem by_owner'], '21. so does the owner');

select tests.login('tenant');
select is((select count(*) from public.issues), 0::bigint, '22. someone who left sees no issues');
select is((select count(*) from public.communities) + (select count(*) from public.locations) + (select count(*) from public.categories) + (select count(*) from public.issue_events), 0::bigint, '22. or anything else');
select tests.login('manager');
select is(public.verify_issue_ledger(tests.id('by_tenant')) ->> 'intact', 'true', '22. their old issue still verifies');
select is((select status::text from public.issues where id = tests.id('by_tenant')), 'submitted', '22. and stays open');

select tests.login('resident');
select tests.report('job' || n, 'g', 'plumbing', 'Lobby') from generate_series(1, 3) n;
select tests.login('manager');
select public.assign_issue(tests.id('job' || n), tests.id('staff')) from generate_series(1, 3) n;
select tests.login('staff'); select public.transition_issue(tests.id('job2'), 'in_progress', null);
select tests.login('g_admin');
update public.categories set default_assignee_id = tests.id('staff') where id = tests.category('g', 'plumbing');
select is(tests.try(format('select public.end_membership(%L, ''Moving away'')', tests.id('m:staff'))), 'HAS_OPEN_JOBS', '23. staff with open jobs cannot leave without a handover');
select is(tests.try(format('select public.end_membership(%L, ''Moving away'', %L)', tests.id('m:staff'), tests.id('m:resident'))), 'INVALID_INPUT', '23. or hand them to a resident');
select public.end_membership(tests.id('m:staff'), 'Moving away', tests.id('m:staff2'));
select is((select count(*) from public.issues where assignee_id = tests.id('staff2') and private.is_open(status)), 3::bigint, '23. with one, every job moves');
select is((select count(*) from public.issue_events where type = 'assigned' and data ->> 'assignee' = tests.id('staff2')::text), 3::bigint, '23. and each history shows it');
select is((select status::text from public.issues where id = tests.id('job2')), 'in_progress', '23. work under way stays under way');
select is((select default_assignee_id from public.categories where id = tests.category('g', 'plumbing')), null, '23. new issues no longer go to them');

select tests.login('guesser');
select is((select array_agg(distinct public.redeem_invite('WRONGCODE' || n) ->> 'code') from generate_series(1, 10) n), array['INVALID_CODE'], 'a wrong invite code gets one plain answer');
select is(public.redeem_invite('WRONGCODE11') ->> 'code', 'RATE_LIMITED', 'and ten of them in an hour is enough');

select tests.login('manager');
select is(jsonb_array_length(public.import_invites(tests.id('g'), jsonb_build_array(
  jsonb_build_object('name', 'One', 'location_id', tests.id('C402'), 'residency', 'tenant'),
  jsonb_build_object('name', 'Two', 'location_id', tests.id('C403'), 'residency', 'owner')))), 2, 'a list makes one code per row');
select is(tests.try(format('select public.import_invites(%L, %L)', tests.id('g'), jsonb_build_array(
  jsonb_build_object('name', 'Three', 'location_id', tests.id('C402'), 'residency', 'tenant'),
  jsonb_build_object('name', 'Four', 'location_id', tests.id('N1'), 'residency', 'tenant')))), 'INVALID_INPUT', 'one bad row refuses the list');
select is((select count(*) from public.invites where kind = 'import'), 2::bigint, 'and saves none of it');
select throws_ok('select code_hash from public.invites', '42501', null, 'nobody can read an invite''s fingerprint');

-- Handing over a sensitive issue must not reveal it.
select tests.login('student'); select tests.report('h_secret', 'h', 'conduct', null, 'sensitive', false, array[tests.id('h_handler')]);
select tests.login('warden'); select public.assign_issue(tests.id('h_secret'), tests.id('warden'));
select tests.login('h_admin');
select is(tests.try(format('select public.end_membership(%L, ''Retiring'', %L)', tests.id('m:warden'), tests.id('m:h_handler'))), 'HANDOVER_REFUSED', 'a handover to someone excluded is refused, without saying why');
select * from finish();
rollback;
