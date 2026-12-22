-- Document 04, sections 3, 4 and 8: every list, table, constraint and index.
-- Functions come later. Nothing here is reachable until the grants file runs.

create schema if not exists extensions;
create schema private;
create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- New objects start closed. 20261224000900_grants.sql opens exactly what is needed.
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;

create type public.community_type as enum ('gated_community', 'hostel');
create type public.member_role as enum ('resident', 'staff', 'guard', 'manager', 'committee', 'admin');
create type public.member_status as enum ('pending', 'active', 'suspended', 'declined', 'left');
create type public.residency_type as enum ('owner', 'tenant', 'student');
create type public.location_kind as enum ('block', 'floor', 'unit', 'common_area', 'asset');
create type public.issue_priority as enum ('low', 'medium', 'high', 'critical');
create type public.issue_visibility as enum ('community', 'private', 'sensitive');
create type public.issue_status as enum ('submitted', 'acknowledged', 'assigned', 'in_progress', 'on_hold',
  'resolved', 'closed', 'reopened', 'declined', 'merged', 'withdrawn');
create type public.event_type as enum ('created', 'status_changed', 'assigned', 'priority_changed', 'commented',
  'attachment_added', 'escalated', 'merged', 'rated', 'identity_disclosed');
create type public.attachment_kind as enum ('report', 'before', 'after', 'comment');
create type public.gate_result as enum ('admitted', 'refused');

-- The time, as every rule sees it. Seeds and tests may move it with
-- set_config('habitato.clock', ...). A request from the API connects as
-- "authenticator", and for that connection the setting is ignored.
create function private.clock() returns timestamptz
language sql stable set search_path = ''
as $$
  select case when session_user = 'authenticator' then now()
    else coalesce(nullif(current_setting('habitato.clock', true), '')::timestamptz, now()) end
$$;

-- True only while the sample data is being built, and never for an API request.
create function private.building_demo() returns boolean
language sql stable set search_path = ''
as $$ select session_user <> 'authenticator' and current_setting('habitato.building_demo', true) is not distinct from 'yes' $$;

create function private.is_open(s public.issue_status) returns boolean
language sql immutable set search_path = ''
as $$ select s in ('submitted', 'acknowledged', 'assigned', 'in_progress', 'on_hold', 'reopened') $$;

-- People and places ---------------------------------------------------------

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  type public.community_type not null,
  prefix text not null check (prefix ~ '^[A-Z]{2,5}$'),
  timezone text not null default 'Asia/Kolkata',
  issue_seq integer not null default 0,
  safe_contacts jsonb not null default '[]' check (jsonb_typeof(safe_contacts) = 'array'),
  is_demo boolean not null default false,
  archived_at timestamptz
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default private.clock(),
  full_name text not null check (char_length(full_name) between 1 and 80),
  avatar_path text check (char_length(avatar_path) <= 300),
  locale text not null default 'en' check (locale in ('en', 'hi', 'te'))
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  community_id uuid not null references public.communities (id),
  parent_id uuid,
  kind public.location_kind not null,
  name text not null check (char_length(name) between 1 and 80),
  sort_order integer not null default 0,
  map_shape jsonb,
  qr_token text not null unique default replace(gen_random_uuid()::text, '-', '')
    check (char_length(qr_token) = 32),
  is_gate boolean not null default false check (not is_gate or kind = 'common_area'),
  unique (community_id, id),
  unique nulls not distinct (community_id, parent_id, name),
  foreign key (community_id, parent_id) references public.locations (community_id, id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  community_id uuid not null references public.communities (id),
  key text not null check (key ~ '^[a-z_]{2,40}$'),
  name text not null check (char_length(name) between 1 and 60),
  icon text not null check (char_length(icon) between 1 and 60),
  default_priority public.issue_priority not null,
  is_sensitive boolean not null default false,
  default_assignee_id uuid references public.profiles (id) on delete set null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  unique (community_id, key),
  unique (community_id, id),
  constraint sensitive_stays_on check (is_active or not is_sensitive),
  constraint sensitive_never_auto_assigned check (default_assignee_id is null or not is_sensitive)
);
create index on public.categories (default_assignee_id);

create table public.sla_policies (
  community_id uuid not null references public.communities (id),
  priority public.issue_priority not null,
  ack_minutes integer not null check (ack_minutes > 0),
  resolve_minutes integer not null check (resolve_minutes <= 525600),
  primary key (community_id, priority),
  check (resolve_minutes > ack_minutes)
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  community_id uuid not null references public.communities (id),
  kind text not null check (kind in ('personal', 'poster', 'import')),
  role public.member_role not null default 'resident',
  location_id uuid,
  invitee_name text check (char_length(invitee_name) between 1 and 80),
  residency public.residency_type,
  lives_here boolean not null default true,
  stay_ends_on date,
  category_ids uuid[] not null default '{}',
  code_hash text not null unique,
  auto_approve boolean not null default true,
  max_uses integer not null default 1,
  used_count integer not null default 0,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  foreign key (community_id, location_id) references public.locations (community_id, id),
  check (used_count between 0 and max_uses),
  check (case when kind = 'poster' then max_uses between 1 and 500 else max_uses = 1 end),
  constraint posters_are_for_residents_and_wait check (kind <> 'poster' or (role = 'resident' and not auto_approve)),
  constraint imports_are_for_residents check (kind <> 'import' or role = 'resident'),
  check (cardinality(category_ids) = 0 or role = 'staff')
);
create index on public.invites (community_id, created_at desc);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  community_id uuid not null references public.communities (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'resident',
  status public.member_status not null default 'pending',
  location_id uuid,
  residency public.residency_type,
  lives_here boolean not null default true,
  stay_ends_on date,
  invite_id uuid references public.invites (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  joined_at timestamptz,
  left_at timestamptz,
  decline_reason text check (char_length(decline_reason) between 1 and 1000),
  handles_sensitive boolean not null default false,
  unique (community_id, user_id),
  foreign key (community_id, location_id) references public.locations (community_id, id),
  constraint active_residents_have_a_home check (
    role <> 'resident' or status <> 'active' or (location_id is not null and residency is not null)),
  constraint only_some_roles_handle_sensitive check (
    not handles_sensitive or (role in ('manager', 'committee', 'admin') and status = 'active'))
);
create index memberships_active_user on public.memberships (user_id) where status = 'active';
create index on public.memberships (community_id, status, role);
create index on public.memberships (community_id, location_id);

create table public.staff_categories (
  membership_id uuid not null references public.memberships (id) on delete cascade,
  category_id uuid not null references public.categories (id),
  primary key (membership_id, category_id)
);
create index on public.staff_categories (category_id);

create table public.status_transitions (
  from_status public.issue_status not null,
  to_status public.issue_status not null,
  actor text not null check (actor in ('reporter', 'assignee', 'manager', 'system')),
  needs_reason boolean not null,
  primary key (from_status, to_status, actor)
);
insert into public.status_transitions (from_status, to_status, actor, needs_reason) values
  ('submitted', 'acknowledged', 'manager', false),
  ('submitted', 'declined', 'manager', true),
  ('acknowledged', 'declined', 'manager', true),
  ('submitted', 'withdrawn', 'reporter', false),
  ('acknowledged', 'withdrawn', 'reporter', false),
  ('assigned', 'in_progress', 'assignee', false),
  ('assigned', 'in_progress', 'manager', false),
  ('assigned', 'on_hold', 'assignee', true),
  ('assigned', 'on_hold', 'manager', true),
  ('in_progress', 'on_hold', 'assignee', true),
  ('in_progress', 'on_hold', 'manager', true),
  ('on_hold', 'in_progress', 'assignee', false),
  ('on_hold', 'in_progress', 'manager', false),
  ('in_progress', 'resolved', 'assignee', true),
  ('in_progress', 'resolved', 'manager', true),
  ('resolved', 'closed', 'reporter', false),
  ('resolved', 'closed', 'system', false),
  ('resolved', 'reopened', 'reporter', true),
  ('closed', 'reopened', 'reporter', true),
  ('declined', 'reopened', 'reporter', true),
  ('reopened', 'in_progress', 'assignee', false),
  ('reopened', 'in_progress', 'manager', false);

-- Issues --------------------------------------------------------------------

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  community_id uuid not null references public.communities (id),
  number integer not null check (number > 0),
  title text not null check (char_length(title) between 5 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  category_id uuid not null,
  location_id uuid,
  priority public.issue_priority not null,
  status public.issue_status not null default 'submitted',
  visibility public.issue_visibility not null default 'community',
  is_anonymous boolean not null default false,
  assignee_id uuid references public.profiles (id) on delete set null,
  merged_into_id uuid references public.issues (id),
  sla_started_at timestamptz not null,
  ack_due_at timestamptz not null,
  resolve_due_at timestamptz not null,
  on_hold_since timestamptz,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  escalation_level smallint not null default 0 check (escalation_level between 0 and 3),
  reopen_count integer not null default 0,
  supporter_count integer not null default 0,
  comment_count integer not null default 0,
  ai jsonb check (pg_column_size(ai) <= 4096),
  embedding extensions.vector(384),
  client_id uuid not null,
  updated_at timestamptz not null default private.clock(),
  unique (community_id, number),
  unique (community_id, client_id),
  foreign key (community_id, category_id) references public.categories (community_id, id),
  foreign key (community_id, location_id) references public.locations (community_id, id),
  constraint every_ordinary_issue_has_a_place check (location_id is not null or visibility = 'sensitive'),
  constraint merged_points_somewhere check ((status = 'merged') = (merged_into_id is not null)),
  constraint hold_clock_only_on_hold check ((status = 'on_hold') = (on_hold_since is not null)),
  constraint sensitive_never_reaches_ai check (visibility <> 'sensitive' or (ai is null and embedding is null))
);
create index on public.issues (community_id, status, resolve_due_at);
create index on public.issues (community_id, created_at desc, id);
create index on public.issues (assignee_id, status);
create index on public.issues (category_id);
create index on public.issues (location_id);
create index on public.issues (merged_into_id);
create index issues_title_spelling on public.issues using gin (title extensions.gin_trgm_ops);
create index issues_meaning on public.issues using hnsw (embedding extensions.vector_cosine_ops);

create table public.issue_reporters (
  issue_id uuid primary key references public.issues (id),
  reporter_id uuid not null references public.profiles (id) on delete cascade
);
create index on public.issue_reporters (reporter_id);

create table public.issue_exclusions (
  issue_id uuid not null references public.issues (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (issue_id, user_id)
);
create index on public.issue_exclusions (user_id);

create table public.issue_supporters (
  issue_id uuid not null references public.issues (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default private.clock(),
  primary key (issue_id, user_id)
);
create index on public.issue_supporters (user_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  issue_id uuid not null references public.issues (id),
  author_id uuid references public.profiles (id) on delete set null,
  is_reporter boolean not null default false,
  is_internal boolean not null default false,
  body text not null check (char_length(body) between 1 and 2000),
  check (not (is_reporter and is_internal))
);
create index on public.comments (issue_id, created_at);
create index on public.comments (author_id);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  issue_id uuid not null references public.issues (id),
  kind public.attachment_kind not null,
  storage_path text not null unique,
  thumb_path text not null unique,
  mime text not null check (mime = 'image/webp'),
  bytes integer not null check (bytes between 1 and 1048576),
  width integer not null check (width between 1 and 1600),
  height integer not null check (height between 1 and 1600),
  check (storage_path <> thumb_path)
);
create index on public.attachments (issue_id);

create table public.issue_ratings (
  issue_id uuid primary key references public.issues (id),
  created_at timestamptz not null default private.clock(),
  rating smallint not null check (rating between 1 and 5),
  feedback text check (char_length(feedback) between 1 and 500)
);

-- The Open Ledger -----------------------------------------------------------

create table public.issue_events (
  id bigint generated always as identity primary key,
  issue_id uuid not null references public.issues (id),
  seq integer not null check (seq > 0),
  type public.event_type not null,
  from_status public.issue_status,
  to_status public.issue_status,
  actor_id uuid,
  actor_label text not null,
  note text,
  data jsonb,
  created_at timestamptz not null,
  prev_hash text not null,
  hash text not null,
  unique (issue_id, seq)
);

create table public.escalations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  issue_id uuid not null references public.issues (id),
  cycle integer not null,
  level smallint not null check (level between 1 and 3),
  unique (issue_id, cycle, level)
);

create table public.ledger_anchors (
  community_id uuid not null references public.communities (id),
  as_of date not null,
  created_at timestamptz not null default private.clock(),
  root_hash text not null,
  event_count integer not null,
  primary key (community_id, as_of)
);

create table public.identity_disclosures (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  issue_id uuid not null references public.issues (id),
  requested_by uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 20 and 1000),
  decided_by uuid references public.profiles (id) on delete cascade,
  decision text check (decision in ('approved', 'refused')),
  decided_at timestamptz,
  constraint two_different_people check (decided_by <> requested_by),
  check ((decision is null) = (decided_by is null) and (decision is null) = (decided_at is null))
);
create unique index one_open_request_per_issue on public.identity_disclosures (issue_id) where decision is null;
create index on public.identity_disclosures (issue_id);

-- Messages ------------------------------------------------------------------

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  community_id uuid not null references public.communities (id),
  author_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 1 and 4000),
  location_id uuid,
  issue_id uuid references public.issues (id),
  expires_at timestamptz,
  foreign key (community_id, location_id) references public.locations (community_id, id)
);
create index on public.announcements (community_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  issue_id uuid references public.issues (id),
  title text not null check (char_length(title) between 1 and 200),
  url text not null check (url like '/%' and url not like '//%'),
  read_at timestamptz
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (issue_id);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 2000),
  p256dh text not null check (char_length(p256dh) <= 300),
  auth text not null check (char_length(auth) <= 100)
);
create index on public.push_subscriptions (user_id);

-- Guest passes (gated communities only) --------------------------------------

create table public.guest_passes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  community_id uuid not null references public.communities (id),
  host_id uuid not null references public.profiles (id) on delete cascade,
  location_id uuid not null,
  guest_name text not null check (char_length(guest_name) between 1 and 80),
  party_size smallint not null default 1 check (party_size between 1 and 20),
  vehicle_number text check (char_length(vehicle_number) between 1 and 15),
  valid_from timestamptz not null,
  valid_until timestamptz not null,
  max_entries smallint not null default 1 check (max_entries between 1 and 20),
  entries_used smallint not null default 0,
  cancelled_at timestamptz,
  foreign key (community_id, location_id) references public.locations (community_id, id),
  check (valid_until > valid_from and valid_until <= valid_from + interval '7 days'),
  check (entries_used between 0 and max_entries)
);
create index on public.guest_passes (host_id, valid_until desc);
create index on public.guest_passes (community_id, valid_until);

create table public.gate_entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default private.clock(),
  pass_id uuid not null references public.guest_passes (id) on delete cascade,
  community_id uuid not null references public.communities (id),
  gate_id uuid not null,
  guard_id uuid references public.profiles (id) on delete set null,
  result public.gate_result not null,
  reason text check (char_length(reason) between 1 and 300),
  foreign key (community_id, gate_id) references public.locations (community_id, id),
  check (result = 'admitted' or reason is not null)
);
create index on public.gate_entries (community_id, created_at desc);
create index on public.gate_entries (pass_id);

-- Private: the API can never reach any of this ---------------------------------

create table private.guest_secrets (
  pass_id uuid primary key references public.guest_passes (id) on delete cascade,
  token text not null unique check (char_length(token) = 64),
  code text not null check (code ~ '^[0-9]{6}$')
);
create index on private.guest_secrets (code);

create table private.member_audit (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default private.clock(),
  community_id uuid not null,
  member uuid not null,
  action text not null,
  actor uuid,
  reason text
);
create index on private.member_audit (community_id, created_at desc);

create table private.event_actors (
  event_id bigint primary key references public.issue_events (id),
  user_id uuid not null
);

create table private.upload_audit (
  attachment_id uuid primary key references public.attachments (id),
  user_id uuid not null,
  created_at timestamptz not null default private.clock()
);

create table private.jobs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default private.clock(),
  kind text not null check (kind in ('push', 'embed')),
  payload jsonb not null,
  attempts integer not null default 0,
  run_after timestamptz not null default private.clock(),
  locked_at timestamptz,
  done_at timestamptz,
  last_error text
);
create index jobs_waiting on private.jobs (run_after) where done_at is null;

create table private.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits integer not null
);

-- Mixed into each daily fingerprint, so nobody can use it to detect a hidden report.
create table private.ledger_salts (
  community_id uuid primary key references public.communities (id),
  salt text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);

-- Rules that need to look at another table -------------------------------------

create function private.check_location() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.is_gate and (select type from public.communities where id = new.community_id) <> 'gated_community' then
    raise exception 'NOT_AVAILABLE';
  end if;
  return new;
end $$;
create trigger check_location before insert or update on public.locations
  for each row execute function private.check_location();

create function private.check_membership() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare c public.communities;
begin
  select * into c from public.communities where id = new.community_id;
  if new.role = 'guard' and c.type <> 'gated_community' then
    raise exception 'NOT_AVAILABLE';
  end if;
  if new.residency is not null and (new.residency = 'student') <> (c.type = 'hostel') then
    raise exception 'INVALID_INPUT' using detail = 'residency';
  end if;
  if new.location_id is not null
    and (select kind from public.locations where id = new.location_id) <> 'unit' then
    raise exception 'INVALID_INPUT' using detail = 'location_id';
  end if;
  -- A demo account can never join a real community.
  if not c.is_demo and exists (
    select 1 from auth.users u where u.id = new.user_id and u.raw_app_meta_data ->> 'demo' = 'true') then
    raise exception 'FORBIDDEN';
  end if;
  return new;
end $$;
create trigger check_membership before insert or update on public.memberships
  for each row execute function private.check_membership();

create function private.check_category() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.default_assignee_id is not null and not exists (
    select 1 from public.memberships m
    where m.community_id = new.community_id and m.user_id = new.default_assignee_id
      and m.status = 'active' and m.role not in ('resident', 'guard')) then
    raise exception 'INVALID_INPUT' using detail = 'default_assignee_id';
  end if;
  return new;
end $$;
create trigger check_category before insert or update of default_assignee_id on public.categories
  for each row execute function private.check_category();

create function private.check_guest_pass() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (select type from public.communities where id = new.community_id) <> 'gated_community' then
    raise exception 'NOT_AVAILABLE';
  end if;
  return new;
end $$;
create trigger check_guest_pass before insert on public.guest_passes
  for each row execute function private.check_guest_pass();

create function private.touch() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at := private.clock(); return new; end $$;
create trigger touch before update on public.issues for each row execute function private.touch();

create function private.refuse_ledger_change() returns trigger
language plpgsql set search_path = ''
as $$ begin raise exception 'LEDGER_IS_PERMANENT'; end $$;
create trigger keep_ledger before update or delete on public.issue_events
  for each row execute function private.refuse_ledger_change();
create trigger keep_ledger_whole before truncate on public.issue_events
  for each statement execute function private.refuse_ledger_change();

create function private.make_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Never fall back to the email address: neighbours can see this name.
  insert into public.profiles (id, full_name) values (new.id, coalesce(
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 80), ''),
    'New member'));
  return new;
end $$;
create trigger make_profile after insert on auth.users
  for each row execute function private.make_profile();

-- Row security everywhere, private included.
do $$
declare t record;
begin
  for t in select schemaname, tablename from pg_tables where schemaname in ('public', 'private') loop
    execute format('alter table %I.%I enable row level security', t.schemaname, t.tablename);
  end loop;
end $$;
