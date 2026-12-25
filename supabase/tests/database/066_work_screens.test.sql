-- What the Phase 4 screens need: a change made on an old version is refused, and internal notes leave no trace.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world();
select tests.login('resident');
select tests.report('leak', 'g', 'plumbing', 'Lobby');
select tests.report('quiet', 'g', 'plumbing', 'Lobby', 'private');

create function pg_temp.events(n text) returns bigint language sql as $$ select count(*) from public.issue_events where issue_id = tests.id(n) $$;
create function pg_temp.saw(s text, who text, p text) returns jsonb language sql as $$
  select jsonb_build_object('status', s, 'assignee_id', case when who is not null then tests.id(who) end, 'priority', p) $$;

-- Two managers, one screen each. The second is looking at the version before the first one's change.
select tests.login('manager');
select is(tests.try(format('select public.assign_issue(%L, %L, %L)', tests.id('leak'), tests.id('staff'), pg_temp.saw('submitted', null, 'medium'))), 'ok', 'the first manager assigns it');
select tests.login('g_admin');
create temp table before_it as select pg_temp.events('leak') as n;
select is(tests.try(format('select public.assign_issue(%L, %L, %L)', tests.id('leak'), tests.id('manager'), pg_temp.saw('submitted', null, 'medium'))), 'ILLEGAL_TRANSITION', 'the second, who saw nobody on it, is refused');
select is((select assignee_id from public.issues where id = tests.id('leak')), tests.id('staff'), 'the first choice stands');
select is(tests.try(format('select public.set_priority(%L, ''high'', ''Wet floor'', %L)', tests.id('leak'), pg_temp.saw('submitted', null, 'medium'))), 'ILLEGAL_TRANSITION', 'nor may they change the priority of what they have not seen');
select is(tests.try(format('select public.transition_issue(%L, ''in_progress'', null, %L)', tests.id('leak'), pg_temp.saw('assigned', 'manager', 'medium'))), 'ILLEGAL_TRANSITION', 'or start it for the wrong person');
select is(pg_temp.events('leak'), (select n from before_it), 'a refusal writes no history');
select is(tests.try(format('select public.assign_issue(%L, %L, %L)', tests.id('leak'), tests.id('manager'), pg_temp.saw('assigned', 'staff', 'medium'))), 'ok', 'with the newest version it works');
select is(tests.try(format('select public.set_priority(%L, ''high'', ''Wet floor'', %L)', tests.id('leak'), pg_temp.saw('assigned', 'manager', 'medium'))), 'ok', 'and so does the priority');
select is(tests.try(format('select public.transition_issue(%L, ''in_progress'', null, %L)', tests.id('leak'), pg_temp.saw('assigned', 'manager', 'medium'))), 'ILLEGAL_TRANSITION', 'a priority changed meanwhile counts too');
select is(tests.try(format('select public.transition_issue(%L, ''in_progress'')', tests.id('leak'))), 'ok', 'saying nothing about what was seen still works');
select is(tests.try(format('select public.transition_issue(%L, ''on_hold'', null, %L)', tests.id('leak'), pg_temp.saw('in_progress', 'manager', 'high'))), 'NOTE_REQUIRED', 'seeing the newest version does not excuse a missing reason');
select tests.login('neighbour');
select is(tests.try(format('select public.transition_issue(%L, ''on_hold'', ''x'', %L)', tests.id('quiet'), pg_temp.saw('closed', null, 'low'))), 'NOT_FOUND', 'someone who may not see an issue learns nothing from guessing its state');
select is(tests.try(format('select public.assign_issue(%L, %L, %L)', tests.id('leak'), tests.id('staff'), pg_temp.saw('closed', null, 'low'))), 'FORBIDDEN', 'a resident cannot assign, whatever they saw');
select tests.login('student');
select is(tests.try(format('select public.set_priority(%L, ''low'', ''x'', ''{}'')', tests.id('leak'))), 'NOT_FOUND', 'another community cannot reach it');

-- Internal notes.
select tests.login('staff');
create temp table quietly as select comment_count, updated_at, pg_temp.events('leak') as events from public.issues where id = tests.id('leak');
select is(tests.try(format('select public.add_comment(%L, ''Key is with the guard'', true)', tests.id('leak'))), 'ok', 'staff write an internal note');
select is((select count(*) from public.comments where issue_id = tests.id('leak')), 1::bigint, 'and read it');
select tests.login('resident');
select is((select count(*) from public.comments where issue_id = tests.id('leak')), 0::bigint, 'the reporter reads nothing');
select is((select (comment_count, updated_at, pg_temp.events('leak'))::text from public.issues where id = tests.id('leak')), (select (comment_count, updated_at, events)::text from quietly), 'and no count, time or history gives it away');
select is(tests.try(format('select public.add_comment(%L, ''Let me in'', true)', tests.id('leak'))), 'FORBIDDEN', 'a resident cannot write one');
select tests.login('neighbour');
select is((select count(*) from public.comments where issue_id = tests.id('leak')), 0::bigint, 'nor can a neighbour read it');

-- An office member's own report: they are the reporter here, so the notes about it are hidden from them.
select tests.login('manager');
select tests.report('mine', 'g', 'plumbing', 'Lobby');
select tests.login('staff');
select public.add_comment(tests.id('mine'), 'The manager wrote this one', true);
select tests.login('manager');
select is((select count(*) from public.comments where issue_id = tests.id('mine')), 0::bigint, 'notes about your own report are hidden, even from a manager');
select * from finish();
rollback;
