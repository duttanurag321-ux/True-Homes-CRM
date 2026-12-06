-- ============================================================
-- SHEET "Lead_status" SYNC  (CRM stage -> Intake / Qualified /
-- Converted / Lost / Not qualified)
-- Safe to run more than once. Does not touch lead stages, assignment,
-- or any other data.
-- ============================================================

alter table public.leads
  add column if not exists fb_lead_status text,
  add column if not exists fb_status_pending boolean not null default false;

create index if not exists leads_fb_status_pending_idx
  on public.leads (meta_lead_id) where fb_status_pending = true;

-- The one place the CRM-stage -> sheet-status rule lives.
create or replace function public.compute_fb_lead_status(l public.leads)
returns text
language sql
immutable
as $$
  select case
    -- Closed as lost: "Lost" if the lead had ever been genuinely
    -- interested / qualified or visited, otherwise "Not qualified".
    when l.status = 'lost' then
      case when l.qualified_at is not null or l.site_visit_at is not null
                or l.booking_at is not null then 'Lost'
           else 'Not qualified' end
    -- Site visit done, anything after it, or a booking.
    when l.status in ('sv_done','negotiation_scheduled','negotiation_done','login_process','won')
         or l.site_visit_at is not null or l.booking_at is not null then 'Converted'
    -- Interested on a call, or a site visit is scheduled.
    when l.status = 'sv_scheduled' or l.qualified_at is not null
         or l.call_status = 'IN' then 'Qualified'
    -- Told us they are not interested.
    when l.call_status = 'NI' then 'Not qualified'
    else 'Intake'
  end
$$;

create or replace function public.set_fb_lead_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.meta_lead_id is null or btrim(new.meta_lead_id) = '' then
    return new;
  end if;
  new.fb_lead_status := public.compute_fb_lead_status(new);
  if tg_op = 'INSERT' or new.fb_lead_status is distinct from old.fb_lead_status then
    new.fb_status_pending := true;
  end if;
  return new;
end;
$$;

-- Named "zz" so it fires AFTER the existing trigger that stamps
-- qualified_at / site_visit_at / booking_at.
drop trigger if exists trg_zz_set_fb_lead_status on public.leads;
create trigger trg_zz_set_fb_lead_status
  before insert or update on public.leads
  for each row execute function public.set_fb_lead_status();

-- One-time catch-up for Facebook leads already in the CRM, so their sheet
-- rows move off "CREATED". Triggers are paused so nothing else changes
-- (no updated_at bump, no events).
alter table public.leads disable trigger user;
update public.leads l
   set fb_lead_status = public.compute_fb_lead_status(l),
       fb_status_pending = true
 where l.meta_lead_id is not null and btrim(l.meta_lead_id) <> ''
   and l.fb_lead_status is null;
alter table public.leads enable trigger user;
