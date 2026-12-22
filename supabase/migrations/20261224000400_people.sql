-- Document 04, section 6: communities, invites and members.

create function public.create_community(p_name text, p_slug text, p_type public.community_type, p_prefix text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare c public.communities;
begin
  perform private.me();
  begin
    insert into public.communities (name, slug, type, prefix, is_demo)
    values (btrim(p_name), p_slug, p_type, p_prefix, private.building_demo()) returning * into c;
  exception
    when unique_violation then raise exception 'SLUG_TAKEN' using detail = 'slug';
    when check_violation or not_null_violation then raise exception 'INVALID_INPUT';
  end;
  insert into private.ledger_salts (community_id) values (c.id);
  insert into public.sla_policies (community_id, priority, ack_minutes, resolve_minutes) values
    (c.id, 'critical', 15, 240), (c.id, 'high', 120, 1440), (c.id, 'medium', 480, 4320), (c.id, 'low', 1440, 10080);
  insert into public.categories (community_id, key, name, icon, default_priority, is_sensitive, sort_order)
  select c.id, v.key, v.name, v.icon, v.priority::public.issue_priority, v.key = 'conduct', v.position
  from (values
    (1, 'plumbing', 'Plumbing', 'droplets', 'high', null),
    (2, 'electrical', 'Electrical', 'zap', 'high', null),
    (3, 'lift', 'Lift', 'arrow-up-down', 'critical', null),
    (4, 'security', 'Security', 'shield', 'high', null),
    (5, 'cleaning', 'Cleaning', 'sparkles', 'medium', null),
    (6, 'internet', 'Internet', 'wifi', 'medium', null),
    (7, 'noise', 'Noise', 'volume-2', 'low', null),
    (8, 'parking', 'Parking', 'square-parking', 'low', 'gated_community'),
    (9, 'mess', 'Mess', 'utensils', 'high', 'hostel'),
    (10, 'furniture', 'Furniture', 'armchair', 'medium', 'hostel'),
    (11, 'other', 'Other', 'circle-help', 'medium', null),
    (12, 'conduct', 'Conduct', 'hand-heart', 'critical', null)
  ) as v (position, key, name, icon, priority, only_in)
  where v.only_in is null or v.only_in = p_type::text;
  insert into public.memberships (community_id, user_id, role, status, handles_sensitive, joined_at)
  values (c.id, auth.uid(), 'admin', 'active', true, private.clock());
  perform private.audit(c.id, auth.uid(), 'created_community');
  return jsonb_build_object('id', c.id, 'slug', c.slug);
end $$;

-- Admins act on everyone. Managers act on residents. Nobody else acts on people.
create function private.require_people_rights(p_community uuid, p_role public.member_role) returns public.memberships
language plpgsql stable security definer set search_path = ''
as $$
declare me public.memberships := private.my_membership(p_community);
begin
  if not (me.role = 'admin' or (me.role = 'manager' and p_role = 'resident')) then raise exception 'FORBIDDEN'; end if;
  return me;
end $$;

create function private.check_home(p_community uuid, p_location uuid, p_residency public.residency_type, p_required boolean) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_location is null and p_required then raise exception 'INVALID_INPUT' using detail = 'location_id'; end if;
  if p_residency is null and p_required then raise exception 'INVALID_INPUT' using detail = 'residency'; end if;
  if p_location is not null and not exists (
    select 1 from public.locations where id = p_location and community_id = p_community and kind = 'unit') then
    raise exception 'INVALID_INPUT' using detail = 'location_id';
  end if;
  if p_residency is not null
    and (p_residency = 'student') <> ((select type from public.communities where id = p_community) = 'hostel') then
    raise exception 'INVALID_INPUT' using detail = 'residency';
  end if;
end $$;

create function private.check_work(p_community uuid, p_categories uuid[]) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if exists (select 1 from unnest(p_categories) k where not exists (
    select 1 from public.categories c where c.id = k and c.community_id = p_community and not c.is_sensitive)) then
    raise exception 'INVALID_INPUT' using detail = 'category_ids';
  end if;
end $$;

create function public.create_invite(p_community uuid, p_kind text default 'personal', p_role public.member_role default 'resident',
  p_location uuid default null, p_residency public.residency_type default null, p_invitee_name text default null,
  p_lives_here boolean default true, p_stay_ends_on date default null, p_category_ids uuid[] default '{}',
  p_auto_approve boolean default true, p_max_uses integer default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  code text := private.new_invite_code();
  v public.invites;
begin
  perform private.require_people_rights(p_community, p_role);
  if p_kind is null or p_kind not in ('personal', 'poster') then raise exception 'INVALID_INPUT' using detail = 'kind'; end if;
  if p_role = 'guard' and (select type from public.communities where id = p_community) <> 'gated_community' then
    raise exception 'NOT_AVAILABLE';
  end if;
  if p_kind = 'poster' then
    if p_role <> 'resident' then raise exception 'INVALID_INPUT' using detail = 'role'; end if;
    if p_location is not null and not exists (
      select 1 from public.locations where id = p_location and community_id = p_community and kind = 'block') then
      raise exception 'INVALID_INPUT' using detail = 'location_id';
    end if;
  else
    perform private.check_home(p_community, p_location, p_residency, p_role = 'resident');
  end if;
  if p_role <> 'staff' and cardinality(p_category_ids) > 0 then raise exception 'INVALID_INPUT' using detail = 'category_ids'; end if;
  perform private.check_work(p_community, p_category_ids);

  begin
    insert into public.invites (community_id, kind, role, location_id, invitee_name, residency, lives_here, stay_ends_on, category_ids,
      code_hash, auto_approve, max_uses, expires_at, created_by)
    values (p_community, p_kind, p_role, p_location,
      case when p_kind = 'personal' then nullif(btrim(p_invitee_name), '') end,
      case when p_kind = 'personal' then p_residency end, coalesce(p_lives_here, true), p_stay_ends_on, coalesce(p_category_ids, '{}'),
      private.invite_hash(code), p_kind = 'personal' and coalesce(p_auto_approve, true),
      case when p_kind = 'poster' then coalesce(p_max_uses, 500) else 1 end,
      private.clock() + case when p_kind = 'poster' then interval '90 days' else interval '14 days' end, auth.uid())
    returning * into v;
  exception when check_violation then raise exception 'INVALID_INPUT';
  end;
  perform private.audit(p_community, v.id, 'invited');
  return jsonb_build_object('id', v.id, 'code', code, 'expires_at', v.expires_at);
end $$;

create function public.import_invites(p_community uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r jsonb; position bigint; code text; answer jsonb := '[]';
begin
  perform private.require_people_rights(p_community, 'resident');
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 then
    raise exception 'INVALID_INPUT' using detail = 'rows';
  end if;
  for r, position in select * from jsonb_array_elements(p_rows) with ordinality loop
    code := private.new_invite_code();
    begin
      perform private.check_home(p_community, (r ->> 'location_id')::uuid, (r ->> 'residency')::public.residency_type, true);
      insert into public.invites (community_id, kind, location_id, invitee_name, residency, lives_here, stay_ends_on, code_hash, expires_at, created_by)
      values (p_community, 'import', (r ->> 'location_id')::uuid, nullif(btrim(r ->> 'name'), ''), (r ->> 'residency')::public.residency_type,
        coalesce((r ->> 'lives_here')::boolean, true), (r ->> 'stay_ends_on')::date, private.invite_hash(code),
        private.clock() + interval '14 days', auth.uid());
    -- One bad row refuses the whole list, and says which row it was.
    exception when others then raise exception 'INVALID_INPUT' using detail = 'row ' || position;
    end;
    answer := answer || jsonb_build_object('row', position, 'name', r ->> 'name', 'code', code);
  end loop;
  perform private.audit(p_community, auth.uid(), 'imported_' || jsonb_array_length(p_rows));
  return answer;
end $$;

create function public.revoke_invite(p_invite uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v public.invites;
begin
  perform private.me();
  select * into v from public.invites where id = p_invite for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform private.require_people_rights(v.community_id, v.role);
  update public.invites set revoked_at = coalesce(revoked_at, private.clock()), invitee_name = null where id = v.id;
  perform private.audit(v.community_id, v.id, 'revoked_invite');
  return '{"ok": true}';
end $$;

-- Every answer is a normal result. An error would undo the count of tries.
create function public.redeem_invite(p_code text, p_unit uuid default null, p_residency public.residency_type default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.invites; c public.communities; m public.memberships;
  home uuid; kind_of_stay public.residency_type; new_status public.member_status; person text;
begin
  if not private.use_limit('invite:' || private.me(), 10, interval '1 hour') then
    return '{"ok": false, "code": "RATE_LIMITED"}';
  end if;
  select * into v from public.invites where code_hash = private.invite_hash(coalesce(p_code, '')) for update;
  if not found or v.revoked_at is not null or v.expires_at <= private.clock() or v.used_count >= v.max_uses then
    return '{"ok": false, "code": "INVALID_CODE"}';
  end if;
  select * into c from public.communities where id = v.community_id;
  if c.archived_at is not null then return '{"ok": false, "code": "INVALID_CODE"}'; end if;

  select * into m from public.memberships where community_id = v.community_id and user_id = auth.uid() for update;
  if m.status in ('active', 'pending', 'suspended') then return '{"ok": false, "code": "ALREADY_MEMBER"}'; end if;

  if v.kind = 'poster' then
    home := p_unit;
    kind_of_stay := p_residency;
    if home is null or kind_of_stay is null or (kind_of_stay = 'student') <> (c.type = 'hostel') or not exists (
      with recursive inside as (
        select id, kind from public.locations
        where community_id = v.community_id and (id = v.location_id or (v.location_id is null and parent_id is null))
        union all
        select l.id, l.kind from public.locations l join inside on l.parent_id = inside.id)
      select 1 from inside where id = home and kind = 'unit') then
      return '{"ok": false, "code": "INVALID_INPUT"}';
    end if;
  else
    home := v.location_id;
    kind_of_stay := v.residency;
  end if;

  new_status := case when v.auto_approve then 'active' else 'pending' end;
  insert into public.memberships as old (community_id, user_id, role, status, location_id, residency, lives_here, stay_ends_on, invite_id, joined_at)
  values (v.community_id, auth.uid(), v.role, new_status, home, kind_of_stay, v.lives_here, v.stay_ends_on, v.id,
    case when v.auto_approve then private.clock() end)
  on conflict (community_id, user_id) do update set
    role = excluded.role, status = excluded.status, location_id = excluded.location_id, residency = excluded.residency,
    lives_here = excluded.lives_here, stay_ends_on = excluded.stay_ends_on, invite_id = excluded.invite_id,
    joined_at = excluded.joined_at, approved_by = null, left_at = null, decline_reason = null, handles_sensitive = false
  returning * into m;
  delete from public.staff_categories where membership_id = m.id;
  insert into public.staff_categories (membership_id, category_id)
  select m.id, k from unnest(v.category_ids) k where v.role = 'staff' and exists (select 1 from public.categories where id = k);
  update public.invites set used_count = used_count + 1, invitee_name = null where id = v.id;
  perform private.audit(v.community_id, auth.uid(), case when v.auto_approve then 'joined' else 'asked_to_join' end);

  if new_status = 'pending' then
    select full_name into person from public.profiles where id = auth.uid();
    perform private.tell(u, person || ' asks to join as ' || coalesce(m.residency::text, m.role::text) || coalesce(', ' || private.place_label(home), ''),
      '/c/' || c.slug || '/settings/people', null, 'Someone asks to join')
    from unnest(private.people(v.community_id, 'manager', 'admin')) u;
  end if;
  return jsonb_build_object('ok', true, 'status', new_status, 'community', c.name, 'slug', c.slug);
end $$;

create function private.lock_member(p_member uuid) returns public.memberships
language plpgsql security definer set search_path = ''
as $$
declare m public.memberships;
begin
  perform private.me();
  select * into m from public.memberships where id = p_member;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform private.my_membership(m.community_id);
  -- One change of people at a time in a community, so two admins cannot remove each other at once.
  perform 1 from public.communities where id = m.community_id for no key update;
  select * into m from public.memberships where id = p_member for update;
  return m;
end $$;

create function private.is_last_admin(m public.memberships) returns boolean
language sql stable security definer set search_path = ''
as $$
  select m.role = 'admin' and m.status = 'active' and not exists (
    select 1 from public.memberships o where o.community_id = m.community_id and o.role = 'admin' and o.status = 'active' and o.id <> m.id)
$$;

create function private.has_open_jobs(m public.memberships) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.issues where community_id = m.community_id and assignee_id = m.user_id and private.is_open(status)) $$;

create function private.cancel_passes(m public.memberships) returns void
language sql security definer set search_path = ''
as $$
  update public.guest_passes set cancelled_at = private.clock()
  where community_id = m.community_id and host_id = m.user_id and cancelled_at is null and valid_until > private.clock()
$$;

create function public.decide_request(p_member uuid, p_approve boolean, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare m public.memberships := private.lock_member(p_member); c public.communities;
begin
  perform private.require_people_rights(m.community_id, m.role);
  if m.status <> 'pending' then raise exception 'ILLEGAL_TRANSITION'; end if;
  p_reason := private.clean_reason(p_reason);
  if p_approve is null then raise exception 'INVALID_INPUT' using detail = 'approve'; end if;
  if not p_approve and p_reason is null then raise exception 'NOTE_REQUIRED'; end if;
  select * into c from public.communities where id = m.community_id;
  if p_approve then
    update public.memberships set status = 'active', approved_by = auth.uid(), joined_at = private.clock() where id = m.id;
    perform private.tell(m.user_id, 'Welcome to ' || c.name, '/c/' || c.slug);
  else
    update public.memberships set status = 'declined', approved_by = auth.uid(), decline_reason = p_reason where id = m.id;
    delete from public.staff_categories where membership_id = m.id;
    perform private.tell(m.user_id, c.name || ' did not approve your request', '/join');
  end if;
  perform private.audit(m.community_id, m.user_id, case when p_approve then 'approved' else 'declined' end, p_reason);
  return jsonb_build_object('status', case when p_approve then 'active' else 'declined' end);
end $$;

create function public.update_member(p_member uuid, p_changes jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  m public.memberships := private.lock_member(p_member);
  n public.memberships := m;
  me public.memberships;
  work uuid[];
begin
  me := private.require_people_rights(m.community_id, m.role);
  if jsonb_typeof(p_changes) is distinct from 'object' or exists (select 1 from jsonb_object_keys(p_changes) k where k not in
    ('role', 'location_id', 'residency', 'lives_here', 'stay_ends_on', 'status', 'handles_sensitive', 'category_ids')) then
    raise exception 'INVALID_INPUT';
  end if;
  if me.role <> 'admin' and p_changes ?| array['role', 'handles_sensitive', 'category_ids'] then raise exception 'FORBIDDEN'; end if;
  if m.status not in ('active', 'suspended') then raise exception 'ILLEGAL_TRANSITION'; end if;
  begin
    n := jsonb_populate_record(m, p_changes - 'category_ids');
    if p_changes ? 'category_ids' then
      work := array(select x::uuid from jsonb_array_elements_text(p_changes -> 'category_ids') x);
    end if;
  exception when others then raise exception 'INVALID_INPUT';
  end;
  if n.status not in ('active', 'suspended') or n.role is null or n.lives_here is null or n.handles_sensitive is null then
    raise exception 'INVALID_INPUT';
  end if;
  if n.role = 'guard' and (select type from public.communities where id = m.community_id) <> 'gated_community' then
    raise exception 'NOT_AVAILABLE';
  end if;
  if private.is_last_admin(m) and (n.role <> 'admin' or n.status <> 'active') then raise exception 'LAST_ADMIN'; end if;
  if n.role in ('resident', 'guard') and n.role <> m.role and private.has_open_jobs(m) then raise exception 'HAS_OPEN_JOBS'; end if;
  perform private.check_home(m.community_id, n.location_id, n.residency, n.role = 'resident');
  if work is not null then
    if n.role <> 'staff' and cardinality(work) > 0 then raise exception 'INVALID_INPUT' using detail = 'category_ids'; end if;
    perform private.check_work(m.community_id, work);
  end if;
  if n.role not in ('manager', 'committee', 'admin') or n.status <> 'active' then
    if n.handles_sensitive and not m.handles_sensitive then raise exception 'INVALID_INPUT' using detail = 'handles_sensitive'; end if;
    n.handles_sensitive := false;
  end if;

  update public.memberships set role = n.role, location_id = n.location_id, residency = n.residency, lives_here = n.lives_here,
    stay_ends_on = n.stay_ends_on, status = n.status, handles_sensitive = n.handles_sensitive where id = m.id;
  if n.role <> 'staff' or work is not null then delete from public.staff_categories where membership_id = m.id; end if;
  if work is not null then
    insert into public.staff_categories (membership_id, category_id) select distinct m.id, k from unnest(work) k;
  end if;
  if n.role in ('resident', 'guard') or n.status <> 'active' then
    update public.categories set default_assignee_id = null where community_id = m.community_id and default_assignee_id = m.user_id;
  end if;
  if n.location_id is distinct from m.location_id or not n.lives_here then perform private.cancel_passes(m); end if;
  perform private.audit(m.community_id, m.user_id, 'changed_' || (select string_agg(k, '_' order by k) from jsonb_object_keys(p_changes) k));
  return '{"ok": true}';
end $$;

create function public.end_membership(p_member uuid, p_reason text, p_hand_over_to uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  m public.memberships := private.lock_member(p_member);
  me public.memberships; heir public.memberships; i public.issues;
begin
  me := private.require_people_rights(m.community_id, m.role);
  if m.status not in ('active', 'suspended') then raise exception 'ILLEGAL_TRANSITION'; end if;
  p_reason := private.clean_reason(p_reason);
  if p_reason is null then raise exception 'NOTE_REQUIRED'; end if;
  if private.is_last_admin(m) then raise exception 'LAST_ADMIN'; end if;

  if private.has_open_jobs(m) then
    if p_hand_over_to is null then raise exception 'HAS_OPEN_JOBS'; end if;
    select * into heir from public.memberships
    where id = p_hand_over_to and community_id = m.community_id and id <> m.id and status = 'active' and role not in ('resident', 'guard') for share;
    if not found then raise exception 'INVALID_INPUT' using detail = 'hand_over_to'; end if;
    for i in select * from public.issues where community_id = m.community_id and assignee_id = m.user_id and private.is_open(status)
      order by id for no key update loop
      -- Say nothing about why: the person asking may not know this issue exists.
      if not private.can_be_assigned(i, heir.user_id) then raise exception 'HANDOVER_REFUSED'; end if;
      perform private.give_to(i, heir.user_id, auth.uid(), me.role::text);
    end loop;
  end if;

  update public.categories set default_assignee_id = null where community_id = m.community_id and default_assignee_id = m.user_id;
  delete from public.staff_categories where membership_id = m.id;
  perform private.cancel_passes(m);
  update public.memberships set status = 'left', left_at = private.clock(), handles_sensitive = false where id = m.id;
  perform private.audit(m.community_id, m.user_id, 'ended', p_reason);
  return '{"ok": true}';
end $$;
