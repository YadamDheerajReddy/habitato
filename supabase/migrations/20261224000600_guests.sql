-- Document 04, section 6: guest passes. Gated communities only, checked first in every function.

create function private.require_gated(p_community uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select type from public.communities where id = p_community) <> 'gated_community' then raise exception 'NOT_AVAILABLE'; end if;
end $$;

create function private.pass_state(p public.guest_passes) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when p.cancelled_at is not null or not exists (
      select 1 from public.memberships m where m.community_id = p.community_id and m.user_id = p.host_id and m.status = 'active') then 'cancelled'
    when p.entries_used >= p.max_entries then 'used'
    when private.clock() > p.valid_until then 'expired'
    when private.clock() < p.valid_from - interval '30 minutes' then 'early'
    else 'live' end
$$;

create function public.create_guest_pass(p_community uuid, p_guest_name text, p_valid_from timestamptz, p_valid_until timestamptz,
  p_party_size integer default 1, p_vehicle_number text default null, p_max_entries integer default 1) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare me public.memberships := private.my_membership(p_community); g public.guest_passes; s private.guest_secrets;
begin
  perform private.require_gated(p_community);
  if me.location_id is null or not me.lives_here then raise exception 'FORBIDDEN'; end if;
  if not private.use_limit('pass:' || me.user_id, 20, interval '1 day') then raise exception 'RATE_LIMITED'; end if;
  if p_valid_from is null or p_valid_until is null or p_valid_until <= private.clock() or p_valid_from > private.clock() + interval '30 days' then
    raise exception 'INVALID_INPUT' using detail = 'valid_from';
  end if;
  perform 1 from public.communities where id = p_community for no key update;
  begin
    insert into public.guest_passes (community_id, host_id, location_id, guest_name, party_size, vehicle_number, valid_from, valid_until, max_entries)
    values (p_community, me.user_id, me.location_id, btrim(p_guest_name), p_party_size, nullif(btrim(p_vehicle_number), ''), p_valid_from, p_valid_until, p_max_entries)
    returning * into g;
  exception when check_violation or not_null_violation or numeric_value_out_of_range then raise exception 'INVALID_INPUT';
  end;
  s.pass_id := g.id;
  s.token := encode(private.secret_bytes(), 'hex');
  loop
    s.code := lpad(((('x' || encode(substr(private.secret_bytes(), 1, 7), 'hex'))::bit(56)::bigint) % 1000000)::text, 6, '0');
    exit when not exists (
      select 1 from private.guest_secrets o join public.guest_passes p on p.id = o.pass_id
      where o.code = s.code and p.community_id = p_community and p.cancelled_at is null
        and p.valid_until > private.clock() and p.entries_used < p.max_entries);
  end loop;
  insert into private.guest_secrets values (s.*);
  return jsonb_build_object('id', g.id, 'token', s.token, 'code', s.code);
end $$;

-- The pass, for a member of its community. Outsiders get "not found".
create function private.pass_here(p_pass uuid, out g public.guest_passes, out me public.memberships)
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.me();
  select * into g from public.guest_passes where id = p_pass for no key update;
  if not found then raise exception 'NOT_FOUND'; end if;
  me := private.my_membership(g.community_id);
  perform private.require_gated(g.community_id);
end $$;

create function public.get_my_pass(p_pass uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare r record := private.pass_here(p_pass);
begin
  if (r.g).host_id <> (r.me).user_id then raise exception 'NOT_FOUND'; end if;
  return (select jsonb_build_object('id', s.pass_id, 'token', s.token, 'code', s.code, 'state', private.pass_state(r.g))
    from private.guest_secrets s where s.pass_id = p_pass);
end $$;

create function public.cancel_guest_pass(p_pass uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare r record := private.pass_here(p_pass);
begin
  if (r.g).host_id <> (r.me).user_id and (r.me).role not in ('manager', 'admin') then raise exception 'NOT_FOUND'; end if;
  update public.guest_passes set cancelled_at = coalesce(cancelled_at, private.clock()) where id = p_pass;
  return '{"ok": true}';
end $$;

-- What the guest's phone shows. Never the flat, never the host.
create function public.guest_pass_view(p_token text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('community', c.name, 'timezone', c.timezone, 'guest_name', p.guest_name, 'party_size', p.party_size,
    'valid_from', p.valid_from, 'valid_until', p.valid_until, 'state', x.state,
    'code', case when x.state in ('live', 'early') then s.code end)
  from private.guest_secrets s
  join public.guest_passes p on p.id = s.pass_id
  join public.communities c on c.id = p.community_id and c.type = 'gated_community'
  cross join lateral (select private.pass_state(p) as state) x
  where s.token = p_token
$$;

create function public.check_guest_pass(p_community uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  me public.memberships := private.my_membership(p_community);
  tries private.rate_limits; g public.guest_passes; t timestamptz := private.clock(); k text := 'gate:' || me.user_id;
begin
  perform private.require_gated(p_community);
  if me.role not in ('guard', 'manager', 'admin') then raise exception 'FORBIDDEN'; end if;
  insert into private.rate_limits (key, window_start, hits) values (k, t, 0) on conflict (key) do nothing;
  select * into tries from private.rate_limits where key = k for update;
  if tries.window_start not between t - interval '5 minutes' and t then tries.hits := 0; tries.window_start := t; end if;
  if tries.hits >= 10 then return '{"state": "wait"}'; end if;

  select p.* into g from private.guest_secrets s join public.guest_passes p on p.id = s.pass_id
  where p.community_id = p_community and (s.code = p_code or s.token = p_code)
  order by p.valid_until > t desc, p.cancelled_at is null desc, p.entries_used < p.max_entries desc, p.created_at desc limit 1;
  if not found then
    -- A normal answer, not an error: an error would undo this count. The tenth wrong code starts the wait.
    update private.rate_limits set hits = tries.hits + 1, window_start = case when tries.hits = 9 then t else tries.window_start end where key = k;
    return '{"state": "invalid"}';
  end if;
  return jsonb_build_object('state', private.pass_state(g), 'pass_id', g.id, 'guest_name', g.guest_name, 'party_size', g.party_size,
    'vehicle_number', g.vehicle_number, 'valid_from', g.valid_from, 'valid_until', g.valid_until,
    'host_name', (select full_name from public.profiles where id = g.host_id), 'flat', private.place_label(g.location_id),
    'last_entry_at', (select max(created_at) from public.gate_entries where pass_id = g.id and result = 'admitted'));
end $$;

create function private.require_gate_duty(p_community uuid, p_role public.member_role, p_gate uuid) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare gate_name text;
begin
  if p_role not in ('guard', 'manager', 'admin') then raise exception 'FORBIDDEN'; end if;
  select name into gate_name from public.locations where id = p_gate and community_id = p_community and is_gate;
  if not found then raise exception 'INVALID_INPUT' using detail = 'gate'; end if;
  return gate_name;
end $$;

create function private.tell_host(g public.guest_passes, p_title text, p_push text) returns void
language sql security definer set search_path = ''
as $$
  select private.tell(g.host_id, p_title, '/c/' || c.slug || '/guests?pass=' || g.id, null, p_push)
  from public.communities c where c.id = g.community_id and g.host_id is distinct from auth.uid()
$$;

create function public.admit_guest(p_pass uuid, p_gate uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare r record := private.pass_here(p_pass); gate_name text; state text;
begin
  gate_name := private.require_gate_duty((r.g).community_id, (r.me).role, p_gate);
  state := private.pass_state(r.g);
  if state <> 'live' then return jsonb_build_object('admitted', false, 'state', state); end if;
  update public.guest_passes set entries_used = entries_used + 1 where id = p_pass;
  insert into public.gate_entries (pass_id, community_id, gate_id, guard_id, result)
  values (p_pass, (r.g).community_id, p_gate, auth.uid(), 'admitted');
  perform private.tell_host(r.g, (r.g).guest_name || ' has arrived at ' || gate_name, 'Your guest has arrived');
  return jsonb_build_object('admitted', true, 'state', state);
end $$;

create function public.refuse_guest(p_pass uuid, p_gate uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare r record := private.pass_here(p_pass); gate_name text;
begin
  gate_name := private.require_gate_duty((r.g).community_id, (r.me).role, p_gate);
  p_reason := private.clean_reason(p_reason, 300);
  if p_reason is null then raise exception 'NOTE_REQUIRED'; end if;
  insert into public.gate_entries (pass_id, community_id, gate_id, guard_id, result, reason)
  values (p_pass, (r.g).community_id, p_gate, auth.uid(), 'refused', p_reason);
  perform private.tell_host(r.g, (r.g).guest_name || ' was not let in at ' || gate_name, 'Your guest was not let in');
  return '{"ok": true}';
end $$;
