-- Small parts that the app's functions share. The API cannot call any of these.
-- A refusal is raised as its code from document 02, section 5, with the field in "detail".

create function private.me() returns uuid
language plpgsql stable set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  return auth.uid();
end $$;

-- The caller's active membership. Outsiders cannot tell "not yours" from "does not exist".
create function private.my_membership(p_community uuid) returns public.memberships
language plpgsql stable security definer set search_path = ''
as $$
declare m public.memberships; me uuid := private.me();
begin
  select * into m from public.memberships
  where community_id = p_community and user_id = me and status = 'active';
  if not found then raise exception 'NOT_FOUND'; end if;
  return m;
end $$;

-- Counts one use. False when the limit is already spent.
create function private.use_limit(p_key text, p_limit integer, p_window interval) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare used integer; t timestamptz := private.clock();
begin
  insert into private.rate_limits as r (key, window_start, hits) values (p_key, t, 1)
  on conflict (key) do update set
    hits = case when r.window_start between t - p_window and t then least(r.hits, p_limit) + 1 else 1 end,
    window_start = case when r.window_start between t - p_window and t then r.window_start else t end
  returning hits into used;
  return used <= p_limit;
end $$;

create function private.fingerprint(p text) returns text
language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

-- 32 unguessable bytes. gen_random_uuid() draws on the operating system's secure source.
create function private.secret_bytes() returns bytea
language sql volatile set search_path = ''
as $$ select sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())) $$;

-- 12 letters and digits that cannot be confused with each other: about 60 bits.
create function private.new_invite_code() returns text
language sql volatile set search_path = ''
as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(b.bytes, n) & 31) + 1, 1), '' order by n)
  from (select private.secret_bytes() as bytes) b, generate_series(0, 11) n
$$;

create function private.invite_hash(p_code text) returns text
language sql immutable set search_path = ''
as $$ select private.fingerprint(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'))) $$;

create function private.issue_code(i public.issues) returns text
language sql stable security definer set search_path = ''
as $$ select prefix || '-' || lpad(i.number::text, greatest(4, length(i.number::text)), '0') from public.communities where id = i.community_id $$;

-- "Cedar 402"
create function private.place_label(p_location uuid) returns text
language sql stable security definer set search_path = ''
as $$
  with recursive up as (
    select id, parent_id, name, kind, 1 as step from public.locations where id = p_location
    union all
    select l.id, l.parent_id, l.name, l.kind, up.step + 1 from public.locations l join up on l.id = up.parent_id
  )
  select string_agg(name, ' ' order by step desc) from up where kind <> 'floor' or step = 1
$$;

create function private.people(p_community uuid, variadic p_roles public.member_role[]) returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(user_id), '{}') from public.memberships
  where community_id = p_community and status = 'active' and role = any (p_roles)
$$;

create function private.reporter_of(p_issue uuid) returns uuid
language sql stable security definer set search_path = ''
as $$ select reporter_id from public.issue_reporters where issue_id = p_issue $$;

create function private.supporters_of(p_issue uuid) returns uuid[]
language sql stable security definer set search_path = ''
as $$ select coalesce(array_agg(user_id), '{}') from public.issue_supporters where issue_id = p_issue $$;

-- Who runs this issue: its permitted handlers, or the managers. A community with no manager yet has its admins.
create function private.managers_of(i public.issues) returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select case when i.visibility = 'sensitive' then
      (select coalesce(array_agg(m.user_id), '{}') from public.memberships m
       where m.community_id = i.community_id and m.status = 'active' and m.handles_sensitive
         and not exists (select 1 from public.issue_exclusions x where x.issue_id = i.id and x.user_id = m.user_id))
    else coalesce(nullif(private.people(i.community_id, 'manager'), '{}'), private.people(i.community_id, 'admin')) end
$$;

create function private.deadlines(p_community uuid, p_priority public.issue_priority, p_start timestamptz,
  out ack_due timestamptz, out resolve_due timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p_start + make_interval(mins => ack_minutes), p_start + make_interval(mins => resolve_minutes)
  from public.sla_policies where community_id = p_community and priority = p_priority
$$;

create function private.audit(p_community uuid, p_member uuid, p_action text, p_reason text default null) returns void
language sql security definer set search_path = ''
as $$
  insert into private.member_audit (community_id, member, action, actor, reason)
  values (p_community, p_member, p_action, auth.uid(), p_reason)
$$;

-- The Open Ledger --------------------------------------------------------------------

-- The exact text that is fingerprinted. Free text and JSON are escaped, so nobody can
-- write a note that reads like the next field.
create function private.event_payload(e public.issue_events) returns text
language sql immutable set search_path = ''
as $$
  select concat_ws('|', e.prev_hash, e.issue_id::text, e.seq::text, e.type::text,
    coalesce(e.from_status::text, ''), coalesce(e.to_status::text, ''), coalesce(e.actor_id::text, ''), e.actor_label,
    replace(replace(coalesce(e.note, ''), '\', '\\'), '|', '\|'),
    replace(replace(coalesce(e.data::text, ''), '\', '\\'), '|', '\|'),
    (extract(epoch from e.created_at) * 1000000)::bigint::text)
$$;

-- The caller must already hold the lock on the issue row, so numbers have no gaps.
create function private.log_event(i public.issues, p_type public.event_type, p_actor uuid, p_label text,
  p_from public.issue_status default null, p_to public.issue_status default null, p_note text default null, p_data jsonb default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  e public.issue_events;
  hidden boolean := i.is_anonymous and p_label = 'reporter';
  new_id bigint;
begin
  select seq, hash into e.seq, e.prev_hash from public.issue_events where issue_id = i.id order by seq desc limit 1;
  e.seq := coalesce(e.seq, 0) + 1;
  e.prev_hash := coalesce(e.prev_hash, 'genesis');
  e.issue_id := i.id;
  e.type := p_type;
  e.from_status := p_from;
  e.to_status := p_to;
  e.actor_id := case when not hidden then p_actor end;
  e.actor_label := p_label;
  e.note := p_note;
  e.data := p_data;
  e.created_at := private.clock();
  insert into public.issue_events (issue_id, seq, type, from_status, to_status, actor_id, actor_label, note, data, created_at, prev_hash, hash)
  values (e.issue_id, e.seq, e.type, e.from_status, e.to_status, e.actor_id, e.actor_label, e.note, e.data, e.created_at, e.prev_hash,
    private.fingerprint(private.event_payload(e)))
  returning id into new_id;
  if hidden then insert into private.event_actors (event_id, user_id) values (new_id, p_actor); end if;
end $$;

-- Messages ---------------------------------------------------------------------------

create function private.tell(p_user uuid, p_title text, p_url text, p_issue uuid default null, p_push_title text default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare n uuid;
begin
  insert into public.notifications (user_id, issue_id, title, url) values (p_user, p_issue, left(p_title, 200), p_url) returning id into n;
  -- The push says less than the inbox when the title holds a name.
  insert into private.jobs (kind, payload) values ('push', jsonb_build_object(
    'notification_id', n, 'user_id', p_user, 'title', coalesce(p_push_title, p_title), 'url', p_url));
end $$;

-- Never tells the person who acted, or anyone who may not open the issue.
create function private.tell_about(i public.issues, p_to uuid[], p_actor uuid, p_what text) returns void
language plpgsql security definer set search_path = ''
as $$
declare person uuid;
begin
  for person in select distinct u from unnest(p_to) u where u is not null and u is distinct from p_actor loop
    if private.can_view_as(person, i) then
      perform private.tell(person,
        case when i.visibility = 'sensitive' then 'You have an update' else private.issue_code(i) || ': ' || p_what end,
        '/i/' || i.id, i.id);
    end if;
  end loop;
end $$;

-- Locks the issue, then answers "not found" unless the caller may see it.
create function private.lock_issue(p_issue uuid) returns public.issues
language plpgsql security definer set search_path = ''
as $$
declare i public.issues;
begin
  perform private.me();
  select * into i from public.issues where id = p_issue for no key update;
  if not found or not private.can_view(i) then raise exception 'NOT_FOUND'; end if;
  return i;
end $$;

create function private.my_label(i public.issues) returns text
language sql stable security definer set search_path = ''
as $$
  select case when private.reporter_of(i.id) = auth.uid() then 'reporter'
    else (select role::text from public.memberships where community_id = i.community_id and user_id = auth.uid()) end
$$;

create function private.clean_reason(p text, p_max integer default 1000) returns text
language plpgsql immutable set search_path = ''
as $$
begin
  p := nullif(btrim(p, E' \t\r\n'), '');
  if char_length(p) > p_max then raise exception 'INVALID_INPUT' using detail = 'reason'; end if;
  return p;
end $$;

create function private.can_be_assigned(i public.issues, p_person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.memberships m
    where m.community_id = i.community_id and m.user_id = p_person and m.status = 'active' and m.role not in ('resident', 'guard')
      and (i.visibility <> 'sensitive' or m.handles_sensitive and not exists (
        select 1 from public.issue_exclusions x where x.issue_id = i.id and x.user_id = p_person)))
$$;

-- Used by assign_issue, automatic assignment and handovers. Work under way stays under way.
create function private.give_to(i public.issues, p_person uuid, p_actor uuid, p_label text) returns public.issues
language plpgsql security definer set search_path = ''
as $$
declare was public.issue_status := i.status;
begin
  update public.issues set
    assignee_id = p_person,
    status = case when was in ('submitted', 'acknowledged', 'reopened') then 'assigned' else was end,
    -- The system handing it out is not a person answering.
    acknowledged_at = case when p_actor is null then acknowledged_at else coalesce(acknowledged_at, private.clock()) end
  where id = i.id returning * into i;
  perform private.log_event(i, 'assigned', p_actor, p_label, was, i.status, null, jsonb_build_object('assignee', p_person));
  perform private.tell_about(i, array[p_person], p_actor, 'you have a new job');
  perform private.tell_about(i, array_remove(array[private.reporter_of(i.id)], p_person), p_actor, 'someone is on it');
  return i;
end $$;
