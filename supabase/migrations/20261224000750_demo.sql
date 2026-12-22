-- Document 04, section 10: the two sample communities. Every name is invented.
-- People join with invites and issues move through the same functions the app uses, on a test clock,
-- so each history is a genuine ledger.

create function private.demo_person(p_key text, p_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare person uuid; address text := p_key || '@demo.habitato.invalid';
begin
  select id into person from auth.users where email = address;
  if found then return person; end if;
  person := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', person, 'authenticated', 'authenticated', address, now(),
    '{"provider": "email", "providers": ["email"], "demo": true}', jsonb_build_object('full_name', p_name), now(), now(), '', '', '', '');
  return person;
end $$;

create function private.act_as(p_person uuid, p_at timestamptz) returns void
language plpgsql set search_path = ''
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_person, 'role', 'authenticated')::text, true);
  perform set_config('habitato.clock', p_at::text, true);
end $$;

create function private.seed_demo(p_type public.community_type) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  gated constant boolean := p_type = 'gated_community';
  t_now constant timestamptz := date_trunc('minute', now());
  t_start constant timestamptz := date_trunc('minute', now()) - interval '47 days';
  c uuid; admin uuid; manager uuid; handler uuid; guard uuid;
  line text; f text[]; n integer; spot uuid; floor_id uuid; block_id uuid; code text; person uuid; pass jsonb;
  residents uuid[] := '{}'; homes uuid[] := '{}'; staff jsonb := '{}'; doer uuid; reporter uuid;
  cat record; r record; made jsonb; at timestamptz; ack interval; fix interval; done interval; shift integer;
  blocks text[]; common text[]; team text[]; folk text[]; reports text[];
begin
  if session_user = 'authenticator' then raise exception 'NOT_AVAILABLE'; end if;
  perform set_config('habitato.building_demo', 'yes', true);

  if gated then
    blocks := array['Aster', 'Banyan', 'Cedar', 'Dahlia'];
    common := array['Main gate|common_area|gate', 'Back gate|common_area|gate', 'Clubhouse|common_area|', 'Parking|common_area|', 'Garden|common_area|'];
    -- key | name | role | work
    team := array['sky.admin|Meera Kapoor|admin|', 'sky.manager|Arjun Nair|manager|', 'sky.handler|Fatima Sheikh|committee|',
      'sky.committee|Joseph Mathew|committee|', 'sky.electrician|Ravi Kumar|staff|electrical,internet', 'sky.plumber|Imran Ali|staff|plumbing',
      'sky.cleaner|Lakshmi Devi|staff|cleaning', 'sky.technician|Suresh Yadav|staff|lift,security,noise,parking,other',
      'sky.guard|Bahadur Thapa|guard|', 'sky.guard2|Manoj Singh|guard|'];
    -- key | name | block | flat | residency | lives here | days until the stay ends
    folk := array['sky.resident|Asha Menon|Cedar|402|tenant|yes|5', 'sky.r2|Rohit Menon|Cedar|402|tenant|yes|200', 'sky.owner|Vikram Rao|Cedar|402|owner|no|',
      'sky.r4|Neha Gupta|Aster|101|owner|yes|', 'sky.r5|Karthik Iyer|Aster|203|tenant|yes|120', 'sky.r6|Sana Khan|Aster|304|owner|yes|',
      'sky.r7|Deepak Joshi|Aster|402|owner|yes|', 'sky.r8|Priya Reddy|Aster|501|tenant|yes|90', 'sky.r9|Thomas George|Banyan|102|owner|yes|',
      'sky.r10|Anjali Verma|Banyan|201|owner|yes|', 'sky.r11|Harpreet Kaur|Banyan|303|tenant|yes|60', 'sky.r12|Nikhil Shah|Banyan|404|owner|yes|',
      'sky.r13|Farhan Qureshi|Banyan|502|tenant|yes|150', 'sky.r14|Kavya Hegde|Cedar|101|owner|yes|', 'sky.r15|Sanjay Pillai|Cedar|204|owner|yes|',
      'sky.r16|Ritu Agarwal|Cedar|301|tenant|yes|45', 'sky.r17|Mohan Das|Cedar|503|owner|yes|', 'sky.r18|Zoya Mirza|Dahlia|103|owner|yes|',
      'sky.r19|Aditya Bose|Dahlia|202|tenant|yes|75', 'sky.r20|Leela Krishnan|Dahlia|304|owner|yes|', 'sky.r21|Gaurav Malhotra|Dahlia|401|owner|yes|',
      'sky.r22|Swati Kulkarni|Dahlia|403|tenant|yes|180', 'sky.r23|Prakash Naidu|Dahlia|501|owner|yes|', 'sky.r24|Tara Fernandes|Dahlia|504|owner|yes|'];
    -- days ago | resident | category | place | what became of it | title
    reports := array[
      '45|4|plumbing|Aster Lobby|ok|Tap near the letter boxes keeps dripping', '44.2|9|electrical|Banyan Corridor|ok|Second floor corridor light is out',
      '43.5|18|cleaning|Dahlia Lobby|ok|Lobby floor sticky since the weekend', '42.6|6|lift|Aster Lift|ok|Lift stops between floors two and three',
      '41.8|12|parking|Parking|auto|Parking lines have faded near row C', '41|14|plumbing|home|ok|Kitchen sink drains very slowly',
      '40.1|21|security|Back gate|ok|Back gate does not lock at night', '39.4|7|internet|home|late|Internet drops every evening',
      '38.5|16|cleaning|Garden|auto|Dry leaves blocking the garden path', '37.7|10|electrical|home|ok|Bedroom switch gives a small spark',
      '36.8|24|noise|Clubhouse|no|Music from the clubhouse after ten', '36|5|plumbing|Aster Corridor|ok|Water seeping through the third floor wall',
      '35.1|19|other|Clubhouse|ok|Two broken chairs in the clubhouse', '34.3|13|electrical|Banyan Lobby|late|Lobby fan makes a grinding noise',
      '33.4|8|cleaning|Aster Corridor|ok|Garbage not collected for two days', '32.6|22|lift|Dahlia Lift|ok|Lift door closes too fast',
      '31.7|15|plumbing|home|auto|Bathroom flush keeps running', '30.9|1|electrical|home|ok|Balcony light holder is loose',
      '30|11|parking|Parking|out|Unknown car in my parking space', '29.2|20|security|Dahlia Lobby|ok|Entrance camera is pointing at the wall',
      '28.3|17|plumbing|Cedar Corridor|late|Pipe joint leaking on the fifth floor', '27.5|23|cleaning|Dahlia Corridor|ok|Paint stains left on the stairs',
      '26.6|4|internet|Clubhouse|ok|Clubhouse Wi-Fi asks for a new password', '25.8|9|electrical|Garden|ok|Garden lamps stay off after rain',
      '24.9|6|other|Aster Lobby|auto|Notice board glass is cracked', '24.1|2|plumbing|home|ok|Low water pressure in the shower',
      '23.2|12|lift|Banyan Lift|late|Lift out of service since morning', '22.4|18|cleaning|Parking|ok|Oil spill beside the ramp',
      '21.5|10|security|Main gate|ok|Barrier arm hits the kerb', '20.7|14|electrical|Cedar Lobby|ok|Doorbell panel has no power',
      '19.8|7|plumbing|Aster Lobby|ok|Drain smells near the entrance', '19|21|noise|Dahlia Corridor|no|Drilling during the afternoon rest hours',
      '18.1|5|electrical|home|auto|Water heater trips the main switch', '17.3|24|other|Garden|ok|Swing seat has a loose bolt',
      '16.4|16|plumbing|home|ok|Wash basin pipe has come off', '15.6|13|cleaning|Banyan Lobby|ok|Cobwebs around the lobby ceiling',
      '14.7|19|internet|home|ok|No signal in the study room', '13.9|3|plumbing|home|late|Damp patch growing on the bedroom ceiling',
      '13|8|security|Aster Lobby|ok|Visitor book is missing pages', '12.2|22|electrical|Dahlia Corridor|ok|Exposed wire near the meter box',
      '11.3|15|cleaning|Cedar Lobby|auto|Doormat needs replacing', '10.5|20|plumbing|home|ok|Kitchen tap handle broke',
      '9.6|17|lift|Cedar Lift|ok|Lift light flickers all night', '8.8|23|other|Clubhouse|ok|Carrom board pieces are missing',
      '7.9|11|electrical|home|ok|Socket in the kitchen is burnt', '7.1|1|plumbing|home|auto|Geyser outlet drips when it is on',
      '6.2|10|cleaning|Garden|late|Dustbin near the swings is overflowing', '5.4|21|parking|Parking|no|Please paint a private space for me',
      '3|6|electrical|Aster Corridor|wait|Corridor light stays on all day', '2.6|14|internet|home|wait|Router box makes a buzzing sound',
      '2.3|18|conduct||safe|Staff member keeps asking for money', '2|4|other|Clubhouse|hold|Clubhouse door closer has failed',
      '1.6|12|cleaning|Parking|work|Water collecting under the ramp', '1.2|1|plumbing|Cedar Corridor|again|Leak near the fourth floor staircase',
      '0.75|7|electrical|Main gate|late_open|Light above the main gate is dead', '0.3|17|lift|Cedar Lift|work|Lift stuck on the ground floor',
      '0.25|9|plumbing|Banyan Lobby|popular|No water in the common taps', '0.16|20|security|Back gate|todo|Lock on the back gate is jammed',
      '0.1|24|noise|Dahlia Lobby|ack|Loud generator test at night', '0.04|5|parking|Parking|new|Bike parked across two spaces'];
  else
    blocks := array['North', 'South', 'Annexe'];
    common := array['Mess hall|common_area|', 'Common room|common_area|', 'Study hall|common_area|'];
    team := array['arv.admin|Sunita Deshpande|admin|', 'arv.manager|Ramesh Chauhan|manager|', 'arv.handler|Anita Rao|committee|',
      'arv.committee|Peter Lobo|committee|', 'arv.plumber|Gopal Verma|staff|plumbing,furniture,lift,noise,security,other',
      'arv.electrician|Salim Shaikh|staff|electrical,internet', 'arv.cleaner|Kamala Bai|staff|cleaning,mess'];
    folk := array['arv.resident|Ishaan Bhatt|North|101|student|yes|160', 'arv.r2|Pooja Nambiar|North|103|student|yes|160', 'arv.r3|Kabir Anand|North|105|student|yes|160',
      'arv.r4|Simran Gill|North|202|student|yes|160', 'arv.r5|Tenzin Dorje|North|204|student|yes|160', 'arv.r6|Aisha Siddiqui|North|206|student|yes|160',
      'arv.r7|Varun Shetty|North|301|student|yes|160', 'arv.r8|Diya Sen|North|303|student|yes|160', 'arv.r9|Manish Tiwari|North|305|student|yes|160',
      'arv.r10|Ananya Ghosh|North|308|student|yes|160', 'arv.r11|Rahul Meena|South|102|student|yes|160', 'arv.r12|Sneha Patil|South|104|student|yes|160',
      'arv.r13|Yusuf Pathan|South|106|student|yes|160', 'arv.r14|Nandini Rajan|South|201|student|yes|160', 'arv.r15|Aman Saxena|South|203|student|yes|160',
      'arv.r16|Bhavna Solanki|South|205|student|yes|160', 'arv.r17|Dev Chatterjee|South|302|student|yes|160', 'arv.r18|Gayatri Murthy|South|304|student|yes|160',
      'arv.r19|Hemant Rawat|South|306|student|yes|160', 'arv.r20|Jaya Prakash|South|307|student|yes|160', 'arv.r21|Kunal Barua|Annexe|101|student|yes|160',
      'arv.r22|Lavanya Suresh|Annexe|102|student|yes|160', 'arv.r23|Mithun Paul|Annexe|104|student|yes|160', 'arv.r24|Nisha Yadav|Annexe|201|student|yes|160',
      'arv.r25|Om Prakash|Annexe|203|student|yes|160', 'arv.r26|Pallavi Jain|Annexe|205|student|yes|160', 'arv.r27|Rehan Ansari|Annexe|301|student|yes|160',
      'arv.r28|Shreya Dutta|Annexe|302|student|yes|160', 'arv.r29|Tanmay Oak|Annexe|304|student|yes|160', 'arv.r30|Urvashi Negi|Annexe|306|student|yes|160'];
    reports := array[
      '45|1|mess|Mess hall|ok|Rice served cold on two evenings', '43.8|11|plumbing|South Washroom|ok|Two showers have no hot water',
      '42.7|21|furniture|home|auto|Study chair has a broken leg', '41.5|4|internet|North Corridor|late|Wi-Fi very slow after nine',
      '40.4|14|cleaning|South Corridor|ok|Corridor not swept this week', '39.2|24|electrical|home|ok|Tube light blinks all the time',
      '38.1|7|mess|Mess hall|ok|Water filter light has turned red', '36.9|17|noise|South Corridor|no|Football in the corridor at midnight',
      '35.8|27|plumbing|Annexe Washroom|ok|Wash basin blocked again', '34.6|2|furniture|home|ok|Cupboard door will not close',
      '33.5|12|electrical|Study hall|late|Half the study hall lights are out', '32.3|22|security|Annexe Lobby|ok|Side door left open every night',
      '31.2|5|cleaning|North Washroom|auto|Dustbins overflowing in the washroom', '30|15|internet|home|ok|LAN port in my room is dead',
      '28.9|25|mess|Mess hall|out|Dinner ended before the posted time', '27.7|8|plumbing|North Washroom|ok|Flush not working in the last stall',
      '26.6|18|electrical|home|auto|Fan runs at one speed only', '25.4|28|furniture|Common room|ok|Table tennis table has a wobbly leg',
      '24.3|3|other|Common room|ok|Newspaper stand is missing', '23.1|13|cleaning|South Washroom|late|Floor stays wet and slippery',
      '22|23|plumbing|Annexe Washroom|ok|Tap handle came off', '20.8|6|electrical|North Corridor|ok|Switchboard cover is broken',
      '19.7|16|mess|Mess hall|ok|Not enough plates at breakfast', '18.5|26|internet|Annexe Corridor|ok|No signal on the third floor',
      '17.4|9|furniture|home|no|Please give me a bigger table', '16.2|19|plumbing|South Washroom|ok|Leaking pipe under the basin',
      '15.1|29|cleaning|Annexe Corridor|auto|Broken glass near the stairs', '13.9|1|electrical|home|ok|Plug point is loose in the wall',
      '12.8|11|security|South Lobby|ok|Entry register pen and light missing', '11.6|21|mess|Mess hall|late|Insects near the bread counter',
      '10.5|30|plumbing|Annexe Washroom|ok|Drain cover is broken', '8.2|10|internet|Study hall|ok|Study hall router restarts often',
      '3|20|electrical|South Corridor|wait|Exit sign has no light', '2.4|5|conduct||safe_two|Seniors calling first years out at night',
      '1.9|14|furniture|home|hold|Bed frame creaks and tilts', '1.2|4|plumbing|North Washroom|again|Shower leaking on the second floor',
      '0.7|24|electrical|Annexe Lobby|late_open|Annexe entrance light is dead', '0.25|2|mess|Mess hall|popular|Drinking water tastes of metal',
      '0.12|17|internet|South Corridor|todo|Wi-Fi password stopped working', '0.04|8|cleaning|North Corridor|new|Spilled milk outside room 303'];
  end if;

  -- The place and its team ---------------------------------------------------------------
  admin := private.demo_person(split_part(team[1], '|', 1), split_part(team[1], '|', 2));
  perform private.act_as(admin, t_start);
  c := (public.create_community(case when gated then 'Skyline Meadows' else 'Aravalli Hostel' end,
    case when gated then 'skyline-meadows' else 'aravalli-hostel' end, p_type, case when gated then 'SKY' else 'ARV' end) ->> 'id')::uuid;
  -- Outside contacts are left empty: a real admin must enter and check them.
  update public.memberships set handles_sensitive = false where community_id = c and user_id = admin;

  foreach line in array common loop
    f := string_to_array(line, '|');
    insert into public.locations (community_id, kind, name, is_gate, sort_order) values (c, f[2]::public.location_kind, f[1], f[3] = 'gate', 100);
  end loop;
  for n in 1 .. cardinality(blocks) loop
    insert into public.locations (community_id, kind, name, sort_order, map_shape) values (c, 'block', blocks[n], n,
      jsonb_build_object('x', (n - 1) * 5, 'w', 4, 'floors', case when gated then 5 else 3 end, 'columns', case when gated then 4 else 8 end))
    returning id into block_id;
    insert into public.locations (community_id, parent_id, kind, name, sort_order)
    select c, block_id, v.kind::public.location_kind, v.name, 50 from (values ('common_area', 'Lobby'), ('common_area', 'Corridor'),
      (case when gated then 'asset' else 'common_area' end, case when gated then 'Lift' else 'Washroom' end)) v (kind, name);
    for shift in 1 .. case when gated then 5 else 3 end loop
      insert into public.locations (community_id, parent_id, kind, name, sort_order) values (c, block_id, 'floor', 'Floor ' || shift, shift) returning id into floor_id;
      insert into public.locations (community_id, parent_id, kind, name, sort_order)
      select c, floor_id, 'unit', (shift * 100 + u)::text, u from generate_series(1, case when gated then 4 else 8 end) u;
    end loop;
  end loop;

  for n in 2 .. cardinality(team) loop
    f := string_to_array(team[n], '|');
    person := private.demo_person(f[1], f[2]);
    perform private.act_as(admin, t_start + n * interval '10 minutes');
    code := public.create_invite(c, p_role => f[3]::public.member_role, p_invitee_name => f[2],
      p_category_ids => array(select id from public.categories where community_id = c and key = any (string_to_array(f[4], ',')))) ->> 'code';
    perform private.act_as(person, t_start + n * interval '10 minutes' + interval '5 minutes');
    if public.redeem_invite(code) ->> 'status' is distinct from 'active' then raise exception 'demo: % could not join', f[1]; end if;
    if f[3] = 'manager' then manager := person; end if;
    if f[3] = 'guard' and guard is null then guard := person; end if;
    if f[1] like '%.handler' then handler := person; end if;
    if f[3] = 'staff' then
      staff := staff || (select jsonb_object_agg(k, person) from unnest(string_to_array(f[4], ',')) k);
    end if;
  end loop;
  -- Two handlers, so that a name can be unsealed. Skyline's only sensitive report keeps the second one out.
  perform private.act_as(admin, t_start + interval '3 hours');
  perform public.update_member((select id from public.memberships where community_id = c and user_id = handler), '{"handles_sensitive": true}');
  perform public.update_member((select id from public.memberships where community_id = c and user_id =
    case when gated then private.demo_person('sky.committee', '') else manager end), '{"handles_sensitive": true}');
  update public.categories set default_assignee_id = (staff ->> 'plumbing')::uuid where community_id = c and key = 'plumbing';

  for n in 1 .. cardinality(folk) loop
    f := string_to_array(folk[n], '|');
    select u.id into spot from public.locations b join public.locations fl on fl.parent_id = b.id join public.locations u on u.parent_id = fl.id
    where b.community_id = c and b.name = f[3] and u.name = f[4] and u.kind = 'unit';
    person := private.demo_person(f[1], f[2]);
    perform private.act_as(manager, t_start + interval '4 hours' + n * interval '10 minutes');
    code := public.create_invite(c, p_location => spot, p_residency => f[5]::public.residency_type, p_invitee_name => f[2], p_lives_here => f[6] = 'yes',
      p_stay_ends_on => case when f[7] <> '' then (t_now at time zone 'Asia/Kolkata')::date + f[7]::integer end) ->> 'code';
    perform private.act_as(person, t_start + interval '4 hours' + n * interval '10 minutes' + interval '5 minutes');
    if public.redeem_invite(code) ->> 'status' is distinct from 'active' then raise exception 'demo: % could not join', f[1]; end if;
    residents := residents || person;
    homes := homes || spot;
  end loop;

  -- Everything that happens, in order -------------------------------------------------------
  drop table if exists pg_temp.demo_plan;
  drop table if exists pg_temp.demo_issue;
  create temp table demo_plan (at timestamptz, step serial, issue integer, who uuid, act text, note text);
  create temp table demo_issue (issue integer primary key, id uuid);

  for n in 1 .. cardinality(reports) loop
    f := string_to_array(reports[n], '|');
    at := t_now - f[1]::numeric * interval '1 day';
    reporter := residents[f[2]::integer];
    select k.id, k.key, k.default_priority into cat from public.categories k where k.community_id = c and k.key = f[3];
    select make_interval(mins => ack_minutes), make_interval(mins => resolve_minutes) into ack, fix
    from public.sla_policies where community_id = c and priority = cat.default_priority;
    doer := (staff ->> f[3])::uuid;
    done := fix * case when f[5] = 'late' then 1.2 else 0.3 + (n * 17 % 45) / 100.0 end;

    insert into pg_temp.demo_plan (at, issue, who, act, note) values (at, n, reporter, 'report', null);
    if f[5] = 'no' then
      insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + ack * 0.7, n, manager, 'declined',
        case f[3] when 'noise' then 'We spoke to the people involved. Please call the office if it happens again.' else 'This is outside what the office can provide.' end);
    elsif f[5] = 'out' then
      insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + ack * 0.5, n, reporter, 'withdrawn', null);
    elsif f[5] = 'ack' then
      insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + interval '20 minutes', n, manager, 'acknowledged', null);
    elsif f[5] like 'safe%' then
      insert into pg_temp.demo_plan (at, issue, who, act, note) values
        (at + interval '12 minutes', n, handler, 'acknowledged', null),
        (at + interval '15 minutes', n, handler, 'comment', 'Thank you for telling us. You are not in trouble. Can you say when this last happened?'),
        (at + interval '55 minutes', n, reporter, 'comment', 'Yesterday evening, near the back stairs.'),
        (at + interval '70 minutes', n, handler, 'take', null), (at + interval '75 minutes', n, handler, 'in_progress', null);
    elsif f[5] <> 'new' then
      insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + ack * 0.4, n, manager, 'assign', null);
      if f[5] not in ('todo', 'popular') then
        insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + ack * 0.7, n, doer, 'in_progress', null);
        if n % 5 = 0 then
          insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + ack * 0.75, n, doer, 'internal', 'Carrying a spare from the store room.');
        end if;
      end if;
      if f[5] = 'hold' then
        insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + ack * 0.9, n, doer, 'on_hold', 'Waiting for a part. The shop expects it in two days.');
      end if;
      if f[5] in ('ok', 'auto', 'late', 'wait', 'again') then
        if n % 3 = 0 then
          insert into pg_temp.demo_plan (at, issue, who, act, note) values
            (at + ack * 0.8, n, reporter, 'comment', 'Thanks. I am around after six if you need to come in.'), (at + ack * 0.9, n, doer, 'comment', 'Noted. I will finish it today if I can.');
        end if;
        insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + done, n, doer, 'resolved', case f[3]
          when 'plumbing' then 'Replaced the worn part and checked for leaks.' when 'electrical' then 'Rewired the point and tested it twice.'
          when 'cleaning' then 'Cleaned the whole area and added it to the daily round.' when 'internet' then 'Changed the cable and restarted the router.'
          when 'lift' then 'The service engineer reset the lift. Ran it ten times.' when 'mess' then 'Spoke to the kitchen and checked the next two meals.'
          when 'furniture' then 'Repaired the joint and tightened the screws.' else 'Checked it on site and put it right.' end);
      end if;
      if f[5] in ('ok', 'late') then
        insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + done + (2 + n * 7 % 30) * interval '1 hour', n, reporter, 'closed', null),
          (at + done + (2 + n * 7 % 30) * interval '1 hour' + interval '1 minute', n, reporter, 'rate', (case when f[5] = 'late' then 2 + n % 3 else 4 + n % 2 end)::text);
      elsif f[5] = 'again' then
        insert into pg_temp.demo_plan (at, issue, who, act, note) values (at + done + interval '3 hours', n, reporter, 'reopened', 'It was dry for an hour, then the leak came back.'),
          (at + done + interval '4 hours', n, doer, 'in_progress', null);
      end if;
    end if;
    if f[4] <> 'home' and f[5] in ('popular', 'ok', 'late') and (f[5] = 'popular' or n % 4 = 0) then
      insert into pg_temp.demo_plan (at, issue, who, act, note)
      select at + ack * 0.05 * least(s.position, 6) , n, s.person, 'support', null
      from (select u.person, row_number() over (order by u.o) as position from unnest(residents) with ordinality u (person, o) where u.person <> reporter) s
      where s.position <= case when f[5] = 'popular' then 12 else 2 + n % 3 end;
    end if;
  end loop;
  insert into pg_temp.demo_plan (at, act) select s, 'sweep' from generate_series(t_start + interval '2 days', t_now - interval '2 days', '4 hours') s;
  insert into pg_temp.demo_plan (at, act) select s, 'sweep' from generate_series(t_now - interval '2 days', t_now, '30 minutes') s;
  insert into pg_temp.demo_plan (at, act) select s, 'anchor' from generate_series(date_trunc('day', t_start at time zone 'UTC') at time zone 'UTC' + interval '2 days 18 hours 30 minutes', t_now, '1 day') s;
  insert into pg_temp.demo_plan (at, who, act) values (t_now - interval '6 days', manager, 'notice');

  for r in select p.*, i.id, reports[p.issue] as report from pg_temp.demo_plan p left join pg_temp.demo_issue i using (issue)
    where p.at <= t_now order by p.at, p.step loop
    perform private.act_as(r.who, r.at);
    if r.act = 'sweep' then
      perform private.run_sla_sweep(c);
      perform private.auto_close(c);
      continue;
    elsif r.act = 'anchor' then
      perform private.anchor_ledgers(c);
      continue;
    elsif r.act = 'notice' then
      perform public.post_announcement(c, 'Water tank cleaning on Sunday', 'Water will be off from ten to noon. Please store what you need.');
      continue;
    end if;
    -- The issue may have been made after this loop's query began.
    select id into r.id from pg_temp.demo_issue where issue = r.issue;
    if r.act = 'report' then
      f := string_to_array(r.report, '|');
      spot := case when f[4] = 'home' then homes[f[2]::integer] when f[4] <> '' then coalesce(
        (select l.id from public.locations l where l.community_id = c and l.parent_id is null and l.name = f[4]),
        (select l.id from public.locations l join public.locations b on b.id = l.parent_id where l.community_id = c and b.name || ' ' || l.name = f[4])) end;
      made := public.create_issue(c, f[6], '', (select id from public.categories where community_id = c and key = f[3]), gen_random_uuid(),
        p_location => spot, p_visibility => case when f[4] = 'home' then 'private' else 'community' end::public.issue_visibility,
        p_anonymous => f[5] = 'safe_two' or r.issue % 11 = 0,
        p_exclude => case when f[5] = 'safe' then array[private.demo_person('sky.committee', '')] else '{}' end);
      insert into pg_temp.demo_issue values (r.issue, (made ->> 'id')::uuid);
    elsif r.act in ('assign', 'take') then
      perform public.assign_issue(r.id, case when r.act = 'take' then r.who else (staff ->> split_part(r.report, '|', 3))::uuid end);
    elsif r.act in ('comment', 'internal') then
      perform public.add_comment(r.id, r.note, r.act = 'internal');
    elsif r.act = 'support' then
      perform public.toggle_support(r.id);
    elsif r.act = 'rate' then
      perform public.rate_issue(r.id, r.note::integer);
    else
      perform public.transition_issue(r.id, r.act::public.issue_status, r.note);
    end if;
  end loop;

  -- Gated communities only: someone waiting at the office, and four guest passes ---------------
  if gated then
    perform private.act_as(manager, t_now - interval '5 days');
    code := public.create_invite(c, p_kind => 'poster', p_location => (select id from public.locations where community_id = c and kind = 'block' and name = 'Cedar')) ->> 'code';
    perform private.act_as(private.demo_person('sky.waiting', 'Kiran Joshi'), t_now - interval '2 hours');
    perform public.redeem_invite(code, homes[1], 'tenant');

    perform private.act_as(residents[1], t_now - interval '26 hours');
    perform public.create_guest_pass(c, 'Uncle Raghav', t_now - interval '25 hours', t_now - interval '20 hours', 2);
    pass := public.create_guest_pass(c, 'Meena', t_now - interval '3 hours', t_now + interval '4 hours');
    perform private.act_as(guard, t_now - interval '2 hours');
    perform public.admit_guest((pass ->> 'id')::uuid, (select id from public.locations where community_id = c and name = 'Main gate'));
    perform private.act_as(residents[1], t_now - interval '1 hour');
    perform public.create_guest_pass(c, 'Anil and family', t_now - interval '10 minutes', t_now + interval '8 hours', 4, 'KA 01 AB 1234');
    pass := public.create_guest_pass(c, 'Sofa delivery', t_now + interval '1 day', t_now + interval '27 hours');
    perform public.cancel_guest_pass((pass ->> 'id')::uuid);
  end if;

  -- Old messages have been read, and nobody's phone buzzes for a rehearsal.
  update public.notifications set read_at = created_at + interval '1 hour'
  where created_at < t_now - interval '1 day' and read_at is null and user_id in (select user_id from public.memberships where community_id = c);
  delete from private.jobs where kind = 'push' and (payload ->> 'user_id')::uuid in (select user_id from public.memberships where community_id = c);
  drop table pg_temp.demo_plan;
  drop table pg_temp.demo_issue;
  perform set_config('habitato.building_demo', '', true), set_config('habitato.clock', '', true), set_config('request.jwt.claims', '', true);
  return c;
end $$;

-- Ledgers are never deleted, so an old demo is put away under a new name and a fresh one is built.
create function private.reset_demo(p_community uuid default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare c public.communities; done integer := 0;
begin
  -- The sample data needs the test clock, which API requests cannot use. The scheduler can.
  if session_user = 'authenticator' then raise exception 'NOT_AVAILABLE'; end if;
  if p_community is not null and not exists (select 1 from public.communities where id = p_community and is_demo and archived_at is null) then
    raise exception 'NOT_AVAILABLE';
  end if;
  for c in select * from public.communities where is_demo and archived_at is null and (p_community is null or id = p_community) for update loop
    delete from public.notifications where user_id in (select user_id from public.memberships where community_id = c.id);
    update public.guest_passes set cancelled_at = now() where community_id = c.id and cancelled_at is null;
    update public.invites set revoked_at = now(), invitee_name = null where community_id = c.id and revoked_at is null;
    update public.categories set default_assignee_id = null where community_id = c.id;
    update public.memberships set status = 'suspended', handles_sensitive = false where community_id = c.id;
    update public.communities set archived_at = now(), slug = left(slug, 60) || '-' || to_char(now(), 'YYYYMMDD') || '-' || left(c.id::text, 8) where id = c.id;
    perform private.seed_demo(c.type);
    done := done + 1;
  end loop;
  return done;
end $$;
