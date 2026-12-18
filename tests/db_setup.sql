-- Local replica of the live Supabase pieces this phase touches (verified 2026-12-18)
create role authenticated nologin; create role anon nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
create table public.profiles (id uuid primary key, role text not null default 'agent', full_name text);
create or replace function public.is_admin() returns boolean language sql security definer set search_path = public stable as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;
create table public.leads (
  id uuid primary key default gen_random_uuid(), name text not null, phone text not null, source text, profession text,
  budget_min numeric, budget_max numeric, sqft numeric, katha numeric, location_preference text, purpose text, notes text,
  status text not null default 'new', call_status text, next_action text, next_followup_date date, next_followup_time time,
  last_contacted_at timestamptz, created_by uuid, assigned_to uuid, origin text not null default 'app',
  meta_lead_id text, qualified_at timestamptz, site_visit_at timestamptz, booking_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  project text, form_answers jsonb, budget_answer text, visit_plan text, buying_plan text,
  fb_lead_status text, fb_status_pending boolean not null default false, whatsapp_number text, enquiry_number int not null default 1);
create table public.activities (id uuid primary key default gen_random_uuid(), lead_id uuid not null references public.leads(id) on delete cascade,
  user_id uuid not null references public.profiles(id), type text not null default 'call', call_outcome text, stage_at_time text, next_action text,
  followup_date date, followup_time time, notes text, created_at timestamptz not null default now());
create table public.meta_conversion_events (id uuid primary key default gen_random_uuid(), lead_id uuid not null references public.leads(id) on delete cascade,
  event_type text not null, status text not null default 'pending', created_at timestamptz default now(), unique (lead_id, event_type));
alter table public.leads enable row level security; alter table public.activities enable row level security;
create policy l_sel on public.leads for select using (assigned_to = auth.uid() or public.is_admin());
create policy l_upd on public.leads for update using (assigned_to = auth.uid() or public.is_admin());
create policy a_sel on public.activities for select using (user_id = auth.uid() or public.is_admin());
create policy a_ins on public.activities for insert with check (user_id = auth.uid());
grant select, insert, update on public.leads, public.activities to authenticated;
grant usage on schema public to authenticated;
-- live trigger functions, copied verbatim from the live database
create function public.touch_updated_at() returns trigger as $$ begin new.updated_at = now(); return new; end; $$ language plpgsql;
create trigger leads_touch_updated_at before update on public.leads for each row execute procedure public.touch_updated_at();
CREATE OR REPLACE FUNCTION public.enqueue_meta_conversion_events() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$ begin if new.call_status = 'IN' and (old.call_status is distinct from 'IN') then if new.qualified_at is null then new.qualified_at := now(); end if; insert into public.meta_conversion_events (lead_id, event_type) values (new.id, 'Qualified') on conflict (lead_id, event_type) do nothing; end if; if new.status = 'sv_done' and (old.status is distinct from 'sv_done') then if new.site_visit_at is null then new.site_visit_at := now(); end if; insert into public.meta_conversion_events (lead_id, event_type) values (new.id, 'SiteVisit') on conflict (lead_id, event_type) do nothing; end if; if new.status = 'won' and (old.status is distinct from 'won') then if new.booking_at is null then new.booking_at := now(); end if; insert into public.meta_conversion_events (lead_id, event_type) values (new.id, 'Booking') on conflict (lead_id, event_type) do nothing; end if; return new; end; $function$;
create trigger trg_enqueue_meta_conversion_events before update on public.leads for each row execute function public.enqueue_meta_conversion_events();
CREATE OR REPLACE FUNCTION public.compute_fb_lead_status(l leads) RETURNS text LANGUAGE sql IMMUTABLE AS $function$ select case when l.status = 'lost' then case when l.qualified_at is not null or l.site_visit_at is not null or l.booking_at is not null then 'Lost' else 'Not qualified' end when l.status = 'won' or l.booking_at is not null then 'Converted' when l.status = 'sv_scheduled' then 'Scheduled Visit' when l.status in ('sv_done','negotiation_scheduled','negotiation_done','login_process') or l.site_visit_at is not null then 'Visited' when l.qualified_at is not null or l.call_status = 'IN' then 'Qualified' when l.call_status = 'NI' then 'Not qualified' else 'Intake' end $function$;
create function public.set_fb_lead_status() returns trigger language plpgsql set search_path = public as $$
begin if new.meta_lead_id is null or btrim(new.meta_lead_id) = '' then return new; end if;
  new.fb_lead_status := public.compute_fb_lead_status(new);
  if tg_op = 'INSERT' or new.fb_lead_status is distinct from old.fb_lead_status then new.fb_status_pending := true; end if; return new; end; $$;
create trigger trg_zz_set_fb_lead_status before insert or update on public.leads for each row execute function public.set_fb_lead_status();
-- people
insert into public.profiles values ('00000000-0000-0000-0000-00000000000a','agent','Agent A'),('00000000-0000-0000-0000-00000000000b','agent','Agent B'),('00000000-0000-0000-0000-0000000000ad','admin','Admin');
-- an existing SV Scheduled lead from before the update (visit date = follow-up date)
insert into public.leads (id,name,phone,status,call_status,next_followup_date,next_followup_time,assigned_to,meta_lead_id,qualified_at,project)
values ('10000000-0000-0000-0000-000000000099','Old SV','9000000099','sv_scheduled','IN','2026-12-20','11:00','00000000-0000-0000-0000-00000000000a','m99',now(),'RIVERDALE_NOV_26');
update public.leads set fb_status_pending=false;
