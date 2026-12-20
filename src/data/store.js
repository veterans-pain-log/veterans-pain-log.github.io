// The log in memory, and every change made to it. Changes are saved to the device first, then
// shown. Entries are never hard-deleted, and each edit keeps the version before it.
import * as db from './db.js';
import { SEEDS } from './seeds.js';
import { addDays, localDateStr } from '../utils/dates.js';

const DEFAULTS = { key: 'settings', setup_done: false, report_name: '', late_hours: 24, backup_days: 7, last_backup_at: null, setup_at: null, helper_name: '' };
const PK = { kv: 'key', conditions: 'key', entries: 'id', history: 'id', reports: 'id' };
const state = {};
let channel = null;
let editCounts = null;

export const newId = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

async function load() {
  const all = await db.readAll();
  db.STORES.forEach((s) => { state[s] = new Map(all[s].map((r) => [r[PK[s]], r])); });
  editCounts = null;
}
export async function init({ onOutdated, onChange }) {
  await db.open(onOutdated);
  await load();
  // Another tab of this app saved something.
  if ('BroadcastChannel' in window) channel = new BroadcastChannel('vpl');
  if (channel) channel.onmessage = async () => { await load(); onChange(); };
}
export async function commit(changes, opts = {}) {
  await db.write(changes, opts);
  if (opts.wipe) db.STORES.forEach((s) => state[s].clear());
  changes.forEach(([s, r]) => state[s].set(r[PK[s]], r));
  editCounts = null;
  if (channel) channel.postMessage('changed');
}

// ---- settings ----
export const settings = () => ({ ...DEFAULTS, ...state.kv.get('settings') });
export const saveSettings = (patch) => commit([['kv', { ...settings(), ...patch }]]);
export const security = () => state.kv.get('security') || { key: 'security', pins: {}, fails: 0, until: 0 };
export const saveSecurity = (patch) => commit([['kv', { ...security(), ...patch }]]);

// ---- conditions ----
export const makeCondition = (c) => ({ key: c.key, name: c.name, claim_note: c.claim_note || '', areas: c.areas || [], symptoms: c.symptoms || [], sort: c.sort ?? 85, active: c.active !== false });
const otherLast = (a, b) => (a.key === 'other') - (b.key === 'other');
export function conditions({ includeInactive = false } = {}) {
  return [...state.conditions.values()].filter((c) => includeInactive || c.active)
    .sort((a, b) => otherLast(a, b) || a.sort - b.sort || a.name.localeCompare(b.name));
}
export const condition = (key) => state.conditions.get(key) || null;

// Check-in order: most logged in the last 60 days first, so what bothers you now is at the top.
export function conditionsByUse() {
  const n = {};
  entries({ from: addDays(localDateStr(), -60) }).forEach((e) => { if (e.cond) n[e.cond] = (n[e.cond] || 0) + 1; });
  return conditions().sort((a, b) => otherLast(a, b) || (n[b.key] || 0) - (n[a.key] || 0) || a.sort - b.sort);
}
// Added conditions get a random ending on their key, so two devices never clash.
function customCondition(name, extra = {}) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'cond';
  return makeCondition({ ...extra, name, key: `${slug}_${newId().slice(0, 6)}` });
}
export const conditionNamed = (name) => [...state.conditions.values()].find((c) => c.name.toLowerCase() === name.trim().toLowerCase()) || null;
export async function addCondition(name, extra) {
  const c = customCondition(name.trim(), extra);
  await commit([['conditions', c]]);
  return c;
}
export const saveCondition = (key, patch) => commit([['conditions', { ...condition(key), ...patch, key }]]);

export async function finishSetup({ name, keys, own, backupDays }) {
  const chosen = SEEDS.filter((s) => keys.includes(s.key) || s.key === 'other').map(makeCondition);
  own.forEach((n, i) => { if (!chosen.some((c) => c.name.toLowerCase() === n.toLowerCase())) chosen.push(customCondition(n, { sort: 81 + i / 100 })); });
  await commit([...chosen.map((c) => ['conditions', c]),
    ['kv', { ...settings(), setup_done: true, setup_at: nowIso(), report_name: name, backup_days: backupDays }]]);
}

// ---- entries ----
function editsOf(id) {
  if (!editCounts) {
    editCounts = new Map();
    state.history.forEach((h) => { if (h.action === 'edit') editCounts.set(h.entry_id, (editCounts.get(h.entry_id) || 0) + 1); });
  }
  return editCounts.get(id) || 0;
}
const decorate = (lateMs) => (e) => ({
  ...e, edits: editsOf(e.id), cond_name: e.cond ? (condition(e.cond) || {}).name || e.cond : '',
  late: !e.ongoing && !!e.event_end && new Date(e.logged_at) - new Date(e.event_end) > lateMs,
});
const dressed = () => decorate(settings().late_hours * 3600000);
const newestFirst = (a, b) => b.entry_date.localeCompare(a.entry_date) || (b.start_time || '99:99').localeCompare(a.start_time || '99:99') || b.logged_at.localeCompare(a.logged_at);

// Confirmed, not removed. Everything that counts or prints comes through here.
export function entries({ from, to, cond } = {}) {
  return [...state.entries.values()]
    .filter((e) => !e.deleted_at && e.status === 'confirmed' && (!from || e.entry_date >= from) && (!to || e.entry_date <= to) && (!cond || e.cond === cond))
    .map(dressed()).sort(newestFirst);
}
export const pending = () => [...state.entries.values()].filter((e) => !e.deleted_at && e.status === 'pending').map(dressed()).sort(newestFirst);
export function entry(id) {
  const e = state.entries.get(id);
  return e && !e.deleted_at && e.status !== 'rejected' ? dressed()(e) : null;
}
export const openFlares = () => entries().filter((e) => e.ongoing);
export const firstEntryDate = () => entries().reduce((m, e) => (!m || e.entry_date < m ? e.entry_date : m), null);
export const isEmpty = () => state.entries.size === 0;
export const otherRecent = () => entries({ cond: 'other', from: addDays(localDateStr(), -30) }).length;
export const history = (id) => [...state.history.values()].filter((h) => h.entry_id === id).sort((a, b) => b.changed_at.localeCompare(a.changed_at));

// rows: values from readEpisode (plus cond), or { kind: 'clear', entry_date, event_end }.
// helper: the helper's name when a helper is entering; those wait for the veteran to confirm.
export function addEntries(rows, { helper = null } = {}) {
  const at = nowIso();
  return commit(rows.map((r) => ['entries', {
    kind: 'episode', cond: null, start_time: null, duration_min: null, duration_label: null, ongoing: false, started_at: null, ended_at: null,
    severity: 0, areas: [], symptoms: [], impacts: [], note: null, mitigation: null, ...r,
    id: newId(), source: helper ? 'helper' : 'veteran', helper_name: helper, status: helper ? 'pending' : 'confirmed', confirmed_at: null,
    logged_at: at, logged_date: localDateStr(new Date(at)), updated_at: at, deleted_at: null,
  }]));
}

const FIELDS = ['cond', 'entry_date', 'start_time', 'duration_min', 'duration_label', 'ongoing', 'severity', 'areas', 'symptoms', 'impacts', 'note', 'mitigation'];
const flat = (v) => JSON.stringify(Array.isArray(v) ? [...v].sort() : v ?? null);
const differs = (a, b) => FIELDS.some((f) => f in b && flat(a[f]) !== flat(b[f]));

// The records for one change: the new version, and the old one into history.
function change(id, action, patch) {
  const before = state.entries.get(id);
  const at = nowIso();
  return [['history', { id: newId(), entry_id: id, action, before, changed_at: at }], ['entries', { ...before, ...patch, updated_at: at }]];
}
// Saving without changing anything is not an edit, so it never prints "E".
export async function editEntry(id, patch, { confirm = false } = {}) {
  const changed = differs(state.entries.get(id), patch);
  if (!changed && !confirm) return false;
  const ok = confirm ? { status: 'confirmed', confirmed_at: nowIso() } : {};
  await commit(change(id, changed ? 'edit' : 'confirm', changed ? { ...patch, ...ok } : ok));
  return changed;
}
export const endFlare = (id, patch) => commit(change(id, 'end', patch));
export const removeEntry = (id) => commit(change(id, 'delete', { deleted_at: nowIso() }));
export const confirmEntry = (id) => commit(change(id, 'confirm', { status: 'confirmed', confirmed_at: nowIso() }));
export const rejectEntry = (id) => commit(change(id, 'reject', { status: 'rejected' }));
export const moveEntries = (ids, cond) => commit(ids.flatMap((id) => change(id, 'edit', { cond })));

// ---- reports ----
export const lastReport = () => [...state.reports.values()].sort((a, b) => b.printed_at.localeCompare(a.printed_at))[0] || null;
export const logReport = (r) => commit([['reports', { ...r, id: newId(), printed_at: nowIso() }]]);

// Everything except PINs, for the backup file.
export const dump = () => ({
  settings: settings(),
  conditions: [...state.conditions.values()], entries: [...state.entries.values()],
  history: [...state.history.values()], reports: [...state.reports.values()],
});
