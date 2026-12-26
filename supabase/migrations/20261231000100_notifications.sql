-- Phase 5: the inbox, phones that receive pushes, and waking the worker.

create extension if not exists pg_net with schema extensions;

-- Inbox ----------------------------------------------------------------------------

-- Marks your own as read: some of them, all about one issue, or everything up to a moment.
create function public.mark_read(p_ids uuid[] default null, p_issue uuid default null, p_until timestamptz default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare who uuid := private.me(); done integer;
begin
  if num_nonnulls(p_ids, p_issue, p_until) <> 1 then raise exception 'INVALID_INPUT'; end if;
  update public.notifications set read_at = private.clock()
  where user_id = who and read_at is null and (id = any (p_ids) or issue_id = p_issue or created_at <= p_until);
  get diagnostics done = row_count;
  return done;
end $$;

-- Phones ---------------------------------------------------------------------------

-- The worker sends requests to these addresses, so only known push services may be stored.
create function private.is_push_service(p_endpoint text) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(p_endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/', false)
$$;

-- One phone belongs to whoever signed in on it last, or a neighbour would read the last person's news.
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = ''
as $$
declare who uuid := private.me();
begin
  if not private.is_push_service(p_endpoint) or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then raise exception 'INVALID_INPUT'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, created_at) values (who, p_endpoint, p_p256dh, p_auth, clock_timestamp())
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at;
  delete from public.push_subscriptions where id in (
    select id from public.push_subscriptions where user_id = who order by created_at desc, id offset 10);
end $$;
drop policy add_own on public.push_subscriptions;
revoke insert on public.push_subscriptions from authenticated;
revoke insert (user_id, endpoint, p256dh, auth) on public.push_subscriptions from authenticated;

-- The worker -----------------------------------------------------------------------

-- Only pushes for now. Work that waits for a later phase must not use up its five tries.
create or replace function public.worker_claim_jobs(p_limit integer default 20) returns table (id bigint, kind text, payload jsonb, attempts integer)
language sql security definer set search_path = ''
as $$
  update private.jobs j set locked_at = private.clock(), attempts = j.attempts + 1
  where j.id in (
    select w.id from private.jobs w
    where w.kind = 'push' and w.done_at is null and w.attempts < 5 and w.run_after <= private.clock()
      and (w.locked_at is null or w.locked_at < private.clock() - interval '5 minutes')
    order by w.run_after, w.id limit least(greatest(p_limit, 0), 100) for update skip locked)
  returning j.id, j.kind, j.payload, j.attempts
$$;

-- Where to send each one. Nothing for what is read, a day old, or no longer theirs to see.
create function public.worker_push_targets(p_notifications uuid[]) returns table (notification_id uuid, subscription_id uuid, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = ''
as $$
  select n.id, s.id, s.endpoint, s.p256dh, s.auth
  from public.notifications n
  join public.push_subscriptions s on s.user_id = n.user_id
  left join public.issues i on i.id = n.issue_id
  where n.id = any (p_notifications) and n.read_at is null and n.created_at > private.clock() - interval '1 day'
    and private.is_push_service(s.endpoint)
    and (n.issue_id is null or private.can_view_as(n.user_id, i))
$$;

create function public.worker_drop_push(p_id uuid) returns void
language sql security definer set search_path = ''
as $$ delete from public.push_subscriptions where id = p_id $$;

-- Calls /api/worker, only when a push waits. The address and the secret live in Vault.
create function private.wake_worker() returns boolean
language plpgsql security definer set search_path = ''
as $$
declare address text; secret text;
begin
  if not exists (select 1 from private.jobs where kind = 'push' and done_at is null and attempts < 5 and run_after <= private.clock()
    and (locked_at is null or locked_at < private.clock() - interval '5 minutes')) then return false; end if;
  select decrypted_secret into address from vault.decrypted_secrets where name = 'worker_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'worker_secret';
  if address is null or secret is null then return false; end if;
  perform net.http_post(url := address, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || secret), timeout_milliseconds := 30000);
  return true;
end $$;
select cron.schedule('habitato-worker', '* * * * *', 'select private.wake_worker()');

-- Background jobs, a little clearer -------------------------------------------------

create or replace function private.auto_close(p_only uuid default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare i public.issues; done integer := 0;
begin
  for i in select * from public.issues where status = 'resolved' and resolved_at < private.clock() - interval '72 hours'
    and (p_only is null or community_id = p_only)
    order by resolved_at limit 500 for no key update skip locked
  loop
    update public.issues set status = 'closed', closed_at = private.clock() where id = i.id returning * into i;
    perform private.log_event(i, 'status_changed', null, 'system', 'resolved', 'closed', null, '{"after_hours": 72}');
    perform private.tell_about(i, private.supporters_of(i.id) || private.reporter_of(i.id) || i.assignee_id, null, 'closed after 72 hours');
    done := done + 1;
  end loop;
  return done;
end $$;

-- The reminder opens the person, where Extend and Move out are.
create or replace function private.remind_stays() returns integer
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
      '/c/' || m.slug || '/settings/people?member=' || m.id, null, 'A stay ends in 7 days')
    from unnest(coalesce(nullif(private.people(m.community_id, 'manager'), '{}'), private.people(m.community_id, 'admin'))) u;
    done := done + 1;
  end loop;
  return done;
end $$;

-- Also clears pushes whose last try never reported back.
create or replace function private.tidy() returns void
language plpgsql security definer set search_path = ''
as $$
declare t timestamptz := private.clock();
begin
  delete from private.jobs where done_at < t - interval '3 days' or (kind = 'push' and created_at < t - interval '7 days');
  delete from private.rate_limits where window_start < t - interval '2 days';
  delete from public.notifications where read_at < t - interval '60 days';
  update public.invites set invitee_name = null where invitee_name is not null and expires_at < t;
end $$;

revoke all on function private.is_push_service(text), private.wake_worker(), public.mark_read(uuid[], uuid, timestamptz), public.save_push(text, text, text),
  public.worker_push_targets(uuid[]), public.worker_drop_push(uuid) from public, anon, authenticated, service_role;
grant execute on function public.mark_read(uuid[], uuid, timestamptz), public.save_push(text, text, text) to authenticated;
grant execute on function public.worker_push_targets(uuid[]), public.worker_drop_push(uuid) to service_role;
