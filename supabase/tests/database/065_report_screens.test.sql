-- What the Phase 3 screens need from the database: a place to put a photo, and lists of issues.
begin;
set local search_path = extensions, public;
select no_plan();
select tests.world(); select tests.fill();
select tests.root();
delete from private.rate_limits;

-- Asking for a place to put a photo.
select tests.login('neighbour');
select tests.report('hidden', 'g', 'plumbing', 'C403', 'private', true);
select tests.report('noisy', 'g', 'noise', 'C403', 'community', true);
select ok(public.start_upload(tests.id('noisy'), 'report', 'webp') ->> 'photo' ~ ('^' || tests.id('g') || '/' || tests.id('noisy') || '/[0-9a-f]{32}\.webp$'), 'the reporter gets an address inside their own issue');
select ok(public.start_upload(tests.id('noisy'), 'report', 'jpg') ->> 'thumb' ~ '/[0-9a-f]{32}\.jpg$', 'an iPhone, which cannot make WebP, may send JPEG');
select isnt(public.start_upload(tests.id('noisy'), 'report', 'webp') ->> 'photo', public.start_upload(tests.id('noisy'), 'report', 'webp') ->> 'photo', 'no two addresses are the same');
select ok(position(tests.id('neighbour')::text in public.start_upload(tests.id('noisy'), 'report', 'webp')::text) = 0, 'the address does not say who the anonymous reporter is');
select is(tests.try(format('select public.start_upload(%L, ''after'', ''webp'')', tests.id('noisy'))), 'FORBIDDEN', 'a reporter cannot add an after photo');
select is(tests.try(format('select public.start_upload(%L, ''report'', ''svg'')', tests.id('noisy'))), 'INVALID_INPUT', 'nothing but WebP and JPEG');
select tests.login('resident');
select is(tests.try(format('select public.start_upload(%L, ''report'', ''webp'')', tests.id('noisy'))), 'FORBIDDEN', 'someone who can only read an issue cannot fill it with photos');
select is(tests.try(format('select public.start_upload(%L, ''report'', ''webp'')', tests.id('hidden'))), 'NOT_FOUND', 'and a private issue does not exist for a neighbour');
select is(tests.try(format('select public.start_upload(%L, ''report'', ''webp'')', tests.id('done'))), 'ILLEGAL_TRANSITION', 'a closed issue takes no more photos');
select tests.login('student');
select is(tests.try(format('select public.start_upload(%L, ''report'', ''webp'')', tests.id('noisy'))), 'NOT_FOUND', 'another community cannot reach it at all');
select tests.login('manager');
select is(tests.try(format('select public.start_upload(%L, ''before'', ''webp'')', tests.id('noisy'))), 'ok', 'a manager may add a photo');
select tests.logout();
select is(tests.try(format('select public.start_upload(%L, ''report'', ''webp'')', tests.id('noisy'))) like 'permission denied%', true, 'signed out, nobody can');

-- Recording the photo.
create function pg_temp.add(issue text, file text, thumb text, mime text) returns text language sql as $$
  select tests.try(format('select public.add_attachment(%L, ''report'', %L, %L, %L, 1000, 800, 600)', tests.id(issue),
    tests.id('g') || '/' || tests.id(issue) || '/' || file, tests.id('g') || '/' || tests.id(issue) || '/' || thumb, mime)) $$;
select tests.login('neighbour');
select is(pg_temp.add('noisy', 'pppppppppppppppppppp.jpg', 'qqqqqqqqqqqqqqqqqqqq.jpg', 'image/jpeg'), 'ok', 'a JPEG is recorded');
select is(pg_temp.add('noisy', 'pppppppppppppppppppp.jpg', 'qqqqqqqqqqqqqqqqqqqq.jpg', 'image/jpeg'), 'ok', 'saying it twice, after a lost answer, is fine');
select is((select count(*) from public.attachments where issue_id = tests.id('noisy')), 1::bigint, 'and makes one photo');
select is((select count(*) from public.issue_events where issue_id = tests.id('noisy') and type = 'attachment_added'), 1::bigint, 'with one line of history');
select is(pg_temp.add('noisy', 'rrrrrrrrrrrrrrrrrrrr.jpg', 'ssssssssssssssssssss.jpg', 'image/webp'), 'INVALID_INPUT', 'the type must match the file name');
select is(pg_temp.add('noisy', 'rrrrrrrrrrrrrrrrrrrr.svg', 'ssssssssssssssssssss.svg', 'image/svg+xml'), 'INVALID_INPUT', 'and be a photo');
select is((select actor_id from public.issue_events where issue_id = tests.id('noisy') and type = 'attachment_added'), null, 'the history does not name an anonymous reporter');
select tests.root();
select is((select allowed_mime_types from storage.buckets where id = 'issue-photos'), array['image/webp', 'image/jpeg'], 'storage takes the same two types');
update private.rate_limits set hits = 40 where key = 'upload:' || tests.id('neighbour');
select tests.login('neighbour');
select is(tests.try(format('select public.start_upload(%L, ''report'', ''webp'')', tests.id('noisy'))), 'RATE_LIMITED', 'forty an hour is enough');

-- Lists.
create function pg_temp.names(args text default '') returns text[] language plpgsql as $$
declare found text[];
begin
  execute format('select coalesce(array_agg(replace(title, ''Problem '', '''') order by title), ''{}'') from public.list_issues(%L %s)', tests.id('g'), args) into found;
  return found;
end $$;
select tests.login('neighbour');
select is(pg_temp.names(), array['hidden', 'noisy', 'open'], 'a reporter sees community issues and their own private one');
select tests.login('resident');
select is(pg_temp.names(), array['noisy', 'open'], 'a neighbour does not see the private one');
select is(pg_temp.names(', p_search => ''hidden'''), '{}', 'not even by searching for it');
select is(pg_temp.names(', p_state => ''all'''), array['done', 'noisy', 'open'], 'finished issues are there when asked for');
select is(pg_temp.names(', p_state => ''fixed'''), array['done'], 'or alone');
select is(pg_temp.names(', p_state => ''late'''), '{}', 'nothing is late yet');
select is(pg_temp.names(format(', p_block => %L', tests.id('Cedar'))), array['noisy'], 'a block includes the flats inside it');
select is(pg_temp.names(format(', p_category => %L', tests.category('g', 'plumbing'))), array['open'], 'one category');
select is(pg_temp.names(', p_search => ''DETAILS of open'''), array['open'], 'search reads the description and ignores capitals');
select is(pg_temp.names(', p_search => ''%'''), '{}', 'a percent sign is only a percent sign');
select is(pg_temp.names(format(', p_search => %L', 'tga-' || lpad((select number::text from public.issues where id = tests.id('noisy')), 4, '0'))), array['noisy'], 'search understands an issue code');
select is(pg_temp.names(', p_whose => ''reported'', p_state => ''all'''), array['done', 'open'], 'my reports, without the sensitive ones');
select tests.login('neighbour');
select is(pg_temp.names(', p_whose => ''supported'''), array['open'], 'issues I said Me too on');
select is(pg_temp.names(', p_whose => ''reported'''), array['hidden', 'noisy'], 'an anonymous reporter still finds their own');
select is((select place from public.list_issues(tests.id('g'), p_search => 'noisy')), 'Cedar C403', 'the place is named the way people say it');
select tests.login('handler1');
select is(pg_temp.names(', p_state => ''all'''), array['done', 'hidden', 'noisy', 'open'], 'a handler does not find sensitive reports in the ordinary list');
select tests.login('student');
select is(pg_temp.names(', p_state => ''all'''), '{}', 'another community sees nothing');
select tests.logout();
select is(tests.try(format('select * from public.list_issues(%L)', tests.id('g'))) like 'permission denied%', true, 'signed out, there is no list');

-- Pages. All three were made in the same moment, so only the second key can tell them apart.
select tests.login('neighbour');
create temp table seen (id uuid);
insert into seen select id from public.list_issues(tests.id('g'), p_limit => 2);
insert into seen select id from public.list_issues(tests.id('g'), p_limit => 2,
  p_before => (select created_at from public.issues where id = (select id from public.list_issues(tests.id('g'), p_limit => 2) offset 1)),
  p_before_id => (select id from public.list_issues(tests.id('g'), p_limit => 2) offset 1));
select is((select count(*) || '/' || count(distinct id) from seen), '3/3', 'two pages show every issue once');

select tests.root();
update public.issues set sla_started_at = now() - interval '9 days', resolve_due_at = now() - interval '1 hour' where id = tests.id('open');
select tests.login('resident');
select is(pg_temp.names(', p_state => ''late'''), array['open'], 'late work is found');
select * from finish();
rollback;
