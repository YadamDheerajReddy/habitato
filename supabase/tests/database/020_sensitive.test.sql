-- Document 04, section 9: tests 5 to 10.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world();

-- What an admin who is not a handler can learn, before any sensitive report exists.
select tests.login('neighbour');
select tests.report('ordinary', 'g', 'plumbing', 'Lobby');
select tests.root();
create function tests.outlook() returns text language plpgsql as $$
begin
  perform tests.login('g_admin');
  return concat_ws(E'\n', public.community_pulse(tests.id('g')), public.community_metrics(tests.id('g'), 30), public.community_trends(tests.id('g'), 30),
    public.find_similar(tests.id('g'), 'Problem secret'), (select count(*) from public.issues), (select count(*) from public.issue_events),
    (select issue_seq from public.communities where id = tests.id('g')), (select count(*) from public.notifications));
end $$;
select tests.login('neighbour');
create temp table seen (moment text, outlook text);
select tests.root(); insert into seen values ('before', tests.outlook()); select tests.root();

select tests.login('resident');
select tests.report('secret', 'g', 'conduct', null, 'sensitive', true, array[tests.id('handler2')]);
select public.add_comment(tests.id('secret'), 'More about it', false);
select public.add_attachment(tests.id('secret'), 'report', tests.id('g') || '/' || tests.id('secret') || '/cccccccccccccccccccc.webp',
  tests.id('g') || '/' || tests.id('secret') || '/dddddddddddddddddddd.webp', 'image/webp', 1000, 800, 600);
select tests.root();
insert into storage.objects (bucket_id, name) values ('issue-photos', tests.id('g') || '/' || tests.id('secret') || '/cccccccccccccccccccc.webp');

create function tests.traces() returns text language sql as $$
  select concat_ws(',', (select count(*) from public.issues where id = tests.id('secret')),
    (select count(*) from public.issue_events where issue_id = tests.id('secret')),
    (select count(*) from public.comments where issue_id = tests.id('secret')),
    (select count(*) from public.attachments where issue_id = tests.id('secret')),
    (select count(*) from storage.objects where name like '%' || tests.id('secret') || '%')) $$;
select tests.login('handler1');
select is(tests.traces(), '1,3,1,1,1', '5. a permitted handler reads the issue, its history, comment, photo and file');
select tests.login('handler2');
select is(tests.traces(), '0,0,0,0,0', '5. an excluded handler reads none of them');
select is(tests.try(format('select public.%s(%L)', f, tests.id('secret'))), tests.try(format('select public.%s(%L)', f, gen_random_uuid())),
  '5. ' || f || ' answers an excluded handler as if the issue did not exist')
from unnest(array['verify_issue_ledger', 'ledger_payloads', 'toggle_support']) f;
select is(tests.try(format('select public.add_comment(%L, ''hi'', false)', tests.id('secret'))), 'NOT_FOUND', '5. and cannot comment');
select is(tests.try(format('select public.request_disclosure(%L, ''Twenty characters or more'')', tests.id('secret'))), 'NOT_FOUND', '5. or ask to unseal');
select is((select count(*) from public.notifications), 0::bigint, '5. and was told nothing');

select tests.login('g_admin');
select is(tests.traces(), '0,0,0,0,0', '6. an admin who is not a handler cannot see it');
select is(tests.try(format('select public.transition_issue(%L, ''acknowledged'', null)', tests.id('secret'))), 'NOT_FOUND', '6. or act on it');
select is(tests.try(format('select public.assign_issue(%L, %L)', tests.id('secret'), tests.id('handler1'))), 'NOT_FOUND', '6. or assign it');

select tests.login('handler1');
select tests.root();
create function tests.mentions(who uuid) returns text[] language plpgsql as $$
declare t text; n bigint; found_in text[] := '{}';
begin
  foreach t in array array['issues', 'issue_reporters', 'issue_events', 'comments', 'notifications', 'attachments', 'issue_ratings',
    'issue_supporters', 'issue_exclusions', 'escalations', 'identity_disclosures'] loop
    execute format('select count(*) from public.%I x where x::text like %L', t, '%' || who || '%') into n;
    if n > 0 then found_in := found_in || t; end if;
  end loop;
  if exists (select 1 from public.ledger_payloads(tests.id('secret')) p where p::text like '%' || who || '%') then
    found_in := found_in || 'ledger_payloads'::text; end if;
  return found_in;
end $$;
select tests.login('handler1');
select is(tests.mentions(tests.id('resident')), '{}', '7. nothing a handler can read contains the anonymous reporter''s id');
select is((select string_agg(distinct actor_label, ',') from public.issue_events where issue_id = tests.id('secret')), 'reporter', '7. the history says only "reporter"');
select is((select title from public.notifications limit 1), 'You have an update', '7. and the notification says nothing');
select tests.root();
select is((select count(distinct user_id) from private.event_actors a join public.issue_events e on e.id = a.event_id where e.issue_id = tests.id('secret')), 1::bigint, '7. the real author is sealed in private');

select tests.login('tenant');
create temp table counts as select 0::bigint as n; select tests.root(); update counts set n = (select count(*) from public.issues);
select tests.login('tenant');
select is(tests.try(format('select tests.report(''nobody'', ''g'', ''conduct'', null, ''sensitive'', false, array[%L, %L]::uuid[])', tests.id('handler1'), tests.id('handler2'))),
  'NO_HANDLER_LEFT', '8. a report that excludes every handler is refused');
select tests.root();
select is((select count(*) from public.issues), (select n from counts), '8. and leaves no row behind');
select tests.login('handler1');
select is(tests.try(format('select tests.report(''nobody'', ''g'', ''conduct'', null, ''sensitive'', false, array[%L]::uuid[])', tests.id('handler2'))),
  'NO_HANDLER_LEFT', '8. the reporter does not count as someone who will read it');

select tests.root(); insert into seen values ('after', tests.outlook()); select tests.root();
select is((select outlook from seen where moment = 'after'), (select outlook from seen where moment = 'before'), '9. pulse, metrics, search and counts do not change');
select tests.login('neighbour');
select tests.report('next', 'g', 'plumbing', 'Lobby');
select is((select number from public.issues where id = tests.id('next')) - (select number from public.issues where id = tests.id('ordinary')), 1, '9. no gap in the issue numbers gives it away');
select tests.root();
select private.anchor_ledgers();
select is((select event_count from public.ledger_anchors where community_id = tests.id('g')), 2, '9. and the public daily count leaves it out');

-- 10. Two people, or nobody.
select tests.login('resident');
select tests.report('sealed', 'g', 'conduct', null, 'sensitive', true);
select tests.login('handler1');
select is(tests.try(format('select public.request_disclosure(%L, ''too short'')', tests.id('sealed'))), 'NOTE_REQUIRED', '10. unsealing needs a real reason');
select tests.remember('ask', (public.request_disclosure(tests.id('sealed'), 'Someone may be in danger tonight') ->> 'id')::uuid);
select is(tests.try(format('select public.decide_disclosure(%L, true)', tests.id('ask'))), 'FORBIDDEN', '10. the person who asked cannot approve');
select is(tests.try(format('select public.disclosed_name(%L)', tests.id('ask'))), 'NOT_FOUND', '10. and learns nothing yet');
select tests.login('g_admin');
select is(tests.try(format('select public.decide_disclosure(%L, true)', tests.id('ask'))), 'NOT_FOUND', '10. an admin who is not a handler cannot approve');
select tests.login('handler2');
select is(public.decide_disclosure(tests.id('ask'), true) ->> 'name', 'Test resident', '10. a second handler can, and sees the name');
select is(tests.try(format('select public.decide_disclosure(%L, false)', tests.id('ask'))), 'ILLEGAL_TRANSITION', '10. a decision is made once');
select tests.login('handler1');
select is(public.disclosed_name(tests.id('ask')), 'Test resident', '10. now the first handler sees it too');
select is((select count(*) from public.issue_events where issue_id = tests.id('sealed') and type = 'identity_disclosed' and data ->> 'approved' = 'true'), 1::bigint, '10. the ledger shows it');
select tests.login('resident');
select is((select count(*) from public.notifications where issue_id = tests.id('sealed') and title = 'You have an update'), 1::bigint, '10. and the reporter is told');
select tests.report('sealed2', 'g', 'conduct', null, 'sensitive', true);
select tests.login('handler2');
select tests.remember('ask2', (public.request_disclosure(tests.id('sealed2'), 'Checking whether this is needed') ->> 'id')::uuid);
select tests.login('handler1');
select is(public.decide_disclosure(tests.id('ask2'), false) ->> 'name', null, '10. a refusal returns no name');
select is(tests.try(format('select public.disclosed_name(%L)', tests.id('ask2'))), 'NOT_FOUND', '10. to anyone');
select tests.login('resident');
select is((select count(*) from public.notifications where issue_id = tests.id('sealed2')), 1::bigint, '10. and the reporter is told of a refusal too');
select * from finish();
rollback;
