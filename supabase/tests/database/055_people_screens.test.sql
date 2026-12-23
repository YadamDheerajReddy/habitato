-- What the Phase 2 screens need from the database: looking at an invite, the list of
-- your own communities, building blocks, removing a place, and profile photos.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world();
select tests.person('kiran'), tests.person('guesser'), tests.person('founder');
create temp table codes (n text, code text); grant all on codes to authenticated;

-- Looking at an invite.
select tests.login('manager');
insert into codes select 'flat', public.create_invite(tests.id('g'), p_location => tests.id('C402'), p_residency => 'tenant', p_invitee_name => 'Kiran') ->> 'code';
insert into codes select 'poster', public.create_invite(tests.id('g'), p_kind => 'poster', p_location => tests.id('Cedar')) ->> 'code';
insert into codes select 'gone', public.create_invite(tests.id('g'), p_kind => 'poster', p_location => tests.id('Aster')) ->> 'code';
select public.revoke_invite((select id from public.invites where location_id = tests.id('Aster') and kind = 'poster'));
select tests.login('kiran');
select is(public.preview_invite((select code from codes where n = 'flat')) - 'units', jsonb_build_object('ok', true, 'community', 'Test Gated',
  'type', 'gated_community', 'kind', 'personal', 'role', 'resident', 'residency', 'tenant', 'place', 'Cedar C402'), 'an invite shows the community, the role and the flat, and nothing else');
select is(public.preview_invite((select code from codes where n = 'flat')) -> 'units', '[]', 'a personal invite offers no choice of flat');
select is((select jsonb_agg(u ->> 'name') from jsonb_array_elements(public.preview_invite((select code from codes where n = 'poster')) -> 'units') u), '["C402", "C403"]', 'a poster offers the flats in its own block only');
select is(public.preview_invite((select code from codes where n = 'gone')) ->> 'code', 'INVALID_CODE', 'a cancelled invite shows nothing');
select is(public.preview_invite('nonsense'), public.preview_invite(null), 'a wrong code and no code give the same answer');
select is((select count(*) from public.memberships), 0::bigint, 'looking does not join');
select tests.login('resident');
select is(public.preview_invite((select code from codes where n = 'flat')), '{"ok": false, "code": "ALREADY_MEMBER", "slug": "test-gated"}', 'a member is sent to the community they are already in');
select tests.login('guesser');
select is((select (array_agg(public.preview_invite('guess' || n) ->> 'code' order by n))[31] from generate_series(1, 31) n), 'RATE_LIMITED', 'guessing stops after 30 tries in an hour');
select tests.logout();
select is(tests.try('select public.preview_invite(''x'')') like 'permission denied%', true, 'signed out, invites cannot be looked at');

-- Your own communities, including ones you can no longer open.
select tests.login('manager'); select public.end_membership(tests.id('m:tenant'), 'Lease ended');
select public.update_member(tests.id('m:neighbour'), '{"status": "suspended"}');
select tests.login('tenant');
select results_eq('select name, slug, status::text from public.my_places()', $$values ('Test Gated', 'test-gated', 'left')$$, 'someone who left still learns the name');
select is((select count(*) from public.communities), 0::bigint, 'but cannot open the community');
select tests.login('neighbour');
select is((select status::text from public.my_places()), 'suspended', 'someone suspended can be told so');
select tests.login('kiran');
select is((select count(*) from public.my_places()), 0::bigint, 'a stranger has none');
select tests.login('student');
select is((select array_agg(slug) from public.my_places()), array['test-hostel'], 'nobody sees anyone else''s');

-- Setting up, all in one go.
select tests.login('founder');
select tests.remember('new', (public.set_up_community('Lake View', 'lake-view', 'gated_community', 'LKV',
  '[{"name": "East", "floors": 3, "per_floor": 4}, {"name": "West", "floors": 12, "per_floor": 2}]') ->> 'id')::uuid);
select is((select jsonb_object_agg(kind, n) from (select kind, count(*) n from public.locations group by kind) k), '{"block": 2, "floor": 15, "unit": 36}', 'blocks, floors and flats are made');
select is((select private_names from (select string_agg(u.name, ',' order by u.sort_order) private_names from public.locations u join public.locations f on f.id = u.parent_id
  join public.locations b on b.id = f.parent_id where b.name = 'West' and f.name = 'Floor 12') x), '1201,1202', 'flats are numbered by floor');
select is((select jsonb_agg(map_shape order by sort_order) from public.locations where kind = 'block'),
  '[{"x": 0, "w": 4, "floors": 3, "columns": 4}, {"x": 5, "w": 4, "floors": 12, "columns": 2}]', 'the drawing knows the shape of each block');
select is((select count(*) from public.categories), 10::bigint, 'categories are ready');
select is(tests.try(q), 'INVALID_INPUT', 'refused: ' || what) from (values
  ('two blocks with one name', $$select public.set_up_community('A town', 'a-town', 'hostel', 'ATN', '[{"name": "A", "floors": 1, "per_floor": 1}, {"name": "A", "floors": 1, "per_floor": 1}]')$$),
  ('no blocks', $$select public.set_up_community('A town', 'a-town', 'hostel', 'ATN', '[]')$$),
  ('a block with no floors', $$select public.set_up_community('A town', 'a-town', 'hostel', 'ATN', '[{"name": "A", "floors": 0, "per_floor": 1}]')$$),
  ('a hundred floors', $$select public.set_up_community('A town', 'a-town', 'hostel', 'ATN', '[{"name": "A", "floors": 100, "per_floor": 1}]')$$),
  ('words for numbers', $$select public.set_up_community('A town', 'a-town', 'hostel', 'ATN', '[{"name": "A", "floors": "many", "per_floor": 1}]')$$),
  ('a block with no name', $$select public.set_up_community('A town', 'a-town', 'hostel', 'ATN', '[{"name": " ", "floors": 1, "per_floor": 1}]')$$)) v (what, q);
select is((select count(*) from public.my_places() where slug = 'a-town'), 0::bigint, 'a refused setup leaves nothing behind');
select is(tests.try($$select public.set_up_community('Other', 'lake-view', 'hostel', 'OTH', '[{"name": "A", "floors": 1, "per_floor": 1}]')$$), 'SLUG_TAKEN', 'a web address is used once');
select public.add_blocks(tests.id('new'), '[{"name": "North", "floors": 1, "per_floor": 1}]');
select is((select (map_shape ->> 'x')::int from public.locations where name = 'North'), 10, 'a later block stands beside the others');
select tests.login('manager');
select is(tests.try(format('select public.add_blocks(%L, ''[{"name": "X", "floors": 1, "per_floor": 1}]'')', tests.id('g'))), 'FORBIDDEN', 'a manager adds no blocks');
select is(tests.try(format('select public.add_blocks(%L, ''[{"name": "X", "floors": 1, "per_floor": 1}]'')', tests.id('h'))), 'NOT_FOUND', 'nor does someone from another community');

-- Removing a place.
select is(tests.try(format('select public.remove_place(%L)', tests.id('C403'))), 'FORBIDDEN', 'a manager removes no places');
select tests.login('h_admin');
select is(tests.try(format('select public.remove_place(%L)', tests.id('C403'))), 'NOT_FOUND', 'an admin elsewhere cannot even tell it exists');
select tests.login('resident'); select tests.report('lobby', 'g', 'cleaning', 'Lobby');
select tests.login('g_admin');
select is(tests.try(format('select public.remove_place(%L)', tests.id('Lobby'))), 'PLACE_IN_USE', 'a place with an issue stays');
select is(tests.try(format('select public.remove_place(%L)', tests.id('Aster'))), 'PLACE_IN_USE', 'so does a block where someone lives');
select tests.login('founder');
select public.remove_place((select id from public.locations where name = 'West'));
select is((select count(*) from public.locations), 19::bigint, 'an unused block goes with its floors and flats');

-- Profile photos.
select tests.root();
insert into storage.objects (bucket_id, name) values ('avatars', tests.id('resident') || '/a.webp'), ('avatars', tests.id('student') || '/a.webp');
select tests.login('manager');
select is((select array_agg(name) from storage.objects where bucket_id = 'avatars'), array[tests.id('resident') || '/a.webp'], 'photos are seen by people who share a community');
select is(tests.try(format('insert into storage.objects (bucket_id, name) values (''avatars'', %L)', tests.id('resident') || '/b.webp')) like '%row-level security%', true, 'nobody sets another person''s photo');
select is(tests.try(format('insert into storage.objects (bucket_id, name) values (''avatars'', %L)', tests.id('manager') || '/b.webp')), 'ok', 'anyone sets their own');
select is(tests.try(format('update public.profiles set avatar_path = %L', tests.id('resident') || '/a.webp')) like '%own_photo%', true, 'or points at another person''s');
select tests.logout();
select is(coalesce(tests.try('do $x$ begin if exists (select 1 from storage.objects) then raise exception ''seen''; end if; end $x$'), '') <> 'seen', true, 'signed out, no photo is seen');
select tests.root();
select is((select public from storage.buckets where id = 'avatars'), false, 'the bucket is private');
select is((select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'memberships'), 1::bigint, 'a waiting page hears about approval');
select * from finish();
rollback;
