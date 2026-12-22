-- Document 04, section 6: issues, the ledger and disclosure.

create function public.create_issue(p_community uuid, p_title text, p_description text, p_category uuid, p_client_id uuid,
  p_location uuid default null, p_priority public.issue_priority default null, p_visibility public.issue_visibility default 'community',
  p_anonymous boolean default false, p_exclude uuid[] default '{}', p_ai jsonb default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := private.me(); i public.issues; cat public.categories; due record; helper uuid; t timestamptz := private.clock();
begin
  perform private.my_membership(p_community);
  -- Also makes two copies of one offline report wait for each other.
  perform 1 from public.communities where id = p_community for no key update;
  if p_client_id is null then raise exception 'INVALID_INPUT' using detail = 'client_id'; end if;
  select * into i from public.issues where community_id = p_community and client_id = p_client_id;
  if found then
    if private.reporter_of(i.id) is distinct from me then raise exception 'INVALID_INPUT' using detail = 'client_id'; end if;
    return private.issue_answer(i);
  end if;
  if not private.use_limit('report:' || me, 8, interval '1 hour') then raise exception 'RATE_LIMITED'; end if;

  select * into cat from public.categories where id = p_category and community_id = p_community and is_active;
  if not found then raise exception 'INVALID_INPUT' using detail = 'category_id'; end if;
  if p_location is not null and not exists (select 1 from public.locations where id = p_location and community_id = p_community) then
    raise exception 'INVALID_INPUT' using detail = 'location_id';
  end if;

  i.visibility := case when cat.is_sensitive then 'sensitive' else coalesce(p_visibility, 'community') end;
  if i.visibility <> 'sensitive' and p_location is null then raise exception 'INVALID_INPUT' using detail = 'location_id'; end if;
  if i.visibility <> 'sensitive' and cardinality(p_exclude) > 0 then raise exception 'INVALID_INPUT' using detail = 'exclude'; end if;
  i.priority := case when cat.is_sensitive then cat.default_priority else coalesce(p_priority, cat.default_priority) end;
  if i.priority = 'critical' and cat.default_priority <> 'critical' then i.priority := 'high'; end if;

  if i.visibility = 'sensitive' then
    -- A gap in the ordinary numbers would tell everyone that a sensitive report was made.
    loop
      i.number := 100000 + floor(random() * 900000)::integer;
      exit when not exists (select 1 from public.issues where community_id = p_community and number = i.number);
    end loop;
  else
    update public.communities set issue_seq = issue_seq + 1 where id = p_community returning issue_seq into i.number;
  end if;
  select * into due from private.deadlines(p_community, i.priority, t);

  begin
    insert into public.issues (community_id, number, title, description, category_id, location_id, priority, visibility, is_anonymous,
      sla_started_at, ack_due_at, resolve_due_at, ai, client_id)
    values (p_community, i.number, btrim(p_title), coalesce(btrim(p_description), ''), cat.id, p_location, i.priority, i.visibility, coalesce(p_anonymous, false),
      t, due.ack_due, due.resolve_due, case when i.visibility <> 'sensitive' then p_ai end, p_client_id)
    returning * into i;
  exception when check_violation or not_null_violation then raise exception 'INVALID_INPUT';
  end;
  insert into public.issue_reporters (issue_id, reporter_id) values (i.id, me);
  insert into public.issue_exclusions (issue_id, user_id)
  select distinct i.id, m.user_id from public.memberships m
  where m.community_id = p_community and m.user_id = any (p_exclude) and m.user_id <> me;
  if i.visibility = 'sensitive' and cardinality(array_remove(private.managers_of(i), me)) = 0 then
    raise exception 'NO_HANDLER_LEFT';
  end if;
  perform private.log_event(i, 'created', me, 'reporter', null, 'submitted');

  if i.visibility <> 'sensitive' then
    insert into private.jobs (kind, payload) values ('embed', jsonb_build_object('issue_id', i.id));
    helper := cat.default_assignee_id;
    if helper is not null and private.can_be_assigned(i, helper) then i := private.give_to(i, helper, null, 'system'); end if;
  end if;
  perform private.tell_about(i, private.managers_of(i), me, 'new report');
  return private.issue_answer(i);
end $$;

create function private.issue_answer(i public.issues) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', i.id, 'number', i.number, 'code', private.issue_code(i), 'status', i.status,
    'assignee_id', i.assignee_id, 'ack_due_at', i.ack_due_at, 'resolve_due_at', i.resolve_due_at)
$$;

create function public.transition_issue(p_issue uuid, p_to public.issue_status, p_note text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  i public.issues := private.lock_issue(p_issue);
  me uuid := auth.uid(); t timestamptz := private.clock(); was public.issue_status := i.status;
  hats text[]; move public.status_transitions; due record; held interval; told uuid[];
begin
  hats := array_remove(array[
    case when private.reporter_of(i.id) = me then 'reporter' end,
    case when i.assignee_id = me then 'assignee' end,
    case when private.can_manage(i) then 'manager' end], null);
  select * into move from public.status_transitions
  where from_status = was and to_status = p_to and actor = any (hats)
  order by array_position(hats, actor) limit 1;
  if not found then raise exception 'ILLEGAL_TRANSITION'; end if;
  p_note := private.clean_reason(p_note);
  if move.needs_reason and p_note is null then raise exception 'NOTE_REQUIRED'; end if;

  if p_to = 'reopened' then
    if was = 'closed' and i.closed_at < t - interval '7 days' then raise exception 'ILLEGAL_TRANSITION'; end if;
    if was = 'declined' and exists (select 1 from public.issue_events
      where issue_id = i.id and from_status = 'declined' and to_status = 'reopened') then raise exception 'ILLEGAL_TRANSITION'; end if;
    select * into due from private.deadlines(i.community_id, i.priority, t);
    update public.issues set status = p_to, sla_started_at = t, ack_due_at = due.ack_due, resolve_due_at = due.resolve_due,
      acknowledged_at = null, resolved_at = null, closed_at = null, escalation_level = 0, reopen_count = reopen_count + 1
    where id = i.id returning * into i;
  else
    held := case when was = 'on_hold' then t - i.on_hold_since else interval '0' end;
    update public.issues set status = p_to,
      sla_started_at = sla_started_at + held, resolve_due_at = resolve_due_at + held,
      on_hold_since = case when p_to = 'on_hold' then t end,
      acknowledged_at = case when move.actor = 'reporter' then acknowledged_at else coalesce(acknowledged_at, t) end,
      resolved_at = case when p_to = 'resolved' then t else resolved_at end,
      closed_at = case when p_to = 'closed' then t else closed_at end
    where id = i.id returning * into i;
  end if;

  perform private.log_event(i, 'status_changed', me,
    case when move.actor = 'reporter' then 'reporter'
      else (select role::text from public.memberships where community_id = i.community_id and user_id = me) end, was, p_to, p_note);
  told := private.supporters_of(i.id) || private.reporter_of(i.id) || i.assignee_id;
  if p_to = 'reopened' then told := told || private.managers_of(i); end if;
  perform private.tell_about(i, told, me, case p_to
    when 'acknowledged' then 'the office has seen this' when 'in_progress' then 'work has started' when 'on_hold' then 'paused, with a reason'
    when 'resolved' then 'marked as fixed' when 'closed' then 'closed' when 'reopened' then 'opened again'
    when 'declined' then 'declined, with a reason' else 'withdrawn' end);
  return private.issue_answer(i);
end $$;

create function public.assign_issue(p_issue uuid, p_person uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues := private.lock_issue(p_issue);
begin
  if not private.can_manage(i) then raise exception 'FORBIDDEN'; end if;
  if not private.is_open(i.status) then raise exception 'ILLEGAL_TRANSITION'; end if;
  if p_person is null or not private.can_be_assigned(i, p_person) then raise exception 'INVALID_INPUT' using detail = 'person'; end if;
  if i.assignee_id = p_person and i.status not in ('submitted', 'acknowledged', 'reopened') then return private.issue_answer(i); end if;
  return private.issue_answer(private.give_to(i, p_person, auth.uid(),
    (select role::text from public.memberships where community_id = i.community_id and user_id = auth.uid())));
end $$;

create function public.set_priority(p_issue uuid, p_priority public.issue_priority, p_reason text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues := private.lock_issue(p_issue); was public.issue_priority := i.priority; due record;
begin
  if not private.can_manage(i) then raise exception 'FORBIDDEN'; end if;
  if not private.is_open(i.status) then raise exception 'ILLEGAL_TRANSITION'; end if;
  if p_priority is null then raise exception 'INVALID_INPUT' using detail = 'priority'; end if;
  p_reason := private.clean_reason(p_reason);
  if p_reason is null then raise exception 'NOTE_REQUIRED'; end if;
  if p_priority = was then return private.issue_answer(i); end if;
  select * into due from private.deadlines(i.community_id, p_priority, i.sla_started_at);
  update public.issues set priority = p_priority, ack_due_at = due.ack_due, resolve_due_at = due.resolve_due where id = i.id returning * into i;
  perform private.log_event(i, 'priority_changed', auth.uid(),
    (select role::text from public.memberships where community_id = i.community_id and user_id = auth.uid()),
    null, null, p_reason, jsonb_build_object('from', was, 'to', p_priority));
  return private.issue_answer(i);
end $$;

create function public.merge_issue(p_issue uuid, p_into uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues; target public.issues; label text; was public.issue_status; keeper uuid;
begin
  if p_issue = p_into then raise exception 'INVALID_INPUT' using detail = 'into'; end if;
  -- Always lock in the same order, so two merges cannot wait on each other.
  if p_issue < p_into then
    i := private.lock_issue(p_issue); target := private.lock_issue(p_into);
  else
    target := private.lock_issue(p_into); i := private.lock_issue(p_issue);
  end if;
  if not (private.can_manage(i) and private.can_manage(target)) then raise exception 'FORBIDDEN'; end if;
  if i.community_id <> target.community_id or i.visibility <> target.visibility or i.visibility = 'sensitive' then
    raise exception 'INVALID_INPUT' using detail = 'into';
  end if;
  if not (private.is_open(i.status) and private.is_open(target.status)) then raise exception 'ILLEGAL_TRANSITION'; end if;
  label := (select role::text from public.memberships where community_id = i.community_id and user_id = auth.uid());
  was := i.status;
  keeper := private.reporter_of(target.id);

  insert into public.issue_supporters (issue_id, user_id)
  select target.id, u from (select unnest(private.supporters_of(i.id) || private.reporter_of(i.id)) as u) s
  where u is not null and u is distinct from keeper on conflict do nothing;
  update public.issues set supporter_count = cardinality(private.supporters_of(target.id)) where id = target.id returning * into target;
  update public.issues set status = 'merged', merged_into_id = target.id, on_hold_since = null where id = i.id returning * into i;
  perform private.log_event(i, 'merged', auth.uid(), label, was, 'merged', null, jsonb_build_object('into', target.id));
  perform private.log_event(target, 'merged', auth.uid(), label, null, null, null, jsonb_build_object('from', i.id));
  perform private.tell_about(i, private.supporters_of(i.id) || private.reporter_of(i.id), auth.uid(), 'joined with ' || private.issue_code(target));
  return private.issue_answer(target);
end $$;

create function public.toggle_support(p_issue uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues := private.lock_issue(p_issue); on_now boolean;
begin
  if i.visibility <> 'community' or private.reporter_of(i.id) = auth.uid() then raise exception 'FORBIDDEN'; end if;
  if not private.is_open(i.status) then raise exception 'ILLEGAL_TRANSITION'; end if;
  delete from public.issue_supporters where issue_id = i.id and user_id = auth.uid();
  on_now := not found;
  if on_now then insert into public.issue_supporters (issue_id, user_id) values (i.id, auth.uid()); end if;
  update public.issues set supporter_count = cardinality(private.supporters_of(i.id)) where id = i.id returning * into i;
  return jsonb_build_object('supported', on_now, 'count', i.supporter_count);
end $$;

create function public.add_comment(p_issue uuid, p_body text, p_internal boolean default false) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues := private.lock_issue(p_issue); c uuid; mine boolean := private.reporter_of(p_issue) = auth.uid();
begin
  p_internal := coalesce(p_internal, false);
  if p_internal and not private.may_read_internal(i.id) then raise exception 'FORBIDDEN'; end if;
  if not private.use_limit('comment:' || auth.uid(), 30, interval '1 hour') then raise exception 'RATE_LIMITED'; end if;
  begin
    insert into public.comments (issue_id, author_id, is_reporter, is_internal, body)
    values (i.id, case when not (mine and i.is_anonymous) then auth.uid() end, coalesce(mine, false), p_internal, btrim(p_body, E' \t\r\n')) returning id into c;
  exception when check_violation or not_null_violation then raise exception 'INVALID_INPUT' using detail = 'body';
  end;
  -- An internal note leaves no trace outside the people who may read it.
  if not p_internal then
    update public.issues set comment_count = comment_count + 1 where id = i.id returning * into i;
    perform private.log_event(i, 'commented', auth.uid(), private.my_label(i), null, null, null, jsonb_build_object('comment', c));
    perform private.tell_about(i, array[private.reporter_of(i.id), i.assignee_id], auth.uid(), 'new comment');
  end if;
  return jsonb_build_object('id', c);
end $$;

create function public.add_attachment(p_issue uuid, p_kind public.attachment_kind, p_path text, p_thumb_path text, p_mime text,
  p_bytes integer, p_width integer, p_height integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  i public.issues := private.lock_issue(p_issue); a uuid;
  shape text := '^' || i.community_id || '/' || i.id || '/[A-Za-z0-9_-]{20,64}\.webp$';
  works boolean := coalesce(i.assignee_id = auth.uid(), false) or private.can_manage(i);
begin
  if not (works or (private.reporter_of(i.id) = auth.uid() and p_kind in ('report', 'comment'))) then raise exception 'FORBIDDEN'; end if;
  if i.status in ('closed', 'declined', 'merged', 'withdrawn') then raise exception 'ILLEGAL_TRANSITION'; end if;
  if p_path is null or p_thumb_path is null or p_path !~ shape or p_thumb_path !~ shape then raise exception 'INVALID_INPUT' using detail = 'path'; end if;
  if (select count(*) from public.attachments where issue_id = i.id) >= 10 then raise exception 'INVALID_INPUT' using detail = 'too_many'; end if;
  begin
    insert into public.attachments (issue_id, kind, storage_path, thumb_path, mime, bytes, width, height)
    values (i.id, p_kind, p_path, p_thumb_path, p_mime, p_bytes, p_width, p_height) returning id into a;
  exception when check_violation or not_null_violation or unique_violation then raise exception 'INVALID_INPUT';
  end;
  insert into private.upload_audit (attachment_id, user_id) values (a, auth.uid());
  perform private.log_event(i, 'attachment_added', auth.uid(), private.my_label(i), null, null, null, jsonb_build_object('kind', p_kind));
  return jsonb_build_object('id', a);
end $$;

create function public.rate_issue(p_issue uuid, p_rating integer, p_feedback text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues := private.lock_issue(p_issue);
begin
  if private.reporter_of(i.id) is distinct from auth.uid() then raise exception 'FORBIDDEN'; end if;
  if i.status <> 'closed' or exists (select 1 from public.issue_ratings where issue_id = i.id) then raise exception 'ILLEGAL_TRANSITION'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'INVALID_INPUT' using detail = 'rating'; end if;
  insert into public.issue_ratings (issue_id, rating, feedback) values (i.id, p_rating, private.clean_reason(p_feedback, 500));
  perform private.log_event(i, 'rated', auth.uid(), 'reporter', null, null, null, jsonb_build_object('rating', p_rating));
  return '{"ok": true}';
end $$;

create function public.post_announcement(p_community uuid, p_title text, p_body text, p_location uuid default null,
  p_issue uuid default null, p_expires_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare me public.memberships := private.my_membership(p_community); a uuid;
begin
  if me.role not in ('manager', 'committee', 'admin') then raise exception 'FORBIDDEN'; end if;
  if p_issue is not null and not exists (
    select 1 from public.issues where id = p_issue and community_id = p_community and visibility = 'community') then
    raise exception 'INVALID_INPUT' using detail = 'issue_id';
  end if;
  begin
    insert into public.announcements (community_id, author_id, title, body, location_id, issue_id, expires_at)
    values (p_community, me.user_id, btrim(p_title), btrim(p_body), p_location, p_issue, p_expires_at) returning id into a;
  exception when check_violation or not_null_violation or foreign_key_violation then raise exception 'INVALID_INPUT';
  end;
  return jsonb_build_object('id', a);
end $$;

-- Unsealing a name takes two people -------------------------------------------------------

create function public.request_disclosure(p_issue uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues := private.lock_issue(p_issue); d uuid;
begin
  if i.visibility <> 'sensitive' or not i.is_anonymous or not private.can_manage(i) or private.reporter_of(i.id) = auth.uid() then
    raise exception 'FORBIDDEN';
  end if;
  p_reason := private.clean_reason(p_reason);
  if p_reason is null or char_length(p_reason) < 20 then raise exception 'NOTE_REQUIRED'; end if;
  if exists (select 1 from public.identity_disclosures where issue_id = i.id and (decision is null or decision = 'approved')) then
    raise exception 'ILLEGAL_TRANSITION';
  end if;
  insert into public.identity_disclosures (issue_id, requested_by, reason) values (i.id, auth.uid(), p_reason) returning id into d;
  -- The reporter hears about the decision, not the question.
  perform private.tell_about(i, array_remove(private.managers_of(i), private.reporter_of(i.id)), auth.uid(), 'approval needed');
  return jsonb_build_object('id', d);
end $$;

create function public.decide_disclosure(p_disclosure uuid, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues; d public.identity_disclosures; said text := case when p_approve then 'approved' else 'refused' end;
begin
  select * into d from public.identity_disclosures where id = p_disclosure;
  if not found then raise exception 'NOT_FOUND'; end if;
  i := private.lock_issue(d.issue_id);
  select * into d from public.identity_disclosures where id = p_disclosure for update;
  if p_approve is null then raise exception 'INVALID_INPUT' using detail = 'approve'; end if;
  if not private.can_manage(i) or d.requested_by = auth.uid() or private.reporter_of(i.id) = auth.uid() then raise exception 'FORBIDDEN'; end if;
  if d.decision is not null then raise exception 'ILLEGAL_TRANSITION'; end if;
  update public.identity_disclosures set decision = said, decided_by = auth.uid(), decided_at = private.clock() where id = d.id;
  perform private.log_event(i, 'identity_disclosed', auth.uid(),
    (select role::text from public.memberships where community_id = i.community_id and user_id = auth.uid()),
    null, null, d.reason, jsonb_build_object('approved', p_approve, 'requested_by', d.requested_by));
  perform private.tell_about(i, array[private.reporter_of(i.id), d.requested_by], auth.uid(), 'decision made');
  return jsonb_build_object('decision', said, 'name',
    case when p_approve then (select full_name from public.profiles where id = private.reporter_of(i.id)) end);
end $$;

-- The name again, for the two handlers who opened it and nobody else.
create function public.disclosed_name(p_disclosure uuid) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare d public.identity_disclosures; me uuid := private.me();
begin
  select * into d from public.identity_disclosures
  where id = p_disclosure and decision = 'approved' and me in (requested_by, decided_by) and private.can_view(issue_id);
  if not found then raise exception 'NOT_FOUND'; end if;
  return (select full_name from public.profiles where id = private.reporter_of(d.issue_id));
end $$;

-- Checking the record ----------------------------------------------------------------------

create function public.verify_issue_ledger(p_issue uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare e public.issue_events; expected integer := 0; last_hash text := 'genesis'; broken integer;
begin
  perform private.me();
  if not private.can_view(p_issue) then raise exception 'NOT_FOUND'; end if;
  for e in select * from public.issue_events where issue_id = p_issue order by seq loop
    expected := expected + 1;
    if broken is null and (e.seq <> expected or e.prev_hash <> last_hash or e.hash <> private.fingerprint(private.event_payload(e))) then
      broken := e.seq;
    end if;
    last_hash := e.hash;
  end loop;
  return jsonb_build_object('intact', broken is null and expected > 0, 'entries', expected, 'first_broken', broken);
end $$;

create function public.ledger_payloads(p_issue uuid) returns table (seq integer, payload text, hash text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.me();
  if not private.can_view(p_issue) then raise exception 'NOT_FOUND'; end if;
  return query select e.seq, private.event_payload(e), e.hash from public.issue_events e where e.issue_id = p_issue order by e.seq;
end $$;

-- Numbers for everyone. Sensitive issues are never counted ---------------------------------------

create function public.community_pulse(p_community uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare answer jsonb;
begin
  perform private.my_membership(p_community);
  with recursive tree as (
    select id, id as block from public.locations where community_id = p_community and kind = 'block' and parent_id is null
    union all
    select l.id, tree.block from public.locations l join tree on l.parent_id = tree.id
  ), counted as (
    select tree.block, count(*) as open,
      count(*) filter (where i.resolve_due_at < private.clock() and i.status <> 'on_hold') as overdue,
      count(*) filter (where i.priority = 'critical') as critical
    from public.issues i left join tree on tree.id = i.location_id
    where i.community_id = p_community and i.visibility <> 'sensitive' and private.is_open(i.status)
    group by tree.block
  ), rows as (
    select b.id, b.name, b.sort_order, coalesce(c.open, 0) as open, coalesce(c.overdue, 0) as overdue, coalesce(c.critical, 0) as critical
    from public.locations b left join counted c on c.block = b.id
    where b.community_id = p_community and b.kind = 'block' and b.parent_id is null
    union all
    -- Places outside every block, such as the main gate.
    select null, null, 2147483647, c.open, c.overdue, c.critical from counted c where c.block is null
  )
  select coalesce(jsonb_agg(jsonb_build_object('block_id', id, 'name', name, 'open', open, 'overdue', overdue, 'critical', critical,
    'health', greatest(0, 100 - 4 * open - 12 * overdue - 10 * critical)) order by sort_order, name), '[]') into answer from rows;
  return answer;
end $$;

create function public.community_metrics(p_community uuid, p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare answer jsonb; since timestamptz;
begin
  perform private.my_membership(p_community);
  if p_days is null or p_days not between 1 and 365 then raise exception 'INVALID_INPUT' using detail = 'days'; end if;
  since := private.clock() - make_interval(days => p_days);
  select jsonb_build_object(
    'days', p_days,
    'reported', count(*),
    'answered', jsonb_build_object(
      'on_time', count(*) filter (where i.acknowledged_at <= i.ack_due_at),
      'of', count(*) filter (where i.acknowledged_at is not null or i.ack_due_at < private.clock())),
    'fixed', jsonb_build_object(
      'on_time', count(*) filter (where i.resolved_at <= i.resolve_due_at),
      'of', count(*) filter (where i.resolved_at is not null or (i.resolve_due_at < private.clock() and private.is_open(i.status) and i.status <> 'on_hold'))),
    'median_fix_minutes', round((percentile_cont(0.5) within group (order by extract(epoch from i.resolved_at - i.sla_started_at) / 60)
      filter (where i.resolved_at is not null))::numeric),
    'fixed_count', count(i.resolved_at),
    'reopened', count(*) filter (where i.reopen_count > 0),
    'rating', jsonb_build_object('average', round(avg(r.rating), 1), 'of', count(r.rating)),
    'overdue_now', (select count(*) from public.issues o where o.community_id = p_community and o.visibility <> 'sensitive'
      and private.is_open(o.status) and o.status <> 'on_hold' and o.resolve_due_at < private.clock()),
    'pinned', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'title', o.title) order by o.resolve_due_at), '[]')
      from public.issues o where o.community_id = p_community and o.visibility = 'community' and private.is_open(o.status) and o.escalation_level = 3)
  ) into answer
  from public.issues i left join public.issue_ratings r on r.issue_id = i.id
  where i.community_id = p_community and i.visibility <> 'sensitive' and i.created_at >= since and i.status not in ('merged', 'withdrawn');
  return answer;
end $$;

create function public.find_similar(p_community uuid, p_text text, p_embedding extensions.vector default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare answer jsonb;
begin
  perform private.my_membership(p_community);
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'number', s.number, 'title', s.title, 'status', s.status,
    'supporter_count', s.supporter_count) order by s.score desc), '[]') into answer
  from (
    select i.*, greatest(spelling, meaning) as score
    from public.issues i, lateral (select extensions.similarity(i.title, left(p_text, 500))::float8 as spelling,
      case when p_embedding is not null and i.embedding is not null then 1 - (i.embedding operator(extensions.<=>) p_embedding) else 0 end as meaning) m
    where i.community_id = p_community and i.visibility = 'community' and private.is_open(i.status)
      and (spelling >= 0.35 or meaning >= 0.86)
    order by score desc limit 3) s;
  return answer;
end $$;
