-- Document 04, section 10: the sample data, and the demo reset.
begin;
set local search_path = extensions, public;
select no_plan();
create temp table c as select id, type, slug from public.communities where is_demo and archived_at is null;
select is((select count(*) from c), 2::bigint, 'both sample communities exist');
create temp table facts as select c.type::text as type,
  (select count(*) from public.issues i where i.community_id = c.id) as issues,
  (select count(*) from public.memberships m where m.community_id = c.id and m.role = 'resident' and m.status = 'active') as residents,
  (select count(*) from public.memberships m where m.community_id = c.id and m.role = 'guard') as guards,
  (select count(*) from public.locations l where l.community_id = c.id and l.is_gate) as gates,
  (select count(*) from public.guest_passes p where p.community_id = c.id) as passes from c;
select results_eq('select * from facts order by type', $$values ('gated_community', 60::bigint, 24::bigint, 2::bigint, 2::bigint, 4::bigint), ('hostel', 40::bigint, 30::bigint, 0::bigint, 0::bigint, 0::bigint)$$,
  'with the right numbers, and no guards, gates or passes in the hostel');
select is((select array_agg(private.pass_state(p) order by private.pass_state(p)) from public.guest_passes p join c on c.id = p.community_id), array['cancelled', 'expired', 'live', 'used'], 'one pass of each kind');
select is((select array_agg(distinct s.status order by s.status) from public.issues s join c on c.id = s.community_id where c.type = 'gated_community')::text,
  '{submitted,acknowledged,assigned,in_progress,on_hold,resolved,closed,declined,withdrawn}', 'work at every stage');
select cmp_ok((select count(*) from public.issues i join public.categories k on k.id = i.category_id where i.title like 'Lift stuck%' and i.resolve_due_at < now() and private.is_open(i.status)), '>=', 1::bigint, 'one overdue lift');
select cmp_ok((select count(*) from public.issues i where i.reopen_count = 1 and i.title like 'Leak%'), '>=', 1::bigint, 'one reopened leak');
select cmp_ok((select count(*) from public.issues i where i.supporter_count = 12), '>=', 1::bigint, 'one with 12 supporters');
select is((select array_agg(u.email::text) from public.issues i join c on c.id = i.community_id join public.memberships m on m.community_id = c.id and m.role <> 'resident' join auth.users u on u.id = m.user_id
  where c.type = 'gated_community' and i.visibility = 'sensitive' and private.can_view_as(m.user_id, i)), array['sky.handler@demo.habitato.invalid'], 'the sensitive report is visible to one handler');
select is((select count(*) from public.memberships m join c on c.id = m.community_id where m.status = 'pending'), 1::bigint, 'one request waiting');
select is((select count(*) from public.memberships m join c on c.id = m.community_id where m.stay_ends_on = (now() at time zone 'Asia/Kolkata')::date + 5), 1::bigint, 'one lease ending in 5 days');
select is((select count(*) from public.issue_events e where e.hash <> private.fingerprint(private.event_payload(e))), 0::bigint, 'every fingerprint is genuine');
select is((select count(*) from public.issue_events where created_at > now() + interval '1 minute'), 0::bigint, 'nothing happens in the future');
select cmp_ok((select count(*) from public.ledger_anchors a join c on c.id = a.community_id), '>=', 80::bigint, 'with a fingerprint for each day');

insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000001', 'real@tests.invalid');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000000001"}', true);
create temp table real as select (public.create_community('Real Place', 'real-place', 'hostel', 'RPL') ->> 'id')::uuid as id;
select is((select is_demo from public.communities where id = (select id from real)), false, 'an ordinary community is never a demo');
select throws_ok(format('select private.reset_demo(%L)', (select id from real)), 'P0001', 'NOT_AVAILABLE', 'and reset refuses it');
select throws_ok(format('insert into public.memberships (community_id, user_id, role) select %L, user_id, ''committee'' from public.memberships where role = ''manager'' limit 1', (select id from real)), 'P0001', 'FORBIDDEN', 'a demo account cannot join a real community');

select is(private.reset_demo((select id from c where type = 'hostel')), 1, 'reset builds a fresh copy');
select is((select count(*) from public.communities where slug = 'aravalli-hostel' and id not in (select id from c)), 1::bigint, 'at the same address');
select is((select count(*) from public.memberships m join c on c.id = m.community_id where c.type = 'hostel' and m.status = 'active'), 0::bigint, 'nobody can open the old one');
select is((select count(*) from public.issues i join c on c.id = i.community_id where c.type = 'hostel'), 40::bigint, 'and its ledger is kept');
select * from finish();
rollback;
