-- Everything is closed, then exactly what is needed is opened.
-- supabase/tests/database/070_surface.test.sql lists this again and fails if the two ever differ.

alter default privileges revoke execute on functions from public;
revoke all on all tables in schema public, private from public, anon, authenticated, service_role;
revoke all on all sequences in schema public, private from public, anon, authenticated, service_role;
revoke all on all functions in schema public, private from public, anon, authenticated, service_role;
revoke all on schema private from public, anon, service_role;

-- Row security calls these helpers as the person asking. The API cannot reach the schema.
grant usage on schema private to authenticated;
grant execute on function private.clock(), private.is_open(public.issue_status), private.can_view(public.issues), private.can_view(uuid),
  private.my_communities(), private.has_role(uuid, public.member_role[]), private.shares_community(uuid),
  private.may_read_internal(uuid), private.photo_issue(text) to authenticated;

grant select on public.communities, public.profiles, public.locations, public.categories, public.sla_policies, public.memberships,
  public.staff_categories, public.status_transitions, public.issues, public.issue_reporters, public.issue_exclusions, public.issue_supporters,
  public.comments, public.attachments, public.issue_ratings, public.issue_events, public.escalations, public.ledger_anchors,
  public.identity_disclosures, public.announcements, public.notifications, public.push_subscriptions, public.guest_passes, public.gate_entries
  to authenticated;
-- Everything about an invite except the fingerprint of its code.
grant select (id, created_at, community_id, kind, role, location_id, invitee_name, residency, lives_here, stay_ends_on, category_ids,
  auto_approve, max_uses, used_count, expires_at, revoked_at, created_by) on public.invites to authenticated;

grant update (full_name, avatar_path, locale) on public.profiles to authenticated;
grant insert (user_id, endpoint, p256dh, auth), delete on public.push_subscriptions to authenticated;
grant update (safe_contacts) on public.communities to authenticated;
grant update (name, icon, default_priority, default_assignee_id, is_active, sort_order) on public.categories to authenticated;
grant update (ack_minutes, resolve_minutes) on public.sla_policies to authenticated;
grant insert (community_id, parent_id, kind, name, sort_order, map_shape, is_gate), update (name, sort_order, map_shape, is_gate), delete
  on public.locations to authenticated;

grant execute on function public.ping(), public.guest_pass_view(text) to anon, authenticated;
grant execute on function
  public.create_community, public.create_invite, public.import_invites, public.revoke_invite, public.redeem_invite, public.decide_request,
  public.update_member, public.end_membership, public.create_issue, public.transition_issue, public.assign_issue, public.set_priority,
  public.merge_issue, public.toggle_support, public.add_comment, public.add_attachment, public.rate_issue, public.post_announcement,
  public.request_disclosure, public.decide_disclosure, public.disclosed_name, public.verify_issue_ledger, public.ledger_payloads,
  public.community_pulse, public.community_metrics, public.find_similar, public.demo_fast_forward, public.create_guest_pass,
  public.get_my_pass, public.cancel_guest_pass, public.check_guest_pass, public.admit_guest, public.refuse_guest
  to authenticated;
grant execute on function public.worker_claim_jobs, public.worker_finish_job to service_role;
