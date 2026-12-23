-- What the Phase 2 screens need. Recorded in docs/CHANGES.md.

-- Join shows the community, the role and the flat before anyone agrees (document 05, S-03).
-- Refusals are normal results, so the count of tries survives.
create function public.preview_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v public.invites; c public.communities; mine public.member_status;
begin
  if not private.use_limit('look:' || private.me(), 30, interval '1 hour') then
    return '{"ok": false, "code": "RATE_LIMITED"}';
  end if;
  select * into v from public.invites where code_hash = private.invite_hash(coalesce(p_code, ''));
  if found then select * into c from public.communities where id = v.community_id; end if;
  select status into mine from public.memberships where community_id = c.id and user_id = auth.uid();
  -- The person who has just used a personal link may open it again.
  if v.id is not null and c.archived_at is null and mine in ('active', 'pending', 'suspended') then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_MEMBER', 'slug', c.slug);
  end if;
  if v.id is null or c.archived_at is not null or v.revoked_at is not null or v.expires_at <= private.clock() or v.used_count >= v.max_uses then
    return '{"ok": false, "code": "INVALID_CODE"}';
  end if;
  return jsonb_build_object('ok', true, 'community', c.name, 'type', c.type, 'kind', v.kind, 'role', v.role, 'residency', v.residency,
    'place', private.place_label(v.location_id),
    'units', case when v.kind <> 'poster' then '[]'::jsonb else (
      with recursive inside as (
        select l.id, l.kind, l.name, l.name as block, null::text as floor, array[l.sort_order] as position from public.locations l
        where l.community_id = v.community_id and l.kind = 'block' and (l.id = v.location_id or v.location_id is null)
        union all
        select l.id, l.kind, l.name, i.block, case when l.kind = 'floor' then l.name else i.floor end, i.position || l.sort_order
        from public.locations l join inside i on l.parent_id = i.id)
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'floor', floor, 'block', block) order by position, name), '[]')
      from inside where kind = 'unit') end);
end $$;

-- Someone who left or was suspended cannot open the community, but should be told its name and why.
create function public.my_places() returns table (community_id uuid, member_id uuid, name text, slug text, type public.community_type,
  role public.member_role, status public.member_status, lives_here boolean, handles_sensitive boolean, place text, decline_reason text)
language sql stable security definer set search_path = ''
as $$
  select c.id, m.id, c.name, c.slug, c.type, m.role, m.status, m.lives_here and m.location_id is not null, m.handles_sensitive,
    private.place_label(m.location_id), m.decline_reason
  from public.memberships m join public.communities c on c.id = m.community_id
  where m.user_id = auth.uid() and c.archived_at is null
  order by m.status = 'active' desc, c.name
$$;

-- Makes each block with its floors and flats. Flats are numbered by floor: 401, 402.
create function private.make_blocks(p_community uuid, p_blocks jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare b jsonb; n bigint; floors integer; per_floor integer; block uuid; next_x integer; next_order integer; total integer;
begin
  if jsonb_typeof(p_blocks) is distinct from 'array' or jsonb_array_length(p_blocks) not between 1 and 30 then
    raise exception 'INVALID_INPUT' using detail = 'blocks';
  end if;
  select count(*) into total from public.locations where community_id = p_community and kind = 'unit';
  for b, n in select * from jsonb_array_elements(p_blocks) with ordinality loop
    begin
      floors := (b ->> 'floors')::integer;
      per_floor := (b ->> 'per_floor')::integer;
    exception when others then raise exception 'INVALID_INPUT' using detail = 'block ' || n;
    end;
    if floors is null or per_floor is null or floors not between 1 and 60 or per_floor not between 1 and 40 or nullif(btrim(b ->> 'name'), '') is null then
      raise exception 'INVALID_INPUT' using detail = 'block ' || n;
    end if;
    total := total + floors * per_floor;
    if total > 5000 then raise exception 'INVALID_INPUT' using detail = 'blocks'; end if;
    select coalesce(max((map_shape ->> 'x')::integer + (map_shape ->> 'w')::integer + 1), 0), coalesce(max(sort_order), 0) + 1 into next_x, next_order
    from public.locations where community_id = p_community and kind = 'block';
    begin
      insert into public.locations (community_id, kind, name, sort_order, map_shape) values (p_community, 'block', btrim(b ->> 'name'), next_order,
        jsonb_build_object('x', next_x, 'w', 4, 'floors', floors, 'columns', per_floor)) returning id into block;
    exception when unique_violation or check_violation then raise exception 'INVALID_INPUT' using detail = 'block ' || n;
    end;
    with f as (
      insert into public.locations (community_id, parent_id, kind, name, sort_order)
      select p_community, block, 'floor', 'Floor ' || g, g from generate_series(1, floors) g returning id, sort_order)
    insert into public.locations (community_id, parent_id, kind, name, sort_order)
    select p_community, f.id, 'unit', (f.sort_order * 100 + u)::text, u from f, generate_series(1, per_floor) u;
  end loop;
end $$;

create function public.set_up_community(p_name text, p_slug text, p_type public.community_type, p_prefix text, p_blocks jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare made jsonb;
begin
  made := public.create_community(p_name, p_slug, p_type, p_prefix);
  perform private.make_blocks((made ->> 'id')::uuid, p_blocks);
  return made;
end $$;

create function public.add_blocks(p_community uuid, p_blocks jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare me public.memberships := private.my_membership(p_community);
begin
  if me.role <> 'admin' then raise exception 'FORBIDDEN'; end if;
  perform 1 from public.communities where id = p_community for no key update;
  perform private.make_blocks(p_community, p_blocks);
  return '{"ok": true}';
end $$;

-- Takes everything inside with it, or nothing at all.
create function public.remove_place(p_location uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare home uuid; me public.memberships;
begin
  perform private.me();
  select community_id into home from public.locations where id = p_location;
  if not found then raise exception 'NOT_FOUND'; end if;
  me := private.my_membership(home);
  if me.role <> 'admin' then raise exception 'FORBIDDEN'; end if;
  begin
    with recursive inside as (
      select id from public.locations where id = p_location
      union all select l.id from public.locations l join inside on l.parent_id = inside.id)
    delete from public.locations where id in (select id from inside);
  exception when foreign_key_violation then raise exception 'PLACE_IN_USE';
  end;
  return '{"ok": true}';
end $$;

-- Profile photos: {person}/{random}.webp or .jpg, in a private bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 204800, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 204800, allowed_mime_types = array['image/webp', 'image/jpeg'];

create function private.photo_owner(p_path text) returns uuid
language sql immutable set search_path = ''
as $$ select case when p_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[A-Za-z0-9-]+\.(webp|jpg)$' then split_part(p_path, '/', 1)::uuid end $$;

create policy "photos are seen by neighbours" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (private.photo_owner(name) = (select auth.uid()) or private.shares_community(private.photo_owner(name))));
create policy "people add their own photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and private.photo_owner(name) = (select auth.uid()));
create policy "people remove their own photo" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and private.photo_owner(name) = (select auth.uid()));
alter table public.profiles add constraint own_photo check (avatar_path is null or private.photo_owner(avatar_path) = id);

-- The waiting page updates by itself. Row security still decides who hears what.
alter publication supabase_realtime add table public.memberships;

revoke all on function private.make_blocks(uuid, jsonb), private.photo_owner(text) from public, anon, authenticated, service_role;
revoke all on function public.preview_invite(text), public.my_places(), public.set_up_community(text, text, public.community_type, text, jsonb),
  public.add_blocks(uuid, jsonb), public.remove_place(uuid) from public, anon, authenticated, service_role;
grant execute on function private.photo_owner(text) to authenticated;
grant execute on function public.preview_invite(text), public.my_places(), public.set_up_community(text, text, public.community_type, text, jsonb),
  public.add_blocks(uuid, jsonb), public.remove_place(uuid) to authenticated;
