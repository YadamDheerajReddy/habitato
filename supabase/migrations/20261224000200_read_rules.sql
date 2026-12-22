-- Document 04, section 5: who can read what, and the few direct writes.

-- The one function that decides visibility. Tables, storage, functions, messages and
-- live updates all come through here. Never write this rule a second time.
create function private.can_view_as(p_user uuid, i public.issues) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.community_id = i.community_id and m.user_id = p_user and m.status = 'active'
      and (
        i.visibility = 'community'
        or exists (select 1 from public.issue_reporters r where r.issue_id = i.id and r.reporter_id = p_user)
        -- Being assigned opens an ordinary issue. A sensitive one always needs a permitted handler.
        or (i.visibility = 'private' and (i.assignee_id = p_user or m.role in ('manager', 'committee', 'admin')))
        or (i.visibility = 'sensitive' and m.handles_sensitive and not exists (
          select 1 from public.issue_exclusions x where x.issue_id = i.id and x.user_id = p_user))
      ))
$$;

create function private.can_view(i public.issues) returns boolean
language sql stable security definer set search_path = ''
as $$ select private.can_view_as(auth.uid(), i) $$;

create function private.can_view(p_issue uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select private.can_view_as(auth.uid(), i) from public.issues i where i.id = p_issue), false) $$;

create function private.can_manage(i public.issues) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.can_view(i) and exists (
    select 1 from public.memberships m
    where m.community_id = i.community_id and m.user_id = auth.uid() and m.status = 'active'
      and case when i.visibility = 'sensitive' then m.handles_sensitive else m.role in ('manager', 'admin') end)
$$;

create function private.my_communities() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select community_id from public.memberships where user_id = auth.uid() and status = 'active' $$;

create function private.has_role(p_community uuid, variadic p_roles public.member_role[]) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.memberships
    where community_id = p_community and user_id = auth.uid() and status = 'active' and role = any (p_roles))
$$;

-- Names: active members see active and past members. Requests and suspended people are
-- visible only to those who run the community.
create function private.shares_community(p_other uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships me join public.memberships them using (community_id)
    where me.user_id = auth.uid() and me.status = 'active' and them.user_id = p_other
      and (them.status in ('active', 'left') or me.role in ('manager', 'committee', 'admin')))
$$;

create function private.may_read_internal(p_issue uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.issues i join public.memberships m on m.community_id = i.community_id
    where i.id = p_issue and m.user_id = auth.uid() and m.status = 'active'
      and m.role in ('staff', 'manager', 'committee', 'admin')
      and not exists (select 1 from public.issue_reporters r where r.issue_id = i.id and r.reporter_id = m.user_id))
$$;

-- {community}/{issue}/{random}.webp
create function private.photo_issue(p_path text) returns uuid
language sql immutable set search_path = ''
as $$
  select case when p_path ~ '^[0-9a-f-]{36}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$'
    then split_part(p_path, '/', 2)::uuid end
$$;

-- Reading -----------------------------------------------------------------------

create policy read on public.communities for select to authenticated
  using (id in (select private.my_communities()));
create policy read on public.locations for select to authenticated
  using (community_id in (select private.my_communities()));
create policy read on public.categories for select to authenticated
  using (community_id in (select private.my_communities()));
create policy read on public.sla_policies for select to authenticated
  using (community_id in (select private.my_communities()));
create policy read on public.announcements for select to authenticated
  using (community_id in (select private.my_communities()));
create policy read on public.ledger_anchors for select to authenticated
  using (community_id in (select private.my_communities()));
create policy read on public.status_transitions for select to authenticated using (true);

create policy read on public.memberships for select to authenticated
  using (user_id = (select auth.uid())
    or (community_id in (select private.my_communities()) and status = 'active' and role <> 'resident')
    or private.has_role(community_id, 'manager', 'committee', 'admin'));
create policy read on public.staff_categories for select to authenticated
  using (exists (select 1 from public.categories c where c.id = category_id));
create policy read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_community(id));
create policy read on public.invites for select to authenticated
  using (private.has_role(community_id, 'manager', 'admin'));

create policy read on public.issues for select to authenticated using (private.can_view(issues));
create policy read on public.issue_events for select to authenticated using (private.can_view(issue_id));
create policy read on public.attachments for select to authenticated using (private.can_view(issue_id));
create policy read on public.issue_ratings for select to authenticated using (private.can_view(issue_id));
create policy read on public.escalations for select to authenticated using (private.can_view(issue_id));
create policy read on public.comments for select to authenticated
  using (private.can_view(issue_id) and (not is_internal or private.may_read_internal(issue_id)));
create policy read on public.issue_reporters for select to authenticated
  using (private.can_view(issue_id) and (reporter_id = (select auth.uid())
    or exists (select 1 from public.issues i where i.id = issue_id and not i.is_anonymous)));
create policy read on public.issue_supporters for select to authenticated
  using (user_id = (select auth.uid()) and private.can_view(issue_id));
create policy read on public.issue_exclusions for select to authenticated
  using (private.can_view(issue_id) and exists (
    select 1 from public.issue_reporters r where r.issue_id = issue_exclusions.issue_id and r.reporter_id = (select auth.uid())));
create policy read on public.identity_disclosures for select to authenticated
  using (private.can_view(issue_id) and exists (
    select 1 from public.issues i join public.memberships m on m.community_id = i.community_id
    where i.id = issue_id and m.user_id = (select auth.uid()) and m.handles_sensitive));

create policy read on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and (issue_id is null or private.can_view(issue_id)));
create policy read on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

create policy read on public.guest_passes for select to authenticated
  using ((host_id = (select auth.uid()) and community_id in (select private.my_communities()))
    or private.has_role(community_id, 'manager', 'admin'));
create policy read on public.gate_entries for select to authenticated
  using (private.has_role(community_id, 'manager', 'admin')
    or (private.has_role(community_id, 'guard') and created_at > private.clock() - interval '24 hours')
    or exists (select 1 from public.guest_passes p where p.id = pass_id and p.host_id = (select auth.uid())));

-- The few direct writes ------------------------------------------------------------

create policy change_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy add_own on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy remove_own on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
create policy admin_change on public.communities for update to authenticated
  using (private.has_role(id, 'admin')) with check (private.has_role(id, 'admin'));
create policy admin_change on public.categories for update to authenticated
  using (private.has_role(community_id, 'admin')) with check (private.has_role(community_id, 'admin'));
create policy admin_change on public.sla_policies for update to authenticated
  using (private.has_role(community_id, 'admin')) with check (private.has_role(community_id, 'admin'));
create policy admin_add on public.locations for insert to authenticated
  with check (private.has_role(community_id, 'admin'));
create policy admin_change on public.locations for update to authenticated
  using (private.has_role(community_id, 'admin')) with check (private.has_role(community_id, 'admin'));
create policy admin_remove on public.locations for delete to authenticated
  using (private.has_role(community_id, 'admin'));
