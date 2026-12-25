-- What the Phase 4 screens need. A screen now says what it was looking at: {"status", "assignee_id", "priority"}.
-- If someone changed the issue since, the change is refused, and the screen loads the newest version.

-- The three functions keep their rules, out of the API's reach. New ones with the same names stand in front.
alter function public.transition_issue(uuid, public.issue_status, text) set schema private;
alter function public.assign_issue(uuid, uuid) set schema private;
alter function public.set_priority(uuid, public.issue_priority, text) set schema private;

-- Takes the lock first, so the answer still holds when the change is made. Hidden issues answer NOT_FOUND as always.
create function private.check_seen(p_issue uuid, p_seen jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare i public.issues := private.lock_issue(p_issue);
begin
  if p_seen is not null and not jsonb_build_object('status', i.status, 'assignee_id', i.assignee_id, 'priority', i.priority) @> p_seen then
    raise exception 'ILLEGAL_TRANSITION' using detail = 'changed';
  end if;
end $$;

create function public.transition_issue(p_issue uuid, p_to public.issue_status, p_note text default null, p_seen jsonb default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_seen(p_issue, p_seen);
  return private.transition_issue(p_issue, p_to, p_note);
end $$;

create function public.assign_issue(p_issue uuid, p_person uuid, p_seen jsonb default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.can_manage(private.lock_issue(p_issue)) then raise exception 'FORBIDDEN'; end if;
  perform private.check_seen(p_issue, p_seen);
  return private.assign_issue(p_issue, p_person);
end $$;

create function public.set_priority(p_issue uuid, p_priority public.issue_priority, p_reason text, p_seen jsonb default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.can_manage(private.lock_issue(p_issue)) then raise exception 'FORBIDDEN'; end if;
  perform private.check_seen(p_issue, p_seen);
  return private.set_priority(p_issue, p_priority, p_reason);
end $$;

revoke all on function private.check_seen(uuid, jsonb), private.transition_issue(uuid, public.issue_status, text), private.assign_issue(uuid, uuid),
  private.set_priority(uuid, public.issue_priority, text), public.transition_issue(uuid, public.issue_status, text, jsonb),
  public.assign_issue(uuid, uuid, jsonb), public.set_priority(uuid, public.issue_priority, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.transition_issue(uuid, public.issue_status, text, jsonb), public.assign_issue(uuid, uuid, jsonb),
  public.set_priority(uuid, public.issue_priority, text, jsonb) to authenticated;
