-- Photos, live updates and schedules.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('issue-photos', 'issue-photos', false, 1048576, array['image/webp'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/webp'];

-- There is no insert rule: the server signs each upload after checking permission.
create policy "issue photos follow the issue" on storage.objects for select to authenticated
  using (bucket_id = 'issue-photos' and private.can_view(private.photo_issue(name)));

alter publication supabase_realtime add table public.issues, public.issue_events, public.comments, public.notifications;

create extension if not exists pg_cron with schema pg_catalog;
-- pg_net, the Vault values and the worker's wake-up arrive with the worker, in Phase 5.
select cron.schedule('habitato-deadlines', '*/5 * * * *', 'select private.run_sla_sweep()');
select cron.schedule('habitato-auto-close', '7 * * * *', 'select private.auto_close()');
select cron.schedule('habitato-fingerprints', '30 18 * * *', 'select private.anchor_ledgers()');
select cron.schedule('habitato-tidy', '10 20 * * *', 'select private.tidy()');
select cron.schedule('habitato-stays', '30 3 * * *', 'select private.remind_stays()');
select cron.schedule('habitato-guests', '20 20 * * *', 'select private.purge_guests()');
select cron.schedule('habitato-demo', '40 18 * * *', 'select private.reset_demo()');
