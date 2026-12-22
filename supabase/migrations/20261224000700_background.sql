-- Document 04, section 7: work that runs without anybody asking.
-- The schedule gives no community and covers them all. The sample data names its own, so that
-- replaying 45 days there never touches anyone else.

create function private.run_sla_sweep(p_only uuid default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare i public.issues; t timestamptz := private.clock(); target integer; told uuid[]; done integer := 0;
begin
  for i in
    select * from public.issues
    where private.is_open(status) and status <> 'on_hold' and escalation_level < 3 and (p_only is null or community_id = p_only)
      and (t >= resolve_due_at + 0.5 * (resolve_due_at - sla_started_at)
        or (escalation_level < 2 and t >= resolve_due_at)
        or (escalation_level < 1 and (t >= sla_started_at + 0.75 * (resolve_due_at - sla_started_at)
          or (acknowledged_at is null and t > ack_due_at))))
    order by resolve_due_at limit 200 for no key update skip locked
  loop
    target := case when t >= i.resolve_due_at + 0.5 * (i.resolve_due_at - i.sla_started_at) then 3 when t >= i.resolve_due_at then 2 else 1 end;
    for level in i.escalation_level + 1 .. target loop
      insert into public.escalations (issue_id, cycle, level) values (i.id, i.reopen_count, level) on conflict do nothing;
      update public.issues set escalation_level = level where id = i.id returning * into i;
      perform private.log_event(i, 'escalated', null, 'system', null, null, null, jsonb_build_object('level', level));
      told := private.managers_of(i) || i.assignee_id;
      if i.visibility <> 'sensitive' and level >= 2 then told := told || private.people(i.community_id, 'committee'); end if;
      if i.visibility <> 'sensitive' and level = 3 then told := told || private.people(i.community_id, 'admin'); end if;
      perform private.tell_about(i, told, null, case level when 1 then 'the deadline is close' when 2 then 'the deadline was missed'
        else 'far past its deadline' end);
      done := done + 1;
    end loop;
  end loop;
  return done;
end $$;

create function private.auto_close(p_only uuid default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare i public.issues; done integer := 0;
begin
  for i in select * from public.issues where status = 'resolved' and resolved_at < private.clock() - interval '72 hours'
    and (p_only is null or community_id = p_only)
    order by resolved_at limit 500 for no key update skip locked
  loop
    update public.issues set status = 'closed', closed_at = private.clock() where id = i.id returning * into i;
    perform private.log_event(i, 'status_changed', null, 'system', 'resolved', 'closed');
    perform private.tell_about(i, private.supporters_of(i.id) || private.reporter_of(i.id) || i.assignee_id, null, 'closed after 72 hours');
    done := done + 1;
  end loop;
  return done;
end $$;

-- One fingerprint per community per day. It covers every issue, mixed with a secret and the date,
-- so a change from one day to the next does not hint at a sensitive report. The count leaves those out.
create function private.anchor_ledgers(p_only uuid default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare done integer;
begin
  -- 18:30 UTC is midnight in India, so the UTC date is the Indian day that just ended.
  insert into public.ledger_anchors (community_id, as_of, root_hash, event_count)
  select c.id, (private.clock() at time zone 'UTC')::date,
    private.fingerprint(s.salt || '|' || (private.clock() at time zone 'UTC')::date || '|' || coalesce((
      select string_agg(newest.hash, '|' order by newest.issue_id) from (
        select distinct on (e.issue_id) e.issue_id, e.hash from public.issue_events e join public.issues i on i.id = e.issue_id
        where i.community_id = c.id order by e.issue_id, e.seq desc) newest), '')),
    (select count(*) from public.issue_events e join public.issues i on i.id = e.issue_id where i.community_id = c.id and i.visibility <> 'sensitive')
  from public.communities c join private.ledger_salts s on s.community_id = c.id
  where c.archived_at is null and (p_only is null or c.id = p_only)
  on conflict do nothing;
  get diagnostics done = row_count;
  return done;
end $$;

create function private.tidy() returns void
language plpgsql security definer set search_path = ''
as $$
declare t timestamptz := private.clock();
begin
  delete from private.jobs where done_at < t - interval '3 days';
  delete from private.rate_limits where window_start < t - interval '2 days';
  delete from public.notifications where read_at < t - interval '60 days';
  update public.invites set invitee_name = null where invitee_name is not null and expires_at < t;
end $$;

create function private.remind_stays() returns integer
language plpgsql security definer set search_path = ''
as $$
declare m record; done integer := 0;
begin
  for m in
    select s.*, c.slug, p.full_name from public.memberships s
    join public.communities c on c.id = s.community_id join public.profiles p on p.id = s.user_id
    where s.status = 'active' and c.archived_at is null and s.stay_ends_on = (private.clock() at time zone c.timezone)::date + 7
  loop
    perform private.tell(u, m.full_name || '''s stay' || coalesce(' in ' || private.place_label(m.location_id), '') || ' ends in 7 days',
      '/c/' || m.slug || '/settings/people', null, 'A stay ends in 7 days')
    from unnest(coalesce(nullif(private.people(m.community_id, 'manager'), '{}'), private.people(m.community_id, 'admin'))) u;
    done := done + 1;
  end loop;
  return done;
end $$;

-- Visitors' details go 30 days after the pass ends, including from the host's inbox.
create function private.purge_guests() returns integer
language plpgsql security definer set search_path = ''
as $$
declare old uuid[]; done integer;
begin
  select coalesce(array_agg(id), '{}') into old from public.guest_passes where valid_until < private.clock() - interval '30 days';
  delete from public.notifications where url like '%/guests?pass=%' and split_part(url, '?pass=', 2) = any (old::text[]);
  delete from public.guest_passes where id = any (old);
  get diagnostics done = row_count;
  return done;
end $$;

-- The worker's two, called from /api/worker with the secret key.
create function public.worker_claim_jobs(p_limit integer default 20) returns table (id bigint, kind text, payload jsonb, attempts integer)
language sql security definer set search_path = ''
as $$
  update private.jobs j set locked_at = private.clock(), attempts = j.attempts + 1
  where j.id in (
    select w.id from private.jobs w
    where w.done_at is null and w.attempts < 5 and w.run_after <= private.clock()
      and (w.locked_at is null or w.locked_at < private.clock() - interval '5 minutes')
    order by w.run_after, w.id limit least(greatest(p_limit, 0), 100) for update skip locked)
  returning j.id, j.kind, j.payload, j.attempts
$$;

create function public.worker_finish_job(p_id bigint, p_error text default null) returns void
language sql security definer set search_path = ''
as $$
  update private.jobs set
    locked_at = null,
    last_error = left(p_error, 200),
    done_at = case when p_error is null or attempts >= 5 then private.clock() end,
    run_after = case when p_error is null then run_after else private.clock() + interval '1 minute' * power(4, attempts - 1) end
  where id = p_id and done_at is null
$$;

-- Demo communities only: each press moves the issue just past the next step of the ladder.
create function public.demo_fast_forward(p_issue uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare i public.issues := private.lock_issue(p_issue); t timestamptz := private.clock(); share numeric; back interval;
begin
  if not (select is_demo from public.communities where id = i.community_id) then raise exception 'NOT_AVAILABLE'; end if;
  if not private.is_open(i.status) or i.status = 'on_hold' then raise exception 'ILLEGAL_TRANSITION'; end if;
  share := extract(epoch from t - i.sla_started_at) / extract(epoch from i.resolve_due_at - i.sla_started_at);
  back := (case when share < 0.75 then 0.76 when share < 1 then 1.01 else greatest(share, 1.51) end - share)::float8 * (i.resolve_due_at - i.sla_started_at);
  update public.issues set sla_started_at = sla_started_at - back, ack_due_at = ack_due_at - back, resolve_due_at = resolve_due_at - back
  where id = i.id returning * into i;
  return private.issue_answer(i);
end $$;
