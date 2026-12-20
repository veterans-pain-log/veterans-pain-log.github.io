// Backup file (JSON), spreadsheet file (CSV), and restore / merge.
import * as store from './store.js';
import { IMPACTS, labelOf } from '../utils/vocab.js';
import { isValidDate, isValidTime, localDateStr } from '../utils/dates.js';
import { VERSION } from '../version.js';

const APP = 'veterans-pain-log';
// Layout of the backup file. If it changes, bump this and convert older files in parseBackup.
export const SCHEMA = 1;

export const makeBackup = () => ({ app: APP, schema: SCHEMA, app_version: VERSION, exported_at: new Date().toISOString(), ...store.dump() });
export const backupFile = () => new File([JSON.stringify(makeBackup(), null, 1)], `VPL-backup-${localDateStr()}.json`, { type: 'application/json' });

function csvCell(v) {
  if (v == null) return '';
  let s = Array.isArray(v) ? v.join('; ') : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // keep a spreadsheet from running typed text as a formula
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function makeCsv(list) {
  const head = ['date', 'start', 'condition', 'kind', 'severity', 'duration_min', 'duration', 'still_going', 'areas', 'symptoms', 'stopped_me_doing', 'note', 'what_helped', 'entered_at', 'entered_later', 'edits', 'entered_by_helper', 'confirmed_at'];
  const rows = list.slice().reverse().map((e) => [e.entry_date, e.start_time, e.cond_name, e.kind, e.severity, e.duration_min, e.duration_label, e.ongoing ? 1 : 0,
    e.areas, e.symptoms, e.impacts.map((k) => labelOf(IMPACTS, k)), e.note, e.mitigation, e.logged_at, e.late ? 1 : 0, e.edits, e.helper_name, e.confirmed_at]);
  return `\ufeff${[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
export const csvFile = () => new File([makeCsv(store.entries())], `VPL-entries-${localDateStr()}.csv`, { type: 'text/csv' });

// ---- reading a file: take only known fields of the right type ----
const str = (v, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const iso = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x) => x.slice(0, 200)) : []);
const arr = (v) => (Array.isArray(v) ? v : []);

function cleanEntry(e) {
  if (!e || !str(e.id, 80) || !isValidDate(e.entry_date) || !iso(e.logged_at)) return null;
  const kind = e.kind === 'clear' ? 'clear' : 'episode';
  const severity = Number.isInteger(e.severity) && e.severity >= 0 && e.severity <= 5 ? e.severity : null;
  if (kind === 'episode' && (severity == null || !str(e.cond, 80))) return null;
  const started = iso(e.started_at);
  return {
    id: str(e.id, 80), kind, cond: kind === 'episode' ? str(e.cond, 80) : null, entry_date: e.entry_date,
    start_time: isValidTime(e.start_time) ? e.start_time : null, duration_min: num(e.duration_min), duration_label: str(e.duration_label, 80),
    ongoing: e.ongoing === true && !!started, started_at: started, ended_at: iso(e.ended_at), event_end: iso(e.event_end), severity: severity ?? 0,
    areas: list(e.areas), symptoms: list(e.symptoms), impacts: list(e.impacts), note: str(e.note), mitigation: str(e.mitigation),
    source: e.source === 'helper' ? 'helper' : 'veteran', helper_name: str(e.helper_name, 120),
    status: ['pending', 'rejected'].includes(e.status) ? e.status : 'confirmed', confirmed_at: iso(e.confirmed_at),
    logged_at: iso(e.logged_at), logged_date: isValidDate(e.logged_date) ? e.logged_date : localDateStr(new Date(e.logged_at)),
    updated_at: iso(e.updated_at) || iso(e.logged_at), deleted_at: iso(e.deleted_at),
  };
}
function cleanCondition(c) {
  if (!c || !str(c.key, 80) || !str(c.name, 120)) return null;
  return store.makeCondition({ key: str(c.key, 80), name: str(c.name, 120), claim_note: str(c.claim_note, 200) || '', areas: list(c.areas), symptoms: list(c.symptoms), sort: num(c.sort) ?? 85, active: c.active !== false || c.key === 'other' });
}

// Returns clean data, or throws an Error whose message can be shown as is.
export function parseBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { d = null; }
  if (!d || d.app !== APP || !Array.isArray(d.entries) || !Array.isArray(d.conditions)) throw new Error('This is not a Veterans Pain Log backup file. Look for a file named VPL-backup followed by a date.');
  if (!(d.schema <= SCHEMA)) throw new Error('This backup was made by a newer version of the app. Update this app first, then try again.');
  const s = d.settings || {};
  const entries = d.entries.map(cleanEntry);
  const out = {
    exported_at: iso(d.exported_at),
    settings: {
      report_name: str(s.report_name, 120) || '', helper_name: str(s.helper_name, 120) || '',
      late_hours: s.late_hours >= 1 && s.late_hours <= 72 ? Math.round(s.late_hours) : 24,
      backup_days: [7, 14, 30].includes(s.backup_days) ? s.backup_days : 7, setup_at: iso(s.setup_at),
    },
    conditions: d.conditions.map(cleanCondition).filter(Boolean),
    entries: entries.filter(Boolean),
    skipped: entries.filter((e) => !e).length,
    history: arr(d.history).map((h) => {
      const before = h && cleanEntry(h.before);
      return before && str(h.id, 200) && iso(h.changed_at) ? { id: str(h.id, 200), entry_id: before.id, action: str(h.action, 20) || 'edit', before, changed_at: iso(h.changed_at) } : null;
    }).filter(Boolean),
    reports: arr(d.reports).filter((r) => r && str(r.id, 80) && isValidDate(r.date_from) && isValidDate(r.date_to) && iso(r.printed_at))
      .map((r) => ({ id: str(r.id, 80), date_from: r.date_from, date_to: r.date_to, conditions: list(r.conditions), exam_note: str(r.exam_note, 400), printed_at: iso(r.printed_at) })),
  };
  // Never lose an entry because its condition is missing from the file.
  const known = new Set(out.conditions.map((c) => c.key));
  new Set(out.entries.map((e) => e.cond).filter((k) => k && !known.has(k) && k !== 'other')).forEach((k) => out.conditions.push(store.makeCondition({ key: k, name: k })));
  if (!known.has('other')) out.conditions.push(store.makeCondition({ key: 'other', name: 'Other', sort: 90 }));
  return out;
}

export function describe(data) {
  const live = data.entries.filter((e) => !e.deleted_at && e.status !== 'rejected');
  const days = live.map((e) => e.entry_date).sort();
  return { count: live.length, from: days[0] || null, to: days[days.length - 1] || null, made: data.exported_at };
}

// Work out a merge without saving anything. Same entry id = same entry; the version changed
// last wins, and the other one is kept in history.
export function planMerge(data, here = store.dump()) {
  const changes = [];
  const byKey = new Set(here.conditions.map((c) => c.key));
  const byName = new Map(here.conditions.map((c) => [c.name.toLowerCase(), c.key]));
  const rename = new Map();
  data.conditions.forEach((c) => {
    if (byKey.has(c.key)) return;
    const same = byName.get(c.name.toLowerCase());
    if (same) rename.set(c.key, same); else changes.push(['conditions', c]);
  });
  const fix = (e) => (rename.has(e.cond) ? { ...e, cond: rename.get(e.cond) } : e);
  const mine = new Map(here.entries.map((e) => [e.id, e]));
  const histIds = new Set(here.history.map((h) => h.id));
  data.history.forEach((h) => { if (!histIds.has(h.id)) { histIds.add(h.id); changes.push(['history', { ...h, before: fix(h.before) }]); } });
  const keep = (e) => {
    const id = `merge-${e.id}-${e.updated_at}`;
    if (!histIds.has(id)) { histIds.add(id); changes.push(['history', { id, entry_id: e.id, action: 'merge', before: e, changed_at: new Date().toISOString() }]); }
  };
  const n = { added: 0, updated: 0, same: 0 };
  data.entries.map(fix).forEach((e) => {
    const m = mine.get(e.id);
    if (!m) { n.added += 1; changes.push(['entries', e]); }
    else if (m.updated_at === e.updated_at) n.same += 1;
    else if (e.updated_at > m.updated_at) { n.updated += 1; keep(m); changes.push(['entries', e]); }
    else { n.same += 1; keep(e); }
  });
  const reports = new Set(here.reports.map((r) => r.id));
  data.reports.forEach((r) => { if (!reports.has(r.id)) changes.push(['reports', { ...r, conditions: r.conditions.map((k) => rename.get(k) || k) }]); });
  return { ...n, changes };
}
export const applyMerge = (plan) => store.commit(plan.changes);

// Put a backup into an empty log. PINs are never in a backup; wipe also clears any set here.
export async function applyRestore(data, { wipe = false } = {}) {
  if (!wipe && !store.isEmpty()) throw new Error('This log already has entries.');
  await store.commit([
    ['kv', { key: 'settings', setup_done: true, last_backup_at: data.exported_at, ...data.settings, setup_at: data.settings.setup_at || new Date().toISOString() }],
    ...data.conditions.map((c) => ['conditions', c]), ...data.entries.map((e) => ['entries', e]),
    ...data.history.map((h) => ['history', h]), ...data.reports.map((r) => ['reports', r]),
  ], { wipe });
}

// How overdue the backup is, for the home screen.
export function backupStatus(s, hasEntries, now = Date.now()) {
  const since = s.last_backup_at || s.setup_at;
  const days = since ? Math.floor((now - new Date(since)) / 86400000) : 0;
  return { last: s.last_backup_at, due: hasEntries && days >= s.backup_days, days };
}
