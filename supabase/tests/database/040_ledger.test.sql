-- Document 04, section 9: tests 16 to 18, and the notes that are likeliest to break the ledger.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world();
select tests.login('resident');
select tests.report('late', 'g', 'plumbing', 'Lobby');
select tests.report('held', 'g', 'plumbing', 'Lobby');
select tests.login('manager');
select public.assign_issue(tests.id('held'), tests.id('staff'));
select public.transition_issue(tests.id('held'), 'on_hold', 'Waiting for a part');
select tests.root();
select tests.clock((select sla_started_at + 1.6 * (resolve_due_at - sla_started_at) from public.issues where id = tests.id('late')));
select private.run_sla_sweep();
select is((select array_agg(level order by level) from public.escalations where issue_id = tests.id('late')), array[1, 2, 3]::smallint[], '16. at 160% of its time an issue gets levels 1, 2 and 3 in one sweep');
select is((select array_agg(data ->> 'level' order by seq) from public.issue_events where issue_id = tests.id('late') and type = 'escalated'), array['1', '2', '3'], '16. each written in its history');
select private.run_sla_sweep();
select is((select count(*) from public.escalations where issue_id = tests.id('late')), 3::bigint, '16. and none in the next sweep');
select is((select count(*) from public.escalations where issue_id = tests.id('held')), 0::bigint, '16. an issue on hold does not escalate');
select is((select array_agg(distinct p.full_name order by p.full_name) from public.notifications n join public.profiles p on p.id = n.user_id where n.issue_id = tests.id('late') and n.title like '%deadline%'),
  array['Test committee', 'Test g_admin', 'Test handler1', 'Test handler2', 'Test manager', 'Test manager2'], '16. managers, then the committee, then admins are told');

select throws_ok('update public.issue_events set note = ''x''', 'P0001', 'LEDGER_IS_PERMANENT', '17. an update is refused, even for the owner');
select throws_ok('delete from public.issue_events', 'P0001', 'LEDGER_IS_PERMANENT', '17. and a delete');
select throws_ok('truncate public.issue_events cascade', 'P0001', 'LEDGER_IS_PERMANENT', '17. and a truncate');

select set_config('habitato.clock', '', true);
select tests.login('resident');
select tests.report('told', 'g', 'plumbing', 'Lobby');
select tests.login('manager');
select public.assign_issue(tests.id('told'), tests.id('staff'));
select public.transition_issue(tests.id('told'), 'on_hold', E'a|b\\|c \\ 🔧 लिफ्ट बंद है లిఫ్ట్ పని చేయడం లేదు\nline two');
select public.transition_issue(tests.id('told'), 'in_progress', null);
select public.set_priority(tests.id('told'), 'high', 'Water near the wiring');
select is(public.verify_issue_ledger(tests.id('told')), '{"intact": true, "entries": 5, "first_broken": null}'::jsonb, '18. an honest ledger verifies, with awkward notes in it');
select is((select count(*) from public.ledger_payloads(tests.id('told')) p where encode(sha256(convert_to(p.payload, 'UTF8')), 'hex') = p.hash), 5::bigint, '18. the text given to the browser produces the same fingerprints');
select is((select array_agg(seq order by seq) from public.ledger_payloads(tests.id('told'))), array[1, 2, 3, 4, 5], '18. in order, with no gaps');
select tests.root();
alter table public.issue_events disable trigger keep_ledger;
update public.issue_events set note = 'Something kinder' where issue_id = tests.id('told') and seq = 3;
select tests.login('manager');
select is(public.verify_issue_ledger(tests.id('told')), '{"intact": false, "entries": 5, "first_broken": 3}'::jsonb, '18. changing one note names that entry');
select tests.root();
update public.issue_events e set hash = encode(sha256(convert_to(p.payload, 'UTF8')), 'hex') from public.ledger_payloads(tests.id('told')) p where false;
delete from public.issue_events where issue_id = tests.id('told') and seq = 2;
select tests.login('manager');
select is(public.verify_issue_ledger(tests.id('told')) ->> 'first_broken', '3', '18. removing an entry is noticed too');

select tests.login('resident');
select tests.report('silent', 'g', 'plumbing', 'Lobby');
select tests.root();
update public.issues set status = 'resolved', assignee_id = tests.id('staff'), resolved_at = now() - interval '73 hours' where id = tests.id('silent');
select private.auto_close();
select is((select status::text from public.issues where id = tests.id('silent')), 'closed', 'an unanswered fix closes after 72 hours');
select is((select actor_label from public.issue_events where issue_id = tests.id('silent') order by seq desc limit 1), 'system', 'and the history says the system did it');
select * from finish();
rollback;
