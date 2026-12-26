-- Phase 6: what the windows show, Transparency by hand, every sample history, and the public fingerprints.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world();
alter default privileges grant execute on functions to public;
create function pg_temp.at(place text) returns jsonb language sql as $$
  select coalesce((select p - 'name' - 'block_id' from jsonb_array_elements(public.community_pulse(tests.id('g'))) p
    where p ->> 'name' is not distinct from place), '{}') $$;
create function pg_temp.lit(block uuid) returns text[] language sql as $$
  select coalesce(array_agg(title order by title), '{}') from public.list_issues(p_community => tests.id('g'), p_state => 'lit', p_block => block) $$;

-- Windows ------------------------------------------------------------------------------
select tests.login('resident');
select tests.report('pipe', 'g', 'plumbing', 'Cedar');
select tests.report('home', 'g', 'plumbing', 'A101', 'private');
select tests.report('gate', 'g', 'plumbing', 'Gate 1');
select tests.report('hidden', 'g', 'conduct', null, 'sensitive');
select tests.login('neighbour');
select is(pg_temp.at('Cedar'), '{"open": 1, "overdue": 0, "critical": 0, "waiting": 0, "fixed": 0, "health": 96}', 'a new issue lights one window in its block');
select is(pg_temp.at('Aster') ->> 'open', '1', 'a private one is counted, though a neighbour cannot open it');
select is(pg_temp.lit(tests.id('Aster')), '{}', 'and it is not in their list');
select is(pg_temp.at(null) ->> 'open', '1', 'the gate is outside every block, and a sensitive report is counted nowhere');
select is(pg_temp.lit(tests.id('g')), array['Problem gate'], 'the community''s own id lists what is outside the blocks');
select is(pg_temp.lit(tests.id('Cedar')), array['Problem pipe'], 'a block lists its own');
select tests.login('manager');
select public.assign_issue(tests.id('pipe'), tests.id('staff'));
select tests.login('staff');
select public.transition_issue(tests.id('pipe'), 'in_progress', null);
select public.transition_issue(tests.id('pipe'), 'resolved', 'Sealed it');
select tests.login('neighbour');
select is(pg_temp.at('Cedar'), '{"open": 0, "overdue": 0, "critical": 0, "waiting": 1, "fixed": 0, "health": 100}', 'marked as fixed: still lit, waiting for the reporter');
select is(pg_temp.lit(tests.id('Cedar')), array['Problem pipe'], 'and still in the list under the windows');
select tests.login('resident');
select public.transition_issue(tests.id('pipe'), 'closed', null);
select tests.login('neighbour');
select is(pg_temp.at('Cedar'), '{"open": 0, "overdue": 0, "critical": 0, "waiting": 0, "fixed": 1, "health": 100}', 'the reporter agrees: the window goes dark and the fix is counted');
select is(pg_temp.lit(tests.id('Cedar')), '{}', 'and the list is empty');
select tests.root();
select tests.clock((select resolve_due_at + interval '1 minute' from public.issues where id = tests.id('gate')));
select tests.login('neighbour');
select is(pg_temp.at(null), '{"open": 1, "overdue": 1, "critical": 0, "waiting": 0, "fixed": 0, "health": 84}', 'past its deadline it turns red');
select tests.root();
select tests.clock(now() + interval '8 days');
select tests.login('neighbour');
select is(pg_temp.at('Cedar') ->> 'fixed', '0', 'a fix from last week is no longer this week''s');

-- Transparency ---------------------------------------------------------------------------
select is(public.community_trends(tests.id('g'), 30) -> 'overdue_total', '2', 'both late issues are counted');
select is(public.community_trends(tests.id('g'), 30) -> 'overdue_private', '1', 'the private one only as a number');
select is(public.community_trends(tests.id('g'), 30) #>> '{overdue,0,title}', 'Problem gate', 'the other by name');
select is(jsonb_array_length(public.community_trends(tests.id('g'), 30) -> 'overdue'), 1, 'and nothing else');
select is(tests.try(format('select public.community_trends(%L, 0)', tests.id('g'))), 'INVALID_INPUT', 'no days is not a period');
select is(tests.try(format('select public.community_trends(%L, 366)', tests.id('g'))), 'INVALID_INPUT', 'nor is more than a year');
select tests.root();
select set_config('habitato.clock', '', true);

-- The sample data, counted one issue at a time in plain steps, the way a person would.
create function pg_temp.by_hand(c uuid, days integer) returns jsonb language plpgsql as $$
declare i record; n_due integer := 0; n_good integer := 0; n_late integer := 0; n_private integer := 0; took numeric[] := '{}'; w jsonb := '{}'; k text;
begin
  for i in select * from public.issues where community_id = c order by number loop
    continue when i.visibility = 'sensitive';
    if i.status in ('submitted', 'acknowledged', 'assigned', 'in_progress', 'reopened') and i.resolve_due_at < now() then
      n_late := n_late + 1;
      if i.visibility = 'private' then n_private := n_private + 1; end if;
    end if;
    continue when i.created_at < now() - days * interval '1 day' or i.status = 'merged' or i.status = 'withdrawn';
    k := (i.created_at at time zone 'Asia/Kolkata')::date - (extract(isodow from i.created_at at time zone 'Asia/Kolkata')::integer - 1);
    if i.resolved_at is not null then
      took := took || (extract(epoch from i.resolved_at) - extract(epoch from i.sla_started_at)) / 60;
      n_due := n_due + 1;
      if i.resolved_at <= i.resolve_due_at then n_good := n_good + 1; w := jsonb_set(w, array[k || ' good'], to_jsonb(coalesce((w ->> (k || ' good'))::integer, 0) + 1)); end if;
      w := jsonb_set(w, array[k], to_jsonb(coalesce((w ->> k)::integer, 0) + 1));
    elsif i.status in ('submitted', 'acknowledged', 'assigned', 'in_progress', 'reopened') and i.resolve_due_at < now() then
      n_due := n_due + 1;
      w := jsonb_set(w, array[k], to_jsonb(coalesce((w ->> k)::integer, 0) + 1));
    end if;
  end loop;
  select array_agg(m order by m) into took from unnest(took) m;
  return jsonb_build_object('on_time', n_good, 'of', n_due, 'late', n_late, 'private', n_private, 'fixed', cardinality(took), 'weeks', w,
    'median', case when cardinality(took) % 2 = 1 then round(took[(cardinality(took) + 1) / 2]) else round((took[cardinality(took) / 2] + took[cardinality(took) / 2 + 1]) / 2) end);
end $$;
create function pg_temp.on_screen(c uuid, days integer, who uuid) returns jsonb language plpgsql as $$
declare m jsonb; t jsonb; w jsonb := '{}'; x jsonb;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', who)::text, true);
  m := public.community_metrics(c, days);
  t := public.community_trends(c, days);
  for x in select * from jsonb_array_elements(t -> 'weeks') loop
    if x -> 'of' <> '0' then w := w || jsonb_build_object(x ->> 'start', x -> 'of'); end if;
    if x -> 'on_time' <> '0' then w := w || jsonb_build_object((x ->> 'start') || ' good', x -> 'on_time'); end if;
  end loop;
  return jsonb_build_object('on_time', m #> '{fixed,on_time}', 'of', m #> '{fixed,of}', 'late', t -> 'overdue_total', 'private', t -> 'overdue_private',
    'fixed', (select sum((k ->> 'of')::integer) from jsonb_array_elements(t -> 'categories') k), 'weeks', w, 'median', m -> 'median_fix_minutes');
end $$;
create temp table sample as select c.id, c.type, (select m.user_id from public.memberships m where m.community_id = c.id and m.role = 'manager' limit 1) as who
  from public.communities c where c.is_demo and c.archived_at is null;
select is(pg_temp.on_screen(id, d, who), pg_temp.by_hand(id, d), format('%s, %s days: the same as counted by hand', type, d))
from sample cross join unnest(array[7, 30, 90]) d;
select cmp_ok((pg_temp.by_hand(id, 90) ->> 'of')::integer, '>', 20, 'with enough issues to mean something') from sample;

-- The Open Ledger --------------------------------------------------------------------------
create function pg_temp.verified() returns jsonb language plpgsql as $$
declare i uuid; r jsonb; good integer := 0; bad integer := 0;
begin
  for i in select s.id from public.issues s join sample on sample.id = s.community_id loop
    perform set_config('request.jwt.claims', jsonb_build_object('sub', private.reporter_of(i))::text, true);
    r := public.verify_issue_ledger(i);
    if (r ->> 'intact')::boolean and not exists (select 1 from public.ledger_payloads(i) p where encode(sha256(convert_to(p.payload, 'UTF8')), 'hex') <> p.hash)
      then good := good + 1; else bad := bad + 1; end if;
  end loop;
  return jsonb_build_object('good', good, 'bad', bad);
end $$;
select is(pg_temp.verified(), '{"good": 100, "bad": 0}', 'every sample issue verifies');

-- Public fingerprints ------------------------------------------------------------------------
select is(has_function_privilege('authenticated', 'public.ledger_roots()', 'execute') or has_function_privilege('anon', 'public.ledger_roots()', 'execute'), false, 'only the server reads the list of fingerprints');
select private.anchor_ledgers();
select is((select count(*) from public.ledger_roots() where as_of = (now() at time zone 'UTC')::date), (select count(*) from public.communities where archived_at is null), 'one for each community today');
select cmp_ok((select min(as_of) from public.ledger_roots()), '>', (now() at time zone 'UTC')::date - 7, 'and only the last week');
select is((select array_agg(k order by k) from jsonb_object_keys((select to_jsonb(r) from public.ledger_roots() r limit 1)) k), array['as_of', 'event_count', 'root_hash'], 'nothing says which community it is');
select * from finish();
rollback;
