# Phase 1 — Lead lifecycle & call logging

What changed, how a call or a site visit now moves a lead, and why nothing
in the Google Sheet / Meta feedback logic needed to change.

## 1. Audit — what already existed (verified on the live database, 18 Dec 2026)

| Thing | What it is today | Kept as is? |
|---|---|---|
| Stages | `new, ongoing, sv_scheduled, sv_done, negotiation_scheduled, negotiation_done, login_process, won, lost` | Yes — no new stage added |
| Call outcomes | `IN, NI, CB, NP, NR, OFF` | Yes |
| "Qualified" | not a stage — the `qualified_at` milestone, stamped by trigger `enqueue_meta_conversion_events` on the first `IN` | Yes |
| "Visited" | the SV Done stage (and anything after it) | Yes |
| Sheet `Lead_status` | computed by `compute_fb_lead_status`, flagged for sync by `set_fb_lead_status` **only when the value changes** | Yes, untouched |
| Meta conversion queue | `meta_conversion_events`, one row per lead per event (unique) — currently empty, CAPI not live | Yes, untouched |
| Project names | e.g. `RIVERDALE_NOV_26` — never renamed or normalised | Yes |

**Conflicts found and how they were resolved (no production behaviour changed without a reason):**

1. The brief asks for a "Qualified" stage. The CRM has none; qualification is a milestone. → IN moves New/Lost to the existing **Ongoing** stage and the database stamps `qualified_at` → Sheet shows **Qualified**. No new stage, so pipeline boards, reports and the Sheet keep working.
2. The site-visit appointment used to live in the follow-up date, so a follow-up call overwrote the visit. → New `sv_date / sv_time` fields hold the appointment; the follow-up stays separate. Existing booked visits are copied across once.
3. The Sheet architecture is fine: one `Lead_status` column, but it is computed from separate facts (stage + milestones), not typed by anyone, and it only re-syncs when it changes. No fix needed.
4. There is no financing field on leads — the "one missing detail" prompt asks for budget, location, purpose, plot size and buying plan. Financing is captured as a Lost reason or visit feedback ("Loan assistance required").

## 2. Transitions (automatic — no stage picker needed)

| Call outcome | From | To | Follow-up |
|---|---|---|---|
| IN | New, Lost (reopen) | Ongoing (Sheet: Qualified) | Next day 11 AM |
| IN + Schedule SV | New, Ongoing, Lost | SV Scheduled + appointment | "Confirm site visit" 2 h before (or evening before) |
| IN + Schedule SV | SV Done or later | stays (repeat visit, milestone kept) | as above |
| IN | any other stage | stays — never downgraded | next day |
| NI | any (not Won for agents) | **Lost** + one-tap reason; visit cleared | none |
| CB | any | stays | the time the customer asked for (required) |
| NP / NR / OFF | any | **stays — never auto-Lost** | 1st: later today · 2nd: tomorrow, other time of day · 3rd+: WhatsApp then call · NR twice: verify number |

| Site visit action (no call needed) | From | To |
|---|---|---|
| Schedule / Reschedule | New, Ongoing, Lost | SV Scheduled (reschedule keeps the stage — no duplicate "Scheduled Visit") |
| Visit done (incl. walk-in, date defaults to today) | below SV Done | SV Done (Sheet: Visited) |
| Visit done + "Booking confirmed" | any | Won (existing booking stage) |
| Did not visit | SV Scheduled | stays SV Scheduled, appointment cleared — **not Visited, not Lost** |
| Cancel visit | SV Scheduled | Ongoing |

Booking protection: an agent cannot mark a Won lead Lost or move it out of Won; an admin can.
Manual stage change stays available under "Notes & more details" (picking SV Scheduled asks for the visit date).

## 3. Verified mapping — employee action → CRM → Sheet → Meta

| Employee action | CRM stage | Sheet `Lead_status` | Meta event (once per lead, ever) |
|---|---|---|---|
| First IN | Ongoing | Qualified | Qualified |
| Repeat IN | unchanged | unchanged → **no Sheet update** | none (already sent) |
| Schedule visit | SV Scheduled | Scheduled Visit | none |
| Reschedule visit | SV Scheduled | unchanged → no update | none |
| Visit done | SV Done | Visited | SiteVisit |
| Booking confirmed | Won | Converted | Booking |
| NI, never qualified | Lost | Not qualified | none |
| NI after qualifying | Lost | Lost | none |
| NP / NR / OFF / CB | unchanged | unchanged | none |
| Missed visit | SV Scheduled | unchanged | none |
| Reopen a Lost lead with IN | Ongoing | Qualified | none (Qualified already sent) |

Duplicate protection: a double tap, a retry after lost signal or a resend all carry the same save id → saved once (tested).
The live Meta mappings were **not** changed.

## 4. Test results

- `node tests/lifecycle.test.mjs` → **169 checks passed**: every outcome × every stage × agent/admin × visit choice (143 combinations, see `tests/matrix.csv`) plus the brief's specific cases.
- `node tests/db_scenarios.mjs` → **18 scenarios passed** on a local PostgreSQL 16 copy of the live tables, RLS rules and triggers (copied verbatim), saving through the real database function as an agent: New+IN→Qualified, Qualified+NP stays, IN+visit→SV Scheduled, walk-in SV Done→Visited, Visited+IN/NP stays, NI→Lost with reason, reschedule without duplicate, missed visit, booking protection, reopen, hidden fields preserved, double-tap saved once, all-or-nothing save, booking, cancel, overdue, existing appointments copied.
- Install script run twice → no errors (safe to re-run).
- Screens checked in light and dark mode (call sheet, site-visit sheet, lead page, nav).
- No fake conversions were sent anywhere: tests ran on a local copy only.

## 5. Supabase impact (free tier)

- Storage: 3 small columns on leads, 4 on activities, 2 indexes → a few KB for the current ~1,000 leads.
- Requests: a call save was 2 requests, now **1**. The lead page updates in place after saving (no reload). Opening the call sheet from Work/Today does 2 tiny reads (that lead's details + its last 8 activities).
- No polling, no Realtime, no Edge Functions, no AI, no new services.
- Sheet sync: unchanged rule — only actual status changes are queued.

## 6. Deploy (in this order)

1. Supabase → SQL Editor → paste `supabase/lead_lifecycle_pack.sql` → Run. It should end with "lead lifecycle pack installed".
2. Upload the app files to `main`; GitHub Actions deploys automatically.
3. On the phone: open the app once, pull down to refresh.
