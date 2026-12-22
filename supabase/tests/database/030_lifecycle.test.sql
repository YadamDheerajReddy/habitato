-- Document 04, section 9: tests 11, 12, 13 and 15. Test 14 needs two connections: see scripts/db-race.mjs.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world();
select tests.login('resident');
select tests.report('target', 'g', 'plumbing', 'Lobby');

-- The legal moves, written out again here so a mistake in the table cannot hide itself.
create temp table legal (f text, t text, who text);
insert into legal values
  ('submitted', 'acknowledged', 'manager'), ('submitted', 'declined', 'manager'), ('acknowledged', 'declined', 'manager'),
  ('submitted', 'withdrawn', 'reporter'), ('acknowledged', 'withdrawn', 'reporter'),
  ('assigned', 'in_progress', 'assignee'), ('assigned', 'in_progress', 'manager'),
  ('assigned', 'on_hold', 'assignee'), ('assigned', 'on_hold', 'manager'),
  ('in_progress', 'on_hold', 'assignee'), ('in_progress', 'on_hold', 'manager'),
  ('on_hold', 'in_progress', 'assignee'), ('on_hold', 'in_progress', 'manager'),
  ('in_progress', 'resolved', 'assignee'), ('in_progress', 'resolved', 'manager'),
  ('resolved', 'closed', 'reporter'), ('resolved', 'reopened', 'reporter'),
  ('closed', 'reopened', 'reporter'), ('declined', 'reopened', 'reporter'),
  ('reopened', 'in_progress', 'assignee'), ('reopened', 'in_progress', 'manager');
grant select on legal to authenticated;

select tests.root();
create function tests.every_move() returns table (tried integer, wrong text[]) language plpgsql as $$
declare f public.issue_status; t public.issue_status; who text; n integer := 0; bad text[] := '{}'; answer text; expected text; allowed boolean; issue uuid;
begin
  foreach who in array array['reporter', 'assignee', 'manager', 'stranger'] loop
    foreach f in array enum_range(null::public.issue_status) loop
      foreach t in array enum_range(null::public.issue_status) loop
        perform tests.login('resident');
        perform set_config('habitato.clock', (now() + n * interval '1 hour')::text, true);
        issue := case when n % 100 = 0 or issue is null or f = 'declined' then tests.report('target', 'g', 'plumbing', 'Lobby') else issue end;
        perform tests.root();
        update public.issues set status = f, assignee_id = tests.id('staff'),
          merged_into_id = case when f = 'merged' then issue end,
          on_hold_since = case when f = 'on_hold' then private.clock() end,
          resolved_at = private.clock(), closed_at = private.clock() where id = issue;
        perform tests.login(case who when 'reporter' then 'resident' when 'assignee' then 'staff' when 'manager' then 'manager' else 'neighbour' end);
        answer := tests.try(format('select public.transition_issue(%L, %L, ''A reason'')', issue, t));
        allowed := (f::text, t::text, who) in (select l.f, l.t, l.who from legal l);
        n := n + 1;
        expected := case when allowed then 'ok' else 'ILLEGAL_TRANSITION' end;
        if answer <> expected then
          bad := bad || format('%s %s->%s: %s', who, f, t, answer);
        end if;
      end loop;
    end loop;
  end loop;
  perform tests.root();
  return query select n, bad;
end $$;
select tests.root();
create temp table moves as select * from tests.every_move();
select is(tried, 484, '11. tried all 121 pairs as reporter, assignee, manager and stranger') from moves;
select is(wrong, '{}', '11. only the listed moves succeed') from moves;
select set_config('habitato.clock', '', true);

select tests.login('resident');
select tests.report('job', 'g', 'plumbing', 'Lobby');
select tests.login('manager');
select public.assign_issue(tests.id('job'), tests.id('staff'));
select tests.login('staff');
select public.transition_issue(tests.id('job'), 'in_progress', null);
select is(tests.try(format('select public.transition_issue(%L, ''resolved'', %L)', tests.id('job'), note)), 'NOTE_REQUIRED', '12. resolving without a note is refused')
from unnest(array[null, '', '   ']) note;

create temp table before_hold as select sla_started_at, resolve_due_at, now() as t0 from public.issues where id = tests.id('job');
select tests.clock((select t0 + interval '10 minutes' from before_hold));
select public.transition_issue(tests.id('job'), 'on_hold', 'Waiting for a part');
select tests.clock((select t0 + interval '70 minutes' from before_hold));
select public.transition_issue(tests.id('job'), 'in_progress', null);
select is((select i.resolve_due_at - b.resolve_due_at from public.issues i, before_hold b where i.id = tests.id('job')), interval '1 hour', '13. one hour on hold moves the deadline by one hour');
select is((select i.sla_started_at - b.sla_started_at from public.issues i, before_hold b where i.id = tests.id('job')), interval '1 hour', '13. and the start of the clock with it');

select tests.login('resident');
create temp table twice as select public.create_issue(p_community => tests.id('g'), p_title => 'Sent twice by a phone', p_description => '',
  p_category => tests.category('g', 'plumbing'), p_location => tests.id('Lobby'), p_client_id => '11111111-1111-4111-8111-111111111111') ->> 'id' as id from generate_series(1, 2);
select is((select count(distinct id) from twice), 1::bigint, '15. the same client_id twice returns the same issue');
select is((select count(*) from public.issues where title = 'Sent twice by a phone'), 1::bigint, '15. and makes one');
select is((select count(*) from public.issue_events where issue_id = (select id::uuid from twice limit 1)), 1::bigint, '15. with one ledger entry');
select tests.login('neighbour');
select is(tests.try(format('select public.create_issue(p_community => %L, p_title => ''Someone else'', p_description => '''', p_category => %L, p_location => %L, p_client_id => ''11111111-1111-4111-8111-111111111111'')',
  tests.id('g'), tests.category('g', 'plumbing'), tests.id('Lobby'))), 'INVALID_INPUT', '15. another person cannot use it to find the first issue');

-- Rules around the moves.
select tests.login('resident');
select tests.report('appeal', 'g', 'plumbing', 'Lobby', 'community', false, '{}', 'critical');
select is((select priority::text from public.issues where id = tests.id('appeal')), 'high', 'a reporter''s "critical" becomes "high"');
select tests.login('manager');
select public.transition_issue(tests.id('appeal'), 'declined', 'Not ours to fix');
select tests.login('resident');
select public.transition_issue(tests.id('appeal'), 'reopened', 'It is ours');
select tests.root(); update public.issues set status = 'declined' where id = tests.id('appeal'); select tests.login('resident');
select is(tests.try(format('select public.transition_issue(%L, ''reopened'', ''Again'')', tests.id('appeal'))), 'ILLEGAL_TRANSITION', 'a declined issue can be appealed once');
select tests.root(); update public.issues set status = 'closed', closed_at = now() - interval '8 days' where id = tests.id('job'); select tests.login('resident');
select is(tests.try(format('select public.transition_issue(%L, ''reopened'', ''Still leaking'')', tests.id('job'))), 'ILLEGAL_TRANSITION', 'a closed issue cannot be reopened after 7 days');

select tests.report('merge_a', 'g', 'plumbing', 'Lobby'); 
select tests.login('neighbour'); select tests.report('merge_b', 'g', 'plumbing', 'Lobby');
select tests.login('tenant'); select public.toggle_support(tests.id('merge_b'));
select tests.login('staff');
select is(tests.try(format('select public.merge_issue(%L, %L)', tests.id('merge_b'), tests.id('merge_a'))), 'FORBIDDEN', 'staff cannot merge');
select tests.login('manager');
select public.merge_issue(tests.id('merge_b'), tests.id('merge_a'));
select is((select supporter_count from public.issues where id = tests.id('merge_a')), 2, 'merging moves the reporter and supporters across');
select tests.login('resident');
select is(tests.try(format('select public.toggle_support(%L)', tests.id('merge_a'))), 'FORBIDDEN', 'a reporter cannot support their own issue');
select is(tests.try(format('select public.add_comment(%L, ''note'', true)', tests.id('merge_a'))), 'FORBIDDEN', 'a resident cannot write an internal note');
select tests.login('staff');
select public.add_comment(tests.id('merge_a'), 'Needs a new washer', true);
select is((select count(*) from public.comments where is_internal), 1::bigint, 'staff read internal notes');
select tests.login('resident');
select is((select count(*) from public.comments where is_internal), 0::bigint, 'the reporter does not');
select is((select comment_count from public.issues where id = tests.id('merge_a')), 0, 'and the count does not hint at them');
select * from finish();
rollback;
