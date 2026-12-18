-- ============================================================
-- PHASE 1: Lead lifecycle (call logging + site visits)
-- Safe to run more than once. ONLY ADDS things:
--   * leads.sv_date / sv_time  - the site-visit appointment, kept separate
--                                from the follow-up call date
--   * leads.lost_reason        - why a customer was marked Lost
--   * activities.client_id     - stops a double-tap / network retry saving twice
--   * activities.reason        - lost reason / visit result / visit feedback
--   * activities.visit_date/_time - the appointment a visit entry refers to
--   * log_lead_event()         - saves the activity AND the lead change in one
--                                transaction (both or neither)
-- Does NOT change: stages, call outcome codes, compute_fb_lead_status (Google
-- Sheet "Lead_status" values), the Meta conversion trigger, RLS policies,
-- assignment, or any existing data except copying current SV appointment
-- dates into the new sv_date column (see step 3).
-- ============================================================

-- 1. Columns --------------------------------------------------------------
alter table public.leads
  add column if not exists sv_date date,
  add column if not exists sv_time time,
  add column if not exists lost_reason text;

alter table public.activities
  add column if not exists client_id uuid,
  add column if not exists reason text,
  add column if not exists visit_date date,
  add column if not exists visit_time time;

create unique index if not exists activities_client_id_key
  on public.activities (client_id) where client_id is not null;

create index if not exists leads_sv_date_idx
  on public.leads (sv_date) where sv_date is not null;

-- 2. One-step save ----------------------------------------------------------
-- Runs with the CALLER's permissions (security invoker), so every existing
-- RLS rule still applies: an agent can only log against leads they may edit.
-- p_activity: the activity row (type, call_outcome, stage_at_time, next_action,
--             followup_date, followup_time, notes, client_id, reason,
--             visit_date, visit_time)
-- p_lead:     ONLY the lead fields that should change. Keys that are not
--             present are left exactly as they are (hidden fields are never
--             blanked).
create or replace function public.log_lead_event(p_lead_id uuid, p_activity jsonb, p_lead jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client uuid := nullif(p_activity->>'client_id', '')::uuid;
  v_act public.activities;
  v_lead public.leads;
begin
  -- Same save sent twice (double tap, retry after a dropped connection):
  -- do nothing the second time, just return the current state.
  if v_client is not null then
    select * into v_act from public.activities where client_id = v_client;
    if found then
      select * into v_lead from public.leads where id = p_lead_id;
      return jsonb_build_object('duplicate', true, 'activity', to_jsonb(v_act), 'lead', to_jsonb(v_lead));
    end if;
  end if;

  update public.leads l set
    status             = case when p_lead ? 'status' then p_lead->>'status' else l.status end,
    call_status        = case when p_lead ? 'call_status' then p_lead->>'call_status' else l.call_status end,
    next_action        = case when p_lead ? 'next_action' then p_lead->>'next_action' else l.next_action end,
    next_followup_date = case when p_lead ? 'next_followup_date' then (p_lead->>'next_followup_date')::date else l.next_followup_date end,
    next_followup_time = case when p_lead ? 'next_followup_time' then (p_lead->>'next_followup_time')::time else l.next_followup_time end,
    sv_date            = case when p_lead ? 'sv_date' then (p_lead->>'sv_date')::date else l.sv_date end,
    sv_time            = case when p_lead ? 'sv_time' then (p_lead->>'sv_time')::time else l.sv_time end,
    lost_reason        = case when p_lead ? 'lost_reason' then p_lead->>'lost_reason' else l.lost_reason end,
    location_preference= case when p_lead ? 'location_preference' then p_lead->>'location_preference' else l.location_preference end,
    purpose            = case when p_lead ? 'purpose' then p_lead->>'purpose' else l.purpose end,
    budget_max         = case when p_lead ? 'budget_max' then (p_lead->>'budget_max')::numeric else l.budget_max end,
    katha              = case when p_lead ? 'katha' then (p_lead->>'katha')::numeric else l.katha end,
    sqft               = case when p_lead ? 'sqft' then (p_lead->>'sqft')::numeric else l.sqft end,
    buying_plan        = case when p_lead ? 'buying_plan' then p_lead->>'buying_plan' else l.buying_plan end,
    -- a visit date is only ever filled in once (first real visit); the
    -- existing Meta trigger stamps it otherwise
    site_visit_at      = case when p_lead ? 'site_visit_at' and l.site_visit_at is null
                              then (p_lead->>'site_visit_at')::timestamptz else l.site_visit_at end,
    last_contacted_at  = case when (p_lead->>'touch_contacted') = 'true' then now() else l.last_contacted_at end,
    updated_at         = now()
  where l.id = p_lead_id
  returning * into v_lead;

  if not found then
    raise exception 'Lead not found, or you are not allowed to update it';
  end if;

  begin
    insert into public.activities (lead_id, user_id, type, call_outcome, stage_at_time, next_action,
                                   followup_date, followup_time, notes, client_id, reason, visit_date, visit_time)
    values (p_lead_id, auth.uid(), coalesce(nullif(p_activity->>'type', ''), 'call'),
            nullif(p_activity->>'call_outcome', ''), nullif(p_activity->>'stage_at_time', ''),
            nullif(p_activity->>'next_action', ''),
            nullif(p_activity->>'followup_date', '')::date, nullif(p_activity->>'followup_time', '')::time,
            nullif(p_activity->>'notes', ''), v_client, nullif(p_activity->>'reason', ''),
            nullif(p_activity->>'visit_date', '')::date, nullif(p_activity->>'visit_time', '')::time)
    returning * into v_act;
  exception when unique_violation then
    -- two identical saves arrived at the same moment: undo this one entirely
    raise exception 'duplicate_save' using errcode = 'P0001';
  end;

  return jsonb_build_object('duplicate', false, 'activity', to_jsonb(v_act), 'lead', to_jsonb(v_lead));
end;
$$;

revoke all on function public.log_lead_event(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.log_lead_event(uuid, jsonb, jsonb) to authenticated;

-- 3. Existing appointments ------------------------------------------------
-- Until now a scheduled visit's date WAS the follow-up date. Copy it into
-- the new appointment field so nothing already booked disappears. Triggers
-- are paused so this changes nothing else (no Sheet/Meta/notification side
-- effects, no updated_at bump).
alter table public.leads disable trigger user;
update public.leads
   set sv_date = next_followup_date,
       sv_time = next_followup_time
 where status = 'sv_scheduled'
   and sv_date is null
   and next_followup_date is not null;
alter table public.leads enable trigger user;

-- Done.
select 'lead lifecycle pack installed' as result;
