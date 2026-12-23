-- What the Phase 3 screens need: a safe address for each photo, JPEG beside WebP, and one list of issues.

-- iPhones cannot make WebP. Both types are redrawn in the browser, which drops the location.
alter table public.attachments drop constraint attachments_mime_check;
alter table public.attachments add constraint attachments_mime_check check (mime in ('image/webp', 'image/jpeg'));
update storage.buckets set allowed_mime_types = array['image/webp', 'image/jpeg'] where id = 'issue-photos';

-- Who may add a photo, and when. Asking for an address and recording the photo use the same rule.
create function private.check_photo_rights(i public.issues, p_kind public.attachment_kind) returns void
language plpgsql stable security definer set search_path = ''
as $$
declare works boolean := coalesce(i.assignee_id = auth.uid(), false) or private.can_manage(i);
begin
  if not (works or (private.reporter_of(i.id) = auth.uid() and p_kind in ('report', 'comment'))) then raise exception 'FORBIDDEN'; end if;
  if i.status in ('closed', 'declined', 'merged', 'withdrawn') then raise exception 'ILLEGAL_TRANSITION'; end if;
  if (select count(*) from public.attachments where issue_id = i.id) >= 10 then raise exception 'INVALID_INPUT' using detail = 'too_many'; end if;
end $$;

-- Two random addresses inside the issue: the photo and its thumbnail. The server signs exactly these.
create function public.start_upload(p_issue uuid, p_kind public.attachment_kind, p_extension text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues := private.lock_issue(p_issue); folder text;
begin
  if p_extension is null or p_extension not in ('webp', 'jpg') then raise exception 'INVALID_INPUT' using detail = 'extension'; end if;
  perform private.check_photo_rights(i, p_kind);
  if not private.use_limit('upload:' || auth.uid(), 40, interval '1 hour') then raise exception 'RATE_LIMITED'; end if;
  folder := i.community_id || '/' || i.id || '/';
  return jsonb_build_object('photo', folder || replace(gen_random_uuid()::text, '-', '') || '.' || p_extension,
    'thumb', folder || replace(gen_random_uuid()::text, '-', '') || '.' || p_extension);
end $$;

create or replace function public.add_attachment(p_issue uuid, p_kind public.attachment_kind, p_path text, p_thumb_path text, p_mime text,
  p_bytes integer, p_width integer, p_height integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  i public.issues := private.lock_issue(p_issue); a uuid;
  shape text := '^' || i.community_id || '/' || i.id || '/[A-Za-z0-9_-]{20,64}\.' || case p_mime when 'image/webp' then 'webp' when 'image/jpeg' then 'jpg' else '$^' end || '$';
begin
  -- The same photo again means the first answer was lost on the way.
  select t.id into a from public.attachments t join private.upload_audit u on u.attachment_id = t.id
  where t.issue_id = i.id and t.storage_path = p_path and u.user_id = auth.uid();
  if found then return jsonb_build_object('id', a); end if;
  perform private.check_photo_rights(i, p_kind);
  if p_path is null or p_thumb_path is null or p_path !~ shape or p_thumb_path !~ shape then raise exception 'INVALID_INPUT' using detail = 'path'; end if;
  begin
    insert into public.attachments (issue_id, kind, storage_path, thumb_path, mime, bytes, width, height)
    values (i.id, p_kind, p_path, p_thumb_path, p_mime, p_bytes, p_width, p_height) returning id into a;
  exception when check_violation or not_null_violation or unique_violation then raise exception 'INVALID_INPUT';
  end;
  insert into private.upload_audit (attachment_id, user_id) values (a, auth.uid());
  perform private.log_event(i, 'attachment_added', auth.uid(), private.my_label(i), null, null, null, jsonb_build_object('kind', p_kind));
  return jsonb_build_object('id', a);
end $$;

-- Runs as the person asking, so row security decides what is in the list. Sensitive reports live in the Safe Desk only.
create function public.list_issues(p_community uuid, p_state text default 'open', p_whose text default 'all', p_block uuid default null,
  p_category uuid default null, p_search text default null, p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 25)
returns table (id uuid, number integer, created_at timestamptz, title text, status public.issue_status, visibility public.issue_visibility,
  category_id uuid, place text, supporter_count integer, resolve_due_at timestamptz, late boolean)
language sql stable security invoker set search_path = ''
as $$
  with recursive inside as (
    select l.id from public.locations l where l.id = p_block and l.community_id = p_community
    union all
    select l.id from public.locations l join inside on l.parent_id = inside.id
  ), asked as (
    select '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' as words,
      substring(p_search from '^\s*(?:[A-Za-z]{2,5}\s*-\s*|#)?0*([1-9][0-9]{0,8})\s*$')::integer as number
  )
  select i.id, i.number, i.created_at, i.title, i.status, i.visibility, i.category_id, private.place_label(i.location_id), i.supporter_count, i.resolve_due_at,
    private.is_open(i.status) and i.status <> 'on_hold' and i.resolve_due_at < private.clock()
  from public.issues i cross join asked
  where i.community_id = p_community and i.visibility <> 'sensitive'
    and case p_state
      when 'open' then private.is_open(i.status)
      when 'late' then private.is_open(i.status) and i.status <> 'on_hold' and i.resolve_due_at < private.clock()
      when 'fixed' then i.status in ('resolved', 'closed')
      else true end
    and case p_whose
      when 'reported' then exists (select 1 from public.issue_reporters r where r.issue_id = i.id and r.reporter_id = (select auth.uid()))
      when 'supported' then exists (select 1 from public.issue_supporters s where s.issue_id = i.id and s.user_id = (select auth.uid()))
      else true end
    and (p_block is null or i.location_id in (select inside.id from inside))
    and (p_category is null or i.category_id = p_category)
    and (nullif(btrim(p_search), '') is null or i.title ilike asked.words or i.description ilike asked.words or i.number = asked.number)
    and (p_before is null or (i.created_at, i.id) < (p_before, p_before_id))
  order by i.created_at desc, i.id desc
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
$$;

revoke all on function private.check_photo_rights(public.issues, public.attachment_kind), public.start_upload(uuid, public.attachment_kind, text),
  public.list_issues(uuid, text, text, uuid, uuid, text, timestamptz, uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.start_upload(uuid, public.attachment_kind, text),
  public.list_issues(uuid, text, text, uuid, uuid, text, timestamptz, uuid, integer) to authenticated;
-- The list names places. The API cannot reach the private schema, so this opens nothing else.
grant execute on function private.place_label(uuid) to authenticated;
