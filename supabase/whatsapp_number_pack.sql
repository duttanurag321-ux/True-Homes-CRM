-- Adds an optional WhatsApp number to each lead. Safe to run more than once.
alter table public.leads add column if not exists whatsapp_number text;
