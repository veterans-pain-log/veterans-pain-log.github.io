// Per-condition statistics for the screen and the printed report.
// "all" is always the list from store.entries(): confirmed, not removed.
import { IMPACTS } from '../utils/vocab.js';
import { addDays, daysBetween, weekStart } from '../utils/dates.js';

const round1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const sum = (a) => a.reduce((x, y) => x + y, 0);

// A flare-up: entries rated 3 or higher for one condition (3 = had to interrupt work or lie
// down). Back-to-back days are one flare-up, so a 3-day flare counts once.
export const FLARE_MIN = 3;

export function groupFlares(list) {
  const byDate = new Map();
  list.forEach((e) => { if (!byDate.has(e.entry_date)) byDate.set(e.entry_date, []); byDate.get(e.entry_date).push(e); });
  const out = [];
  [...byDate.keys()].sort().forEach((d) => {
    const cur = out[out.length - 1];
    if (cur && addDays(cur.end, 1) === d) { cur.end = d; cur.days += 1; cur.entries.push(...byDate.get(d)); }
    else out.push({ start: d, end: d, days: 1, entries: [...byDate.get(d)] });
  });
  return out.map((f) => ({
    start: f.start, end: f.end, days: f.days,
    worst: Math.max(...f.entries.map((e) => e.severity)),
    ongoing: f.entries.some((e) => e.ongoing),
    late: f.entries.some((e) => e.late),
    edited: f.entries.some((e) => e.edits),
    helper: f.entries.some((e) => e.source === 'helper'),
    impacts: [...new Set(f.entries.flatMap((e) => e.impacts))],
    hours: round1(sum(f.entries.map((e) => e.duration_min || 0)) / 60),
  }));
}

export function flareStats(all, key, from, to) {
  const flares = groupFlares(all.filter((e) => e.cond === key && e.kind === 'episode' && e.entry_date <= to && e.severity >= FLARE_MIN));
  const list = flares.filter((f) => f.end >= from);
  const days = daysBetween(from, to);
  const since = (n) => flares.filter((f) => f.end > addDays(to, -n)).length;
  return {
    list, n: list.length,
    perMonth: days >= 28 ? round1(list.length / (days / 30.4)) : null, // a rate from a few days misleads
    worstN: list.filter((f) => f.worst >= 4).length,
    multiDay: list.filter((f) => f.days > 1).length,
    onTime: list.filter((f) => !f.late).length,
    last: flares[flares.length - 1] || null, // most recent up to "to", even before "from"
    last30: since(30), last90: since(90),
  };
}

export function conditionStats(all, cond, from, to) {
  const inPeriod = all.filter((e) => e.cond === cond.key && e.kind === 'episode' && e.entry_date >= from && e.entry_date <= to);
  const eps = inPeriod.filter((e) => !e.ongoing);
  const days = daysBetween(from, to);
  const perWeek = (n) => (days >= 7 ? round1(n / (days / 7)) : null);
  const perMonth = (n) => (days >= 28 ? round1(n / (days / 30.4)) : null);
  const rated = eps.filter((e) => e.severity > 0);
  const durs = eps.filter((e) => e.duration_min != null).map((e) => e.duration_min);
  const severeN = rated.filter((e) => e.severity >= FLARE_MIN).length;

  const buckets = [];
  for (let w = weekStart(from); w <= to; w = addDays(w, 7)) {
    const end = addDays(w, 6);
    const week = eps.filter((e) => e.entry_date >= w && e.entry_date <= end);
    buckets.push({ week: w, n: week.length, max: week.length ? Math.max(...week.map((e) => e.severity)) : null });
  }
  return {
    cond, from, to, days, episodes: eps, n: eps.length,
    ongoing: inPeriod.length - eps.length,
    perWeek: perWeek(eps.length), perMonth: perMonth(eps.length),
    symptomDays: new Set(rated.map((e) => e.entry_date)).size,
    avgSeverity: rated.length ? round1(sum(rated.map((e) => e.severity)) / rated.length) : null,
    worst: rated.length ? Math.max(...rated.map((e) => e.severity)) : null,
    worstEntry: rated.length ? rated.reduce((a, e) => (e.severity > a.severity ? e : a)) : null,
    severeN, severePerMonth: perMonth(severeN),
    avgDuration: durs.length ? Math.round(sum(durs) / durs.length) : null,
    longest: durs.length ? Math.max(...durs) : null,
    totalMinutes: durs.length ? sum(durs) : null,
    impacts: IMPACTS.map((i) => ({ ...i, n: eps.filter((e) => e.impacts.includes(i.key)).length })).filter((i) => i.n),
    buckets, fl: flareStats(all, cond.key, from, to),
  };
}

// Days in the period with anything logged. A day with no entry is not a symptom-free day.
export function coverage(all, from, to) {
  const rows = all.filter((e) => e.entry_date >= from && e.entry_date <= to);
  const logged = new Set(rows.map((e) => e.entry_date));
  const hurt = new Set(rows.filter((e) => e.kind === 'episode' && e.severity > 0).map((e) => e.entry_date));
  const clear = new Set(rows.filter((e) => e.kind === 'clear' && !hurt.has(e.entry_date)).map((e) => e.entry_date));
  return { days: daysBetween(from, to), logged: logged.size, clear: clear.size };
}

// Confirmed helper entries in the period, per helper: [{ name, total, rows: [{ name, n }] }]
export function helperSummary(all, conds, from, to) {
  const names = new Map(conds.map((c) => [c.key, c.name]));
  const out = new Map();
  all.filter((e) => e.source === 'helper' && e.entry_date >= from && e.entry_date <= to && (e.kind === 'clear' || names.has(e.cond))).forEach((e) => {
    const who = e.helper_name || 'Helper';
    const label = e.kind === 'clear' ? 'Days with no symptoms' : names.get(e.cond);
    if (!out.has(who)) out.set(who, new Map());
    out.get(who).set(label, (out.get(who).get(label) || 0) + 1);
  });
  return [...out].map(([name, m]) => ({ name, total: sum([...m.values()]), rows: [...m].map(([label, n]) => ({ name: label, n })) }));
}
