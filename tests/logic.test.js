// Run: node --test tests/   (no packages to install)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readEpisode, readEnd, durationText } from '../src/logic/entryform.js';
import { conditionStats, coverage, groupFlares, helperSummary } from '../src/logic/stats.js';
import { html } from '../src/utils/html.js';
import { addDays, isValidDate, weekStart } from '../src/utils/dates.js';
import { VERSION } from '../src/version.js';
import { makeCsv, parseBackup, planMerge, backupStatus } from '../src/data/backup.js';
import { hashPin, validPin, waitFor } from '../src/data/pins.js';
import { SEEDS } from '../src/data/seeds.js';

const root = new URL('../', import.meta.url);
const form = (o) => ({ get: (k) => (Array.isArray(o[k]) ? o[k][0] : o[k] ?? null), getAll: (k) => (o[k] == null ? [] : [].concat(o[k])) });
const now = new Date(2026, 5, 15, 14, 0);
const day = '2026-06-15';
const read = (o, d = day, opt = {}) => readEpisode(form(o), 'x', d, { now, ...opt });

test('no severity means no entry; severity alone asks for a length', () => {
  assert.equal(read({}), null);
  assert.match(read({ sev_x: '3' }).error, /How long/);
});
test('a length chip is enough, nothing else is required', () => {
  const r = read({ sev_x: '3', dur_x: '2h' });
  assert.equal(r.duration_min, 120);
  assert.equal(r.event_end, new Date(2026, 5, 16).toISOString());
});
test('exact times: past midnight works, the future and equal times do not', () => {
  assert.equal(read({ sev_x: '2', dur_x: 'exact', start_x: '23:00', end_x: '01:30' }, '2026-06-13').duration_min, 150);
  assert.match(read({ sev_x: '2', dur_x: 'exact', start_x: '10:00', end_x: '09:00' }).error, /not happened/);
  assert.match(read({ sev_x: '2', dur_x: 'exact', start_x: '10:00', end_x: '10:00' }).error, /same/);
  assert.match(read({ sev_x: '2', dur_x: '1h', start_x: '15:00' }).error, /not happened/);
});
test('still going: starts now today, needs a start time on an earlier day, then ends', () => {
  const r = read({ sev_x: '4', dur_x: 'ongoing' });
  assert.equal(r.start_time, '14:00');
  assert.equal(r.event_end, null);
  assert.match(read({ sev_x: '4', dur_x: 'ongoing' }, '2026-06-14').error, /start time/);
  const later = new Date(2026, 5, 15, 16, 30);
  assert.equal(readEnd(r, {}, later).duration_min, 150);
  assert.equal(readEnd(r, { severity: '5' }, later).severity, 5);
  assert.match(readEnd(r, { time: '13:00', date: day }, later).error, /before/);
  assert.match(readEnd(r, { time: '20:00', date: day }, later).error, /not happened/);
});
test('correcting the start of an ended flare changes its length', () => {
  const a = read({ sev_x: '4', dur_x: 'ongoing', start_x: '10:00' });
  const old = { ...a, ...readEnd(a, { time: '12:00', date: day }, now) };
  assert.equal(old.duration_min, 120);
  assert.equal(read({ sev_x: '4', dur_x: 'keep', start_x: '09:00' }, day, { old }).duration_min, 180);
  assert.equal(read({ sev_x: '4', dur_x: 'keep', start_x: '10:00' }, day, { old }).duration_min, 120);
});
test('length wording', () => {
  assert.equal(durationText({ duration_label: 'All day', duration_min: 960 }), 'All day (~16 hrs)');
  assert.equal(durationText({ duration_label: '1 hr', duration_min: 60 }), '1 hr');
});

const ep = (entry_date, severity, o = {}) => ({ id: entry_date + severity, kind: 'episode', cond: 'back', entry_date, severity, duration_min: 60, impacts: [], areas: [], symptoms: [], source: 'veteran', edits: 0, late: false, ongoing: false, ...o });
test('flare-ups: 3+ only, back-to-back days are one', () => {
  const f = groupFlares([ep('2026-06-01', 3), ep('2026-06-02', 5), ep('2026-06-04', 4)]);
  assert.deepEqual(f.map((x) => [x.start, x.end, x.days, x.worst]), [['2026-06-01', '2026-06-02', 2, 5], ['2026-06-04', '2026-06-04', 1, 4]]);
});
test('statistics: still-going left out of averages, short periods give no rates', () => {
  const all = [ep('2026-06-01', 2), ep('2026-06-02', 4), ep('2026-06-03', 5, { ongoing: true, duration_min: null })];
  const s = conditionStats(all, { key: 'back' }, '2026-06-01', '2026-06-28');
  assert.deepEqual([s.n, s.ongoing, s.avgSeverity, s.worst, s.perWeek, s.fl.n], [2, 1, 3, 4, 0.5, 1]);
  assert.equal(conditionStats(all, { key: 'back' }, '2026-06-01', '2026-06-03').perWeek, null);
});
test('coverage: unlogged days are not clear days, and a day with symptoms is never clear', () => {
  const clear = (d) => ep(d, 0, { kind: 'clear', cond: null });
  assert.deepEqual(coverage([clear('2026-06-01'), clear('2026-06-02'), ep('2026-06-02', 2)], '2026-06-01', '2026-06-10'), { days: 10, logged: 2, clear: 1 });
});
test('helper summary counts only the helper and the chosen conditions', () => {
  const h = { source: 'helper', helper_name: 'Pat' };
  const r = helperSummary([ep('2026-06-01', 2, h), ep('2026-06-02', 2), ep('2026-06-03', 2, { ...h, cond: 'neck' })], [{ key: 'back', name: 'Back' }], '2026-06-01', '2026-06-30');
  assert.deepEqual(r, [{ name: 'Pat', total: 1, rows: [{ name: 'Back', n: 1 }] }]);
});

const raw = (id, o = {}) => ({ id, kind: 'episode', cond: 'back', entry_date: '2026-06-01', severity: 3, logged_at: '2026-06-01T12:00:00.000Z', updated_at: '2026-06-01T12:00:00.000Z', status: 'confirmed', source: 'veteran', areas: [], symptoms: [], impacts: [], ...o });
const file = (o = {}) => JSON.stringify({ app: 'veterans-pain-log', schema: 1, exported_at: '2026-06-10T00:00:00.000Z', settings: {}, conditions: [{ key: 'back', name: 'Back' }, { key: 'other', name: 'Other' }], entries: [raw('a')], history: [], reports: [], ...o });
test('backup files: wrong, newer and damaged ones are caught', () => {
  assert.throws(() => parseBackup('hello'), /not a Veterans Pain Log/);
  assert.throws(() => parseBackup('{"app":"x"}'), /not a Veterans Pain Log/);
  assert.throws(() => parseBackup(file({ schema: 99 })), /newer version/);
  const d = parseBackup(file({ entries: [raw('a'), raw('b', { severity: '9"><b>' }), null] }));
  assert.deepEqual([d.entries.length, d.skipped], [1, 2]);
});
test('merge: adds new, skips same, newest change wins, loser kept, repeat does nothing', () => {
  const here = parseBackup(file({ entries: [raw('a'), raw('b')] }));
  const there = parseBackup(file({ entries: [raw('a'), raw('b', { severity: 5, updated_at: '2026-06-02T00:00:00.000Z' }), raw('c')] }));
  const p = planMerge(there, here);
  assert.deepEqual([p.added, p.updated, p.same], [1, 1, 1]);
  assert.equal(p.changes.filter(([s, r]) => s === 'history' && r.action === 'merge' && r.before.severity === 3).length, 1);
  const after = { ...here, entries: there.entries, history: p.changes.filter(([s]) => s === 'history').map(([, r]) => r) };
  assert.equal(planMerge(there, after).changes.length, 0);
});
test('merge: same condition name with a different key joins the one already here', () => {
  const here = parseBackup(file({ conditions: [{ key: 'elbow_1', name: 'Elbow' }, { key: 'other', name: 'Other' }], entries: [] }));
  const there = parseBackup(file({ conditions: [{ key: 'elbow_2', name: 'elbow' }], entries: [raw('z', { cond: 'elbow_2' })] }));
  const { changes } = planMerge(there, here);
  assert.equal(changes.find(([s]) => s === 'entries')[1].cond, 'elbow_1');
  assert.equal(changes.filter(([s]) => s === 'conditions').length, 0);
});
test('spreadsheet: quotes, and typed text cannot run as a formula', () => {
  const csv = makeCsv([{ ...raw('a'), note: '=1+1, "x"', cond_name: 'Back' }]);
  assert.ok(csv.includes('"\'=1+1, ""x"""'));
});
test('backup reminder', () => {
  const s = { backup_days: 7, setup_at: '2026-06-01T00:00:00Z', last_backup_at: null };
  assert.equal(backupStatus(s, true, Date.parse('2026-06-07T00:00:00Z')).due, false);
  assert.equal(backupStatus(s, true, Date.parse('2026-06-08T00:00:00Z')).due, true);
  assert.equal(backupStatus(s, false, Date.parse('2026-06-08T00:00:00Z')).due, false);
});
test('PINs: salted, checked for shape, waits double', async () => {
  const a = await hashPin('1234'), b = await hashPin('1234');
  assert.notEqual(a.hash, b.hash);
  assert.ok(!JSON.stringify(a).includes('1234'));
  assert.deepEqual(['123', '1234', '12345678', '123456789', '12a4'].map(validPin), [false, true, true, false, false]);
  assert.deepEqual([4, 5, 6, 7, 50].map(waitFor), [0, 30, 60, 120, 3600]);
});
test('typed text is always escaped', () => {
  assert.equal(String(html`<p>${'<img src=x onerror="a">'}${[html`<b>${'&'}</b>`]}</p>`), '<p>&lt;img src=x onerror=&quot;a&quot;&gt;<b>&amp;</b></p>');
});
test('dates', () => {
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(weekStart('2026-06-14'), '2026-06-08');
  assert.deepEqual([isValidDate('2026-02-30'), isValidDate('2026-02-28')], [false, true]);
});

// ---- release checks ----
test('every app file is saved for offline use, and the versions match', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  assert.equal(/VERSION = '([^']+)'/.exec(sw)[1], VERSION);
  const listed = [...sw.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]).filter(Boolean);
  listed.forEach((f) => assert.ok(existsSync(new URL(f, root)), `${f} is listed in sw.js but missing`));
  ['src', 'css', 'icons'].forEach((d) => readdirSync(new URL(d, root), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).forEach((f) => {
    const p = `${f.parentPath}/${f.name}`.replace(/\\/g, '/');
    const rel = p.slice(p.lastIndexOf(`/${d}/`) + 1);
    assert.ok(listed.includes(rel), `${rel} is missing from the list in sw.js`);
  }));
});
test('nothing loads from another website', () => {
  readdirSync(new URL('src', root), { recursive: true }).filter((f) => f.endsWith('.js')).forEach((f) => {
    const s = readFileSync(new URL(`src/${f.replace(/\\/g, '/')}`, root), 'utf8');
    assert.ok(!/(import|fetch|src=)[^\n]*https?:/.test(s), f);
  });
});
test('condition keys never disappear', () => {
  const keys = SEEDS.map((s) => s.key);
  ['back', 'neck', 'shoulders', 'hips', 'knees', 'feet', 'hands', 'headaches', 'vertigo', 'tinnitus', 'gerd', 'mental', 'sleep', 'other'].forEach((k) => assert.ok(keys.includes(k), k));
});
