/**
 * Broker CRM — Automatic Lead Importer
 * ------------------------------------
 * Watches every tab in this Google Sheet (Facebook can drop leads into
 * Sheet1, Sheet2, or several tabs at once depending on which form/ad
 * they came through) and pushes every new row into the Supabase `leads`
 * table as an UNASSIGNED lead in the app's Lead Pool — dedups by phone
 * and Meta Lead ID, and marks each row as imported so it's never
 * processed twice. Assigning leads to agents (specific agent or round
 * robin) happens from the Lead Pool screen in the app itself, not from
 * this script — that way it always uses your current agent list and
 * each agent's "Receiving Leads" toggle.
 *
 * SETUP (one-time)
 * 1. Open your Google Sheet → Extensions → Apps Script.
 * 2. Delete anything in Code.gs and paste this whole file in.
 * 3. Project Settings (gear icon) → Script Properties → add:
 *      SUPABASE_URL              = https://xxxxx.supabase.co
 *      SUPABASE_SERVICE_ROLE_KEY = (Supabase → Project Settings → API → service_role key)
 *    Never put the service_role key anywhere in the sheet, the frontend,
 *    or a public repo — it bypasses all security rules, by design, so
 *    the importer can write leads. Script Properties keeps it private to
 *    this script.
 * 4. If you have a tab that is NOT a lead sheet (e.g. a "Notes" or
 *    "Summary" tab) and you'd rather it be skipped outright instead of
 *    just being silently ignored (see how sheets are chosen, below),
 *    add its exact tab name to SHEETS_TO_SKIP.
 * 5. Update COLUMN_ALIASES below if your header names differ from the
 *    guesses (name/phone especially — those are required per sheet).
 * 6. Run `importNewLeads` once manually (Run ▶ button, pick
 *    importNewLeads) and grant the permissions it asks for. Check the
 *    Execution log for a per-sheet summary.
 * 7. Run `setupTrigger` once — this schedules importNewLeads to run
 *    automatically every 5 minutes from then on. That's it.
 *
 * HOW MULTIPLE TABS ARE HANDLED
 * Every run scans EVERY tab in this spreadsheet. A tab is treated as a
 * lead sheet if it has recognizable Name and Phone columns (per
 * COLUMN_ALIASES below) — if it doesn't, that tab is just skipped, no
 * error, nothing to configure. This means: if Facebook starts dropping
 * leads into a brand-new "Sheet3" tomorrow, nothing needs to change
 * here — the next run picks it up automatically, as long as its header
 * row has Name and Phone columns like your other tabs.
 */

// Exact tab names to skip entirely, even if they happen to have
// Name/Phone-like columns (rare, but here as a safety valve). Leave
// empty ([]) to scan every tab, which is fine for most setups.
const SHEETS_TO_SKIP = []

// Header names this script writes/reads for its own bookkeeping. If a
// sheet doesn't have these columns yet, they're added automatically the
// first time the script runs.
const COL_IMPORTED = 'Imported'
const COL_IMPORTED_AT = 'Imported At'

// Left side = what the script looks for in your header row (case
// insensitive, first match wins). Add alternates if your sheet uses
// different wording — e.g. Facebook's native Sheets export usually uses
// "full_name" / "phone_number".
const COLUMN_ALIASES = {
  name: ['name', 'full name', 'full_name', 'lead name'],
  // Locked to your exact column header on purpose — every one of your
  // sheets uses "Mobile Number" specifically, so this no longer
  // matches "phone", "phone number", "contact number", etc., even if
  // a sheet happens to have one of those too.
  phone: ['mobile number'],
  // Optional — only some forms ask for it. Exact header names only.
  whatsapp: ['whatsapp number', 'whatsapp_number', 'whatsapp no', 'whatsapp', 'whats app number', 'whatsapp contact number'],
  notes: ['notes', 'message', 'comments', 'query'],
  source: ['source', 'campaign', 'ad name'],
  // Meta/Facebook attribution — these match the exact column names
  // Facebook Lead Ads writes into the sheet. Carried straight through
  // onto the lead in Supabase so it's never lost, and so the CRM can
  // later send Conversions API events back to Meta using it.
  metaLeadId: ['id', 'lead id', 'lead_id'],
  metaCreatedTime: ['created_time', 'created time'],
  metaAdId: ['ad_id', 'ad id'],
  metaAdName: ['ad_name', 'ad name'],
  metaAdsetId: ['adset_id', 'ad set id', 'adset id'],
  metaAdsetName: ['adset_name', 'ad set name', 'adset name'],
  metaCampaignId: ['campaign_id', 'campaign id'],
  metaCampaignName: ['campaign_name', 'campaign name'],
  metaFormId: ['form_id', 'form id'],
  metaFormName: ['form_name', 'form name'],
  metaIsOrganic: ['is_organic', 'is organic', 'organic'],
  metaPlatform: ['platform']
}

// Header of the funnel-status column in your sheets (case-insensitive).
const LEAD_STATUS_HEADERS = ['lead_status', 'lead status']

const DEFAULT_SOURCE = 'Facebook Ads' // must match a value in src/lib/constants.js LEAD_SOURCES

function importNewLeads() {
  const props = PropertiesService.getScriptProperties()
  const SUPABASE_URL = props.getProperty('SUPABASE_URL')
  const SERVICE_KEY = props.getProperty('SUPABASE_SERVICE_ROLE_KEY')

  if (!SUPABASE_URL || !SERVICE_KEY) {
    Logger.log('ERROR: Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Script Properties first.')
    return
  }

  const sheets = SpreadsheetApp.getActiveSpreadsheet()
    .getSheets()
    .filter((s) => SHEETS_TO_SKIP.indexOf(s.getName()) === -1)

  if (sheets.length === 0) {
    Logger.log('No sheets to scan (check SHEETS_TO_SKIP).')
    return
  }

  // Fetched once per run, reused across every tab — no need to look it
  // up per sheet.
  const adminId = fetchAdminId(SUPABASE_URL, SERVICE_KEY)

  const totals = { imported: 0, skippedDuplicate: 0, skippedInvalid: 0, failed: 0, sheetsScanned: 0, sheetsIgnored: 0 }

  for (const sheet of sheets) {
    const result = importFromSheet(sheet, SUPABASE_URL, SERVICE_KEY, adminId)
    if (result.ignored) {
      totals.sheetsIgnored++
      continue
    }
    totals.sheetsScanned++
    totals.imported += result.imported
    totals.skippedDuplicate += result.skippedDuplicate
    totals.skippedInvalid += result.skippedInvalid
    totals.failed += result.failed
  }

  // After importing, push any CRM stage changes back to the sheet's
  // Lead_status column. Wrapped so a problem here can never stop imports.
  try {
    syncLeadStatusToSheet(SUPABASE_URL, SERVICE_KEY)
  } catch (err) {
    Logger.log('Lead_status sync failed (imports are unaffected): ' + err)
  }

  Logger.log(
    `Import run complete across ${totals.sheetsScanned} sheet(s) (${totals.sheetsIgnored} tab(s) had no Name/Phone columns and were skipped) — ` +
      `imported: ${totals.imported}, duplicates skipped: ${totals.skippedDuplicate}, invalid skipped: ${totals.skippedInvalid}, failed: ${totals.failed}`
  )
}

/** Imports new leads from a single sheet/tab. Returns { ignored: true } if this tab isn't a lead sheet at all. */
function importFromSheet(sheet, SUPABASE_URL, SERVICE_KEY, adminId) {
  const sheetLabel = sheet.getName()
  const lastCol = sheet.getLastColumn()
  if (lastCol === 0) return { ignored: true } // completely empty tab

  let headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0]

  const nameCol = findColumn(headerRow, COLUMN_ALIASES.name)
  const phoneCol = findColumn(headerRow, COLUMN_ALIASES.phone)

  if (nameCol === -1 || phoneCol === -1) {
    // Not a lead sheet (or headers don't match yet) — quietly skip. This
    // is what lets new/unrelated tabs coexist without any setup.
    return { ignored: true }
  }

  const { headerRow: updatedHeaderRow, colIndex } = ensureBookkeepingColumns(sheet, headerRow)
  headerRow = updatedHeaderRow

  const lastRow = sheet.getLastRow()
  if (lastRow < 2) return { ignored: false, imported: 0, skippedDuplicate: 0, skippedInvalid: 0, failed: 0 }

  const range = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn())
  const values = range.getValues()

  const notesCol = findColumn(headerRow, COLUMN_ALIASES.notes)
  const whatsappCol = findColumn(headerRow, COLUMN_ALIASES.whatsapp)
  const sourceCol = findColumn(headerRow, COLUMN_ALIASES.source)

  // Meta attribution columns — all optional; a sheet without them (e.g.
  // your manual, non-Facebook sheet) just won't populate these fields.
  const metaCols = {}
  for (const key of Object.keys(COLUMN_ALIASES)) {
    if (key.indexOf('meta') === 0) metaCols[key] = findColumn(headerRow, COLUMN_ALIASES[key])
  }

  // Form questions — any column whose header ends in "?" is treated as
  // a question the lead answered on the Facebook form (e.g. "What's
  // your budget?", "When are you looking to buy?"). Different forms
  // can have different questions, or none at all — whatever's actually
  // in this sheet's header row is what gets captured, nothing hardcoded.
  //
  // Three specific ones (budget / site visit plan / buying plan) get
  // pulled out separately instead of lumped in with the rest — the CRM
  // shows those right under the lead's name, since they're the ones
  // that matter most at a glance. Matched by keyword, so it doesn't
  // matter how each form phrases its exact question.
  const questionCols = []
  let budgetCol = -1,
    visitPlanCol = -1,
    buyingPlanCol = -1
  headerRow.forEach((h, idx) => {
    const label = String(h || '').trim()
    if (!label.endsWith('?')) return
    const lower = label.toLowerCase()
    if (budgetCol === -1 && lower.indexOf('budget') !== -1) {
      budgetCol = idx
    } else if (visitPlanCol === -1 && lower.indexOf('visit') !== -1) {
      visitPlanCol = idx
    } else if (buyingPlanCol === -1 && (lower.indexOf('buy') !== -1 || lower.indexOf('purchase') !== -1)) {
      buyingPlanCol = idx
    } else {
      questionCols.push({ label, idx })
    }
  })

  let imported = 0,
    skippedDuplicate = 0,
    skippedInvalid = 0,
    failed = 0

  for (let i = 0; i < values.length; i++) {
    const sheetRow = i + 2 // 1-indexed + header row
    const row = values[i]

    if (String(row[colIndex.imported] || '').trim() !== '') continue // already processed

    const name = String(row[nameCol] || '').trim()
    const rawPhone = String(row[phoneCol] || '').trim()
    const phoneDigits = rawPhone.replace(/\D/g, '').slice(-10)

    if (!name || phoneDigits.length < 10) {
      sheet.getRange(sheetRow, colIndex.imported + 1).setValue('Skipped — invalid name/phone')
      skippedInvalid++
      continue
    }

    try {
      if (leadExists(SUPABASE_URL, SERVICE_KEY, phoneDigits)) {
        sheet.getRange(sheetRow, colIndex.imported + 1).setValue('Duplicate — already in CRM')
        skippedDuplicate++
        continue
      }

      const notes = notesCol !== -1 ? String(row[notesCol] || '').trim() : ''
      const source = sourceCol !== -1 && row[sourceCol] ? String(row[sourceCol]).trim() : DEFAULT_SOURCE
      const metaFields = buildMetaFields(row, metaCols)
      // WhatsApp number (only on forms that ask for it). Facebook often
      // prefixes numbers with "p:" — strip that; keep it only if it has
      // at least 10 digits.
      let whatsappNumber = null
      if (whatsappCol !== -1 && row[whatsappCol] !== '' && row[whatsappCol] != null) {
        const rawWa = String(row[whatsappCol]).trim().replace(/^p:/i, '').trim()
        if (rawWa.replace(/\D/g, '').length >= 10) whatsappNumber = rawWa
      }
      const formAnswers = buildFormAnswers(row, questionCols)
      const budgetAnswer = budgetCol !== -1 && row[budgetCol] !== '' ? String(row[budgetCol]).trim() : null
      const visitPlan = visitPlanCol !== -1 && row[visitPlanCol] !== '' ? String(row[visitPlanCol]).trim() : null
      const buyingPlan = buyingPlanCol !== -1 && row[buyingPlanCol] !== '' ? String(row[buyingPlanCol]).trim() : null

      if (metaFields.meta_lead_id && metaLeadIdExists(SUPABASE_URL, SERVICE_KEY, metaFields.meta_lead_id)) {
        sheet.getRange(sheetRow, colIndex.imported + 1).setValue('Duplicate — Meta Lead ID already in CRM')
        skippedDuplicate++
        continue
      }

      // Left unassigned on purpose — it lands in the Lead Pool, and an
      // admin assigns it (specific agent or Round Robin) from there.
      // Also left with no follow-up date: it sits in "New Leads" until
      // the assigned agent logs the first call, same as any other lead.
      const payload = Object.assign(
        {
          name,
          phone: rawPhone,
          source,
          notes: notes || null,
          status: 'new',
          call_status: null, // no calls made yet — CRM shows this as "No calls yet", i.e. pending
          next_action: null,
          next_followup_date: null,
          origin: 'facebook',
          // The sheet tab's own name IS the project name — rename a tab
          // to "Green Valley" and every lead from it is tagged Green
          // Valley. New tabs for new campaigns need zero setup here.
          // Tabs still on a default name (Sheet1, Sheet2...) are left
          // blank rather than saving a meaningless "Sheet1" as a project.
          project: isDefaultSheetName(sheetLabel) ? null : sheetLabel,
          form_answers: Object.keys(formAnswers).length ? formAnswers : null,
          budget_answer: budgetAnswer,
          visit_plan: visitPlan,
          buying_plan: buyingPlan,
          assigned_to: null,
          created_by: adminId
        },
        metaFields
      )

      // Only sent when present, so sheets without this column keep working
      // exactly as before.
      if (whatsappNumber) payload.whatsapp_number = whatsappNumber

      insertLead(SUPABASE_URL, SERVICE_KEY, payload)

      sheet.getRange(sheetRow, colIndex.imported + 1).setValue('TRUE')
      sheet.getRange(sheetRow, colIndex.importedAt + 1).setValue(new Date())
      imported++
    } catch (err) {
      // Never let one bad row stop the rest of the batch.
      sheet.getRange(sheetRow, colIndex.imported + 1).setValue('ERROR — ' + String(err).slice(0, 200))
      Logger.log(`[${sheetLabel}] Row ${sheetRow} failed: ${err}`)
      failed++
    }
  }

  if (imported || skippedDuplicate || skippedInvalid || failed) {
    Logger.log(
      `[${sheetLabel}] imported: ${imported}, duplicates skipped: ${skippedDuplicate}, invalid skipped: ${skippedInvalid}, failed: ${failed}`
    )
  }

  return { ignored: false, imported, skippedDuplicate, skippedInvalid, failed }
}

/** Adds Imported / Imported At columns if missing, returns their positions. */
function ensureBookkeepingColumns(sheet, headerRow) {
  function ensure(name) {
    let idx = headerRow.findIndex((h) => String(h).trim().toLowerCase() === name.toLowerCase())
    if (idx === -1) {
      sheet.getRange(1, headerRow.length + 1).setValue(name)
      headerRow.push(name)
      idx = headerRow.length - 1
    }
    return idx
  }

  const imported = ensure(COL_IMPORTED)
  const importedAt = ensure(COL_IMPORTED_AT)
  return { headerRow, colIndex: { imported, importedAt } }
}

/** True for untouched default tab names like "Sheet1" / "Copy of Sheet 2" — those aren't real project names. */
function isDefaultSheetName(name) {
  return /^(copy of\s+)?sheet\s*\d*$/i.test(String(name || '').trim())
}

function findColumn(headerRow, aliases) {
  for (const alias of aliases) {
    const idx = headerRow.findIndex((h) => String(h).trim().toLowerCase() === alias.toLowerCase())
    if (idx !== -1) return idx
  }
  return -1
}

/** Reads every "...?"-headed column that has a non-empty answer in this row. */
function buildFormAnswers(row, questionCols) {
  const answers = {}
  questionCols.forEach(({ label, idx }) => {
    const val = row[idx]
    if (val !== '' && val !== null && val !== undefined) {
      answers[label] = String(val).trim()
    }
  })
  return answers
}

/** Reads whichever Meta attribution columns exist in this row into the Supabase field names. */
function buildMetaFields(row, metaCols) {
  const get = (col) => (col !== -1 && row[col] !== '' && row[col] != null ? String(row[col]).trim() : null)

  const isOrganicRaw = get(metaCols.metaIsOrganic)
  let isOrganic = null
  if (isOrganicRaw !== null) {
    isOrganic = ['true', 'yes', '1'].indexOf(isOrganicRaw.toLowerCase()) !== -1
  }

  let createdTime = null
  const createdRaw = metaCols.metaCreatedTime !== -1 ? row[metaCols.metaCreatedTime] : null
  if (createdRaw) {
    const d = createdRaw instanceof Date ? createdRaw : new Date(createdRaw)
    if (!isNaN(d.getTime())) createdTime = d.toISOString()
  }

  return {
    meta_lead_id: get(metaCols.metaLeadId),
    meta_created_time: createdTime,
    meta_ad_id: get(metaCols.metaAdId),
    meta_ad_name: get(metaCols.metaAdName),
    meta_adset_id: get(metaCols.metaAdsetId),
    meta_adset_name: get(metaCols.metaAdsetName),
    meta_campaign_id: get(metaCols.metaCampaignId),
    meta_campaign_name: get(metaCols.metaCampaignName),
    meta_form_id: get(metaCols.metaFormId),
    meta_form_name: get(metaCols.metaFormName),
    meta_is_organic: isOrganic,
    meta_platform: get(metaCols.metaPlatform)
  }
}

// ---- Supabase REST helpers -------------------------------------------

function supabaseHeaders(serviceKey, extra) {
  return Object.assign(
    {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
      'Content-Type': 'application/json'
    },
    extra || {}
  )
}

function leadExists(url, key, phoneDigits) {
  const resp = UrlFetchApp.fetch(
    `${url}/rest/v1/leads?select=id&phone_digits=eq.${encodeURIComponent(phoneDigits)}&limit=1`,
    { method: 'get', headers: supabaseHeaders(key), muteHttpExceptions: true }
  )
  if (resp.getResponseCode() >= 300) throw new Error('Dedup check failed: ' + resp.getContentText())
  const data = JSON.parse(resp.getContentText())
  return Array.isArray(data) && data.length > 0
}

function metaLeadIdExists(url, key, metaLeadId) {
  const resp = UrlFetchApp.fetch(
    `${url}/rest/v1/leads?select=id&meta_lead_id=eq.${encodeURIComponent(metaLeadId)}&limit=1`,
    { method: 'get', headers: supabaseHeaders(key), muteHttpExceptions: true }
  )
  if (resp.getResponseCode() >= 300) throw new Error('Meta Lead ID dedup check failed: ' + resp.getContentText())
  const data = JSON.parse(resp.getContentText())
  return Array.isArray(data) && data.length > 0
}

function fetchAdminId(url, key) {
  const resp = UrlFetchApp.fetch(`${url}/rest/v1/profiles?select=id&role=eq.admin&order=created_at.asc&limit=1`, {
    method: 'get',
    headers: supabaseHeaders(key),
    muteHttpExceptions: true
  })
  if (resp.getResponseCode() >= 300) {
    Logger.log('Could not fetch admin id, leads will be created_by = the assigned agent instead: ' + resp.getContentText())
    return null
  }
  const data = JSON.parse(resp.getContentText())
  return data && data[0] ? data[0].id : null
}

function insertLead(url, key, payload) {
  const resp = UrlFetchApp.fetch(`${url}/rest/v1/leads`, {
    method: 'post',
    headers: supabaseHeaders(key, { Prefer: 'return=minimal' }),
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  })
  if (resp.getResponseCode() >= 300) throw new Error('Insert failed: ' + resp.getContentText())
}

// ---- CRM -> Sheet "Lead_status" sync ------------------------------------

/**
 * Writes the CRM's funnel status (Intake / Qualified / Converted / Lost /
 * Not qualified) into each Facebook lead's Lead_status cell, matching the
 * row by the Meta lead ID in the "id" column. Only leads whose status
 * changed since the last sync are fetched (a tiny query), and each is
 * marked done only after its cell is written.
 */
function syncLeadStatusToSheet(SUPABASE_URL, SERVICE_KEY) {
  const resp = UrlFetchApp.fetch(
    `${SUPABASE_URL}/rest/v1/leads?select=meta_lead_id,fb_lead_status&fb_status_pending=eq.true&meta_lead_id=not.is.null&limit=150`,
    { method: 'get', headers: supabaseHeaders(SERVICE_KEY), muteHttpExceptions: true }
  )
  if (resp.getResponseCode() >= 300) throw new Error('Fetching pending statuses failed: ' + resp.getContentText())
  const pending = JSON.parse(resp.getContentText())
  if (!pending.length) return

  // meta_lead_id -> status wanted
  const want = {}
  pending.forEach((p) => {
    if (p.meta_lead_id && p.fb_lead_status) want[String(p.meta_lead_id).trim()] = p.fb_lead_status
  })

  const done = {} // meta_lead_id -> status that was written (or already there)
  const sheets = SpreadsheetApp.getActiveSpreadsheet()
    .getSheets()
    .filter((s) => SHEETS_TO_SKIP.indexOf(s.getName()) === -1)

  for (const sheet of sheets) {
    const lastCol = sheet.getLastColumn()
    const lastRow = sheet.getLastRow()
    if (lastCol === 0 || lastRow < 2) continue
    const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    const idCol = findColumn(headerRow, COLUMN_ALIASES.metaLeadId)
    const statusCol = findColumn(headerRow, LEAD_STATUS_HEADERS)
    if (idCol === -1 || statusCol === -1) continue

    const ids = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getValues()
    const current = sheet.getRange(2, statusCol + 1, lastRow - 1, 1).getValues()
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i][0] == null ? '' : ids[i][0]).trim()
      if (!id || !Object.prototype.hasOwnProperty.call(want, id)) continue
      const status = want[id]
      if (String(current[i][0]).trim() !== status) {
        sheet.getRange(i + 2, statusCol + 1).setValue(status)
      }
      done[id] = status
    }
  }

  // Mark synced — only if the status is still the one we wrote, so a
  // change made a moment ago is picked up on the next run instead of lost.
  // Leads with no sheet row found are marked too, so they don't retry forever.
  const notFound = Object.keys(want).filter((id) => !Object.prototype.hasOwnProperty.call(done, id))
  if (notFound.length) Logger.log('Lead_status: no sheet row found for ' + notFound.length + ' lead(s), skipped.')
  const byStatus = {}
  Object.keys(want).forEach((id) => {
    ;(byStatus[want[id]] = byStatus[want[id]] || []).push(id)
  })
  Object.keys(byStatus).forEach((status) => {
    const list = byStatus[status].map((id) => '"' + id.replace(/"/g, '') + '"').join(',')
    const r = UrlFetchApp.fetch(
      `${SUPABASE_URL}/rest/v1/leads?meta_lead_id=in.(${encodeURIComponent(list)})&fb_lead_status=eq.${encodeURIComponent(status)}`,
      {
        method: 'patch',
        headers: supabaseHeaders(SERVICE_KEY, { Prefer: 'return=minimal' }),
        payload: JSON.stringify({ fb_status_pending: false }),
        muteHttpExceptions: true
      }
    )
    if (r.getResponseCode() >= 300) Logger.log('Could not mark synced: ' + r.getContentText())
  })
  Logger.log('Lead_status synced for ' + Object.keys(done).length + ' lead(s).')
}

/** Optional: run once to re-send every Facebook lead's current status to the sheet. */
function resyncAllLeadStatuses() {
  const props = PropertiesService.getScriptProperties()
  const url = props.getProperty('SUPABASE_URL')
  const key = props.getProperty('SUPABASE_SERVICE_ROLE_KEY')
  const r = UrlFetchApp.fetch(`${url}/rest/v1/leads?meta_lead_id=not.is.null`, {
    method: 'patch',
    headers: supabaseHeaders(key, { Prefer: 'return=minimal' }),
    payload: JSON.stringify({ fb_status_pending: true }),
    muteHttpExceptions: true
  })
  Logger.log('Marked all Facebook leads for resync: HTTP ' + r.getResponseCode())
}

// ---- Trigger management -------------------------------------------

/** Run this once from the Apps Script editor to schedule automatic imports every 5 minutes. */
function setupTrigger() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'importNewLeads') ScriptApp.deleteTrigger(t)
  })
  ScriptApp.newTrigger('importNewLeads').timeBased().everyMinutes(5).create()
  Logger.log('Trigger installed — importNewLeads will now run every 5 minutes, scanning every tab.')
}

/** Optional: run this if you ever want to stop automatic imports. */
function removeTrigger() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'importNewLeads') ScriptApp.deleteTrigger(t)
  })
  Logger.log('Trigger removed.')
}
