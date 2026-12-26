-- Phase 6: the Elevation, Transparency and the public fingerprints.

-- A window goes dark only when the reporter agrees (or 72 hours pass), so an issue that is
-- marked as fixed is still lit: that is "waiting". "fixed" counts the last 7 days.
create or replace function public.community_pulse(p_community uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare answer jsonb; week_ago timestamptz := private.clock() - interval '7 days';
begin
  perform private.my_membership(p_community);
  with recursive tree as (
    select id, id as block from public.locations where community_id = p_community and kind = 'block' and parent_id is null
    union all
    select l.id, tree.block from public.locations l join tree on l.parent_id = tree.id
  ), counted as (
    select tree.block, count(*) filter (where private.is_open(i.status)) as open,
      count(*) filter (where private.is_open(i.status) and i.resolve_due_at < private.clock() and i.status <> 'on_hold') as overdue,
      count(*) filter (where private.is_open(i.status) and i.priority = 'critical') as critical,
      count(*) filter (where i.status = 'resolved') as waiting,
      count(*) filter (where i.status = 'closed') as fixed
    from public.issues i left join tree on tree.id = i.location_id
    where i.community_id = p_community and i.visibility <> 'sensitive'
      and (private.is_open(i.status) or i.status = 'resolved' or (i.status = 'closed' and i.closed_at >= week_ago))
    group by tree.block
  ), rows as (
    select b.id, b.name, b.sort_order, coalesce(c.open, 0) as open, coalesce(c.overdue, 0) as overdue, coalesce(c.critical, 0) as critical,
      coalesce(c.waiting, 0) as waiting, coalesce(c.fixed, 0) as fixed
    from public.locations b left join counted c on c.block = b.id
    where b.community_id = p_community and b.kind = 'block' and b.parent_id is null
    union all
    -- Places outside every block, such as the main gate.
    select null, null, 2147483647, c.open, c.overdue, c.critical, c.waiting, c.fixed from counted c where c.block is null
  )
  select coalesce(jsonb_agg(jsonb_build_object('block_id', id, 'name', name, 'open', open, 'overdue', overdue, 'critical', critical,
    'waiting', waiting, 'fixed', fixed, 'health', greatest(0, 100 - 4 * open - 12 * overdue - 10 * critical)) order by sort_order, name), '[]') into answer from rows;
  return answer;
end $$;

-- Two additions to the list: the state 'lit' is what the windows show, and the community's own id
-- in place of a block means everything outside the blocks.
create or replace function public.list_issues(p_community uuid, p_state text default 'open', p_whose text default 'all', p_block uuid default null,
  p_category uuid default null, p_search text default null, p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 25)
returns table (id uuid, number integer, created_at timestamptz, title text, status public.issue_status, visibility public.issue_visibility,
  category_id uuid, location_id uuid, supporter_count integer, resolve_due_at timestamptz, late boolean)
language sql stable security invoker set search_path = ''
as $$
  with recursive inside as (
    select l.id from public.locations l where l.community_id = p_community
      and (l.id = p_block or (p_block = p_community and l.parent_id is null and l.kind <> 'block'))
    union all
    select l.id from public.locations l join inside on l.parent_id = inside.id
  ), asked as (
    select '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' as words,
      substring(p_search from '^\s*(?:[A-Za-z]{2,5}\s*-\s*|#)?0*([1-9][0-9]{0,8})\s*$')::integer as number
  )
  select i.id, i.number, i.created_at, i.title, i.status, i.visibility, i.category_id, i.location_id, i.supporter_count, i.resolve_due_at,
    private.is_open(i.status) and i.status <> 'on_hold' and i.resolve_due_at < private.clock()
  from public.issues i cross join asked
  where i.community_id = p_community and i.visibility <> 'sensitive'
    and case p_state
      when 'open' then private.is_open(i.status)
      when 'lit' then private.is_open(i.status) or i.status = 'resolved'
      when 'late' then private.is_open(i.status) and i.status <> 'on_hold' and i.resolve_due_at < private.clock()
      when 'fixed' then i.status in ('resolved', 'closed')
      else true end
    and case p_whose
      when 'reported' then exists (select 1 from public.issue_reporters r where r.issue_id = i.id and r.reporter_id = (select auth.uid()))
      when 'supported' then exists (select 1 from public.issue_supporters s where s.issue_id = i.id and s.user_id = (select auth.uid()))
      else true end
    and (p_block is null or i.location_id in (select inside.id from inside) or (p_block = p_community and i.location_id is null))
    and (p_category is null or i.category_id = p_category)
    and (nullif(btrim(p_search), '') is null or i.title ilike asked.words or i.description ilike asked.words or i.number = asked.number)
    and (p_before is null or (i.created_at, i.id) < (p_before, p_before_id))
  order by i.created_at desc, i.id desc
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
$$;

-- The rest of Transparency. It counts the same issues as community_metrics, so the weeks add up to its
-- total. An issue belongs to the week it was reported in, by the community's own clock.
create function public.community_trends(p_community uuid, p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare answer jsonb; since timestamptz; zone text;
begin
  perform private.my_membership(p_community);
  if p_days is null or p_days not between 1 and 365 then raise exception 'INVALID_INPUT' using detail = 'days'; end if;
  since := private.clock() - make_interval(days => p_days);
  select timezone into zone from public.communities where id = p_community;
  with counted as (
    select i.category_id, date_trunc('week', i.created_at at time zone zone)::date as week,
      i.resolved_at is not null as resolved, coalesce(i.resolved_at <= i.resolve_due_at, false) as on_time,
      i.resolved_at is not null or (i.resolve_due_at < private.clock() and private.is_open(i.status) and i.status <> 'on_hold') as due,
      extract(epoch from i.resolved_at - i.sla_started_at) / 60 as minutes
    from public.issues i
    where i.community_id = p_community and i.visibility <> 'sensitive' and i.created_at >= since and i.status not in ('merged', 'withdrawn')
  ), weeks as (
    select w::date as week, (select count(*) from counted c where c.week = w::date and c.due) as total,
      (select count(*) from counted c where c.week = w::date and c.due and c.on_time) as on_time
    from generate_series(date_trunc('week', since at time zone zone), date_trunc('week', private.clock() at time zone zone), interval '7 days') w
  ), kinds as (
    select k.name, count(*) as total, round((percentile_cont(0.5) within group (order by c.minutes))::numeric) as minutes
    from counted c join public.categories k on k.id = c.category_id where c.resolved group by k.id, k.name
  ), late as (
    select o.* from public.issues o where o.community_id = p_community and o.visibility <> 'sensitive'
      and private.is_open(o.status) and o.status <> 'on_hold' and o.resolve_due_at < private.clock()
  )
  select jsonb_build_object('days', p_days,
    'weeks', (select jsonb_agg(jsonb_build_object('start', week, 'on_time', on_time, 'of', total) order by week) from weeks),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'median_minutes', minutes, 'of', total) order by minutes desc, name), '[]') from kinds),
    -- Everyone sees this list, so private issues are only counted. The most urgent 50 are named.
    'overdue', (select coalesce(jsonb_agg(jsonb_build_object('number', l.number, 'title', l.title, 'location_id', l.location_id, 'due_at', l.resolve_due_at,
        'far_past', l.escalation_level = 3) order by l.escalation_level = 3 desc, l.resolve_due_at), '[]')
      from (select * from late where visibility = 'community' order by escalation_level = 3 desc, resolve_due_at limit 50) l),
    'overdue_total', (select count(*) from late),
    'overdue_private', (select count(*) from late where visibility = 'private')
  ) into answer;
  return answer;
end $$;

-- For the public fingerprint page: a day, a count and a fingerprint. Never which community it is.
-- A week of them, so a daily copy that was missed is made up the next day.
create function public.ledger_roots() returns table (as_of date, event_count integer, root_hash text)
language sql stable security definer set search_path = ''
as $$
  select a.as_of, a.event_count, a.root_hash
  from public.ledger_anchors a join public.communities c on c.id = a.community_id
  where c.archived_at is null and a.as_of > (private.clock() at time zone 'UTC')::date - 7
  order by a.as_of, a.root_hash
$$;

revoke all on function public.community_trends(uuid, integer), public.ledger_roots() from public, anon, authenticated, service_role;
grant execute on function public.community_trends(uuid, integer) to authenticated;
grant execute on function public.ledger_roots() to service_role;
