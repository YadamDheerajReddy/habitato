-- Phase 5: who is told and when, reading the inbox, phones that receive pushes, and waking the worker.
begin;
set local search_path = extensions, public;
select no_plan();
alter default privileges grant execute on functions to public;
select tests.world();
create function pg_temp.told(n text, what text) returns text[] language sql as $$
  select coalesce(array_agg(replace(p.full_name, 'Test ', '') order by p.full_name), '{}') from public.notifications x
  join public.profiles p on p.id = x.user_id where x.issue_id = tests.id(n) and x.title like '%: ' || what $$;
create function pg_temp.at(n text, share numeric) returns void language sql as $$
  select tests.clock((select sla_started_at + share::float8 * (resolve_due_at - sla_started_at) from public.issues where id = tests.id(n))) $$;
create function pg_temp.levels(n text) returns text language sql as $$
  select coalesce(string_agg(data ->> 'level', ',' order by seq), '') from public.issue_events where issue_id = tests.id(n) and type = 'escalated' $$;

-- The clock moves forward and nobody touches the issue.
select tests.login('resident');
select tests.report('late', 'g', 'plumbing', 'Lobby');
select tests.login('manager');
select public.assign_issue(tests.id('late'), tests.id('staff'));
select tests.root();
select pg_temp.at('late', 0.7); select private.run_sla_sweep();
select is(pg_temp.levels('late'), '', 'at 70% of the time nothing happens');
select pg_temp.at('late', 0.76); select private.run_sla_sweep(); select private.run_sla_sweep();
select is(pg_temp.levels('late'), '1', 'past 75% it reaches level 1, once');
select is(pg_temp.told('late', 'the deadline is close'), array['manager', 'manager2', 'staff'], 'the person on it and the managers are told');
select pg_temp.at('late', 1.01); select private.run_sla_sweep(); select private.run_sla_sweep();
select is(pg_temp.levels('late'), '1,2', 'past the deadline, level 2, once');
select is(pg_temp.told('late', 'the deadline was missed'), array['committee', 'handler1', 'handler2', 'manager', 'manager2', 'staff'], 'the committee is told as well');
select pg_temp.at('late', 1.51); select private.run_sla_sweep(); select private.run_sla_sweep();
select is(pg_temp.levels('late'), '1,2,3', 'past 150%, level 3, once');
select is(pg_temp.told('late', 'far past its deadline'), array['committee', 'g_admin', 'handler1', 'handler2', 'manager', 'manager2', 'staff'], 'and now the admin');
select set_config('habitato.clock', '', true);

-- Nobody answers "is it fixed?".
select tests.login('resident');
select tests.report('fixed', 'g', 'plumbing', 'Lobby');
select tests.login('manager');
select public.assign_issue(tests.id('fixed'), tests.id('staff'));
select tests.login('staff');
select public.transition_issue(tests.id('fixed'), 'in_progress', null);
select public.transition_issue(tests.id('fixed'), 'resolved', 'New washer');
select tests.root();
select tests.clock(now() + interval '71 hours'); select private.auto_close();
select is((select status::text from public.issues where id = tests.id('fixed')), 'resolved', 'after 71 hours it still waits for an answer');
select tests.clock(now() + interval '73 hours'); select private.auto_close();
select is((select status::text from public.issues where id = tests.id('fixed')), 'closed', 'after 72 it closes itself');
select is((select jsonb_build_object('who', actor_label, 'why', data) from public.issue_events where issue_id = tests.id('fixed') order by seq desc limit 1),
  '{"who": "system", "why": {"after_hours": 72}}', 'and the history says who and why');
select is(pg_temp.told('fixed', 'closed after 72 hours'), array['resident', 'staff'], 'the reporter and the person who fixed it are told');
select set_config('habitato.clock', '', true);

-- A stay that ends in a week.
select tests.root();
update public.memberships set stay_ends_on = (now() at time zone 'Asia/Kolkata')::date + 7 where id = tests.id('m:tenant');
select private.remind_stays();
select is((select array_agg(distinct url) from public.notifications where title like '%ends in 7 days'), array['/c/test-gated/settings/people?member=' || tests.id('m:tenant')], 'the reminder opens the person, where Extend and Move out are');
select is((select status::text from public.memberships where id = tests.id('m:tenant')), 'active', 'and nobody is moved out');

-- Reading the inbox.
create function pg_temp.unread() returns bigint language sql as $$ select count(*) from public.notifications where read_at is null $$;
select tests.login('manager');
create temp table mine as select pg_temp.unread() as n, (select id from public.notifications order by id limit 1) as one, (select id from public.notifications order by id desc limit 1) as unread;
grant select on mine to authenticated;
select is(public.mark_read(p_ids => array[(select one from mine)]), 1, 'one is marked as read');
select is(public.mark_read(p_ids => array[(select one from mine)]), 0, 'and only once');
select is(pg_temp.unread(), (select n - 1 from mine), 'the count goes down by one');
select tests.login('manager2');
select is(public.mark_read(p_ids => array[(select unread from mine)]), 0, 'nobody can mark another person''s');
select ok(public.mark_read(p_issue => tests.id('late')) >= 3, 'opening an issue reads everything about it');
select is((select count(*) from public.notifications where issue_id = tests.id('late') and read_at is null), 0::bigint, 'and leaves nothing unread there');
select is(public.mark_read(p_until => now() - interval '1 day'), 0, 'what arrived after the list was drawn stays unread');
select ok(public.mark_read(p_until => now() + interval '10 days') > 0, 'marking the whole list works');
select is(pg_temp.unread(), 0::bigint, 'and empties the count');
select tests.login('manager');
select is(pg_temp.unread(), (select n - 1 from mine), 'while the other manager''s stay as they were');
select tests.login('manager2');
select is(tests.try('select public.mark_read()'), 'INVALID_INPUT', 'saying nothing marks nothing');
select is(tests.try('update public.notifications set title = ''x''') like 'permission denied%', true, 'and nobody edits a notification');

-- Phones. The worker calls these addresses, so only real push services are accepted.
create function pg_temp.push(address text) returns text language sql as $$
  select tests.try(format('select public.save_push(%L, %L, %L)', address, repeat('A', 87), repeat('B', 22))) $$;
select tests.login('resident');
select is(array_agg(distinct pg_temp.push(address)), array['INVALID_INPUT'], 'addresses that are not a push service are refused')
from unnest(array['http://fcm.googleapis.com/fcm/send/x', 'https://127.0.0.1/x', 'https://evil.example/fcm.googleapis.com/', 'https://fcm.googleapis.com.evil.example/x',
  'https://fcm.googleapis.com@evil.example/x', 'https://fcm.googleapis.com:22/x', 'https://evilpush.apple.com/x', null]) address;
select is(array_agg(distinct pg_temp.push(address)), array['ok'], 'the real ones are kept')
from unnest(array['https://fcm.googleapis.com/fcm/send/abc:123', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://web.push.apple.com/abc', 'https://wns2-pn1p.notify.windows.com/w/?token=abc']) address;
select is((select count(*) from public.push_subscriptions), 4::bigint, 'four phones');
select is(pg_temp.push('https://web.push.apple.com/abc'), 'ok', 'the same phone again is fine');
select is((select count(*) from public.push_subscriptions), 4::bigint, 'and is still one phone');
select is(max(pg_temp.push('https://web.push.apple.com/many' || n)), 'ok', 'many more phones') from generate_series(1, 12) n;
select is((select count(*) from public.push_subscriptions), 10::bigint, 'only the newest ten are kept');
select is(tests.try('insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) select user_id, ''https://evil.example'', p256dh, auth from public.push_subscriptions limit 1') like 'permission denied%', true, 'the table cannot be written around the check');
select tests.login('neighbour');
select is(pg_temp.push('https://web.push.apple.com/many12'), 'ok', 'a neighbour signs in on a shared phone');
select tests.root();
select is((select array_agg(user_id) from public.push_subscriptions where endpoint = 'https://web.push.apple.com/many12'), array[tests.id('neighbour')], 'which now belongs to the neighbour alone');
select tests.logout();
select is(tests.try('select public.save_push(''https://web.push.apple.com/abc'', repeat(''A'', 87), repeat(''B'', 22))') like 'permission denied%', true, 'signed out, no phone can be added');

-- What the worker is given.
select tests.root();
delete from private.jobs;
delete from public.push_subscriptions;
delete from public.notifications;
select tests.login('neighbour'); select pg_temp.push('https://web.push.apple.com/n1') = 'ok' and pg_temp.push('https://web.push.apple.com/n2') = 'ok' as saved;
select tests.login('neighbour'); select tests.report('drip', 'g', 'plumbing', 'C403', 'private');
select tests.login('manager'); select public.assign_issue(tests.id('drip'), tests.id('staff'));
select tests.root();
create temp table note as select id from public.notifications where user_id = tests.id('neighbour');
create function pg_temp.targets() returns bigint language sql as $$ select count(*) from public.worker_push_targets(array(select id from note)) $$;
select is(pg_temp.targets(), 2::bigint, 'a push goes to every phone of the person');
update public.memberships set status = 'suspended' where id = tests.id('m:neighbour');
select is(pg_temp.targets(), 0::bigint, 'and to none once they lose access');
update public.memberships set status = 'active' where id = tests.id('m:neighbour');
update public.notifications set read_at = now(); 
select is(pg_temp.targets(), 0::bigint, 'nor when it was already read');
update public.notifications set read_at = null, created_at = now() - interval '25 hours';
select is(pg_temp.targets(), 0::bigint, 'nor when it is a day old');
update public.notifications set created_at = now();
select public.worker_drop_push((select id from public.push_subscriptions where endpoint like '%n1'));
select is(pg_temp.targets(), 1::bigint, 'a phone that is gone is forgotten');

-- Growing waits, then giving up. Work for later phases is left alone.
delete from private.jobs;
insert into private.jobs (kind, payload) values ('embed', '{}'), ('push', '{"n": 1}');
create temp table waits (try integer, wait interval);
do $$ declare j record; t timestamptz := now(); w interval; begin
  for n in 1..5 loop
    select * into strict j from public.worker_claim_jobs(20);
    if exists (select 1 from public.worker_claim_jobs(20)) then raise exception 'claimed twice'; end if;
    perform public.worker_finish_job(j.id, 'push_500');
    select run_after - t into w from private.jobs where id = j.id;
    insert into waits values (j.attempts, w);
    t := t + w; perform tests.clock(t);
  end loop; end $$;
select is((select array_agg(wait order by try) from waits where try < 5), array['1 minute', '4 minutes', '16 minutes', '64 minutes']::interval[], 'each wait is longer');
select is((select count(*) from public.worker_claim_jobs(20)), 0::bigint, 'after five tries it stops');
select is((select last_error from private.jobs where kind = 'push'), 'push_500', 'and the reason is a code');
select is((select attempts from private.jobs where kind = 'embed'), 0, 'work that nothing can do yet is not touched');
select set_config('habitato.clock', '', true);

-- Waking the worker.
create function pg_temp.calls() returns bigint language sql as $$ select count(*) from net.http_request_queue where url like 'https://habitato.invalid%' $$;
delete from private.jobs where kind = 'push';
delete from vault.secrets where name in ('worker_url', 'worker_secret');
insert into private.jobs (kind, payload) values ('push', '{}');
select is(private.wake_worker(), false, 'without the address and secret, nothing is called');
select vault.create_secret('https://habitato.invalid/api/worker', 'worker_url') is not null as made;
select vault.create_secret('a-secret-made-for-this-test', 'worker_secret') is not null as made;
select is(private.wake_worker(), true, 'with them, the worker is woken');
select is(pg_temp.calls(), 1::bigint, 'by one call');
select is((select headers ->> 'Authorization' from net.http_request_queue where url like 'https://habitato.invalid%'), 'Bearer a-secret-made-for-this-test', 'which carries the secret');
delete from private.jobs where kind = 'push';
select is(private.wake_worker(), false, 'with nothing waiting it is left alone');
select is(pg_temp.calls(), 1::bigint, 'and nothing is called');
select ok((select schedule = '* * * * *' from cron.job where jobname = 'habitato-worker'), 'it is checked every minute');
select * from finish();
rollback;
