// Turns one condition's form fields into an entry's values, or { error }.
// fd: FormData (needs get / getAll). k: the field suffix. No screen or storage code here.
import { DURATIONS, IMPACTS } from '../utils/vocab.js';
import { addDays, isValidTime, localDateStr, localTimeStr, localToDate } from '../utils/dates.js';

const text = (v) => (v || '').toString().trim() || null;

// When the episode was over, as best known. Saved with the entry, so the "entered later" mark
// does not change if the veteran travels to another time zone.
export function eventEnd(e) {
  if (e.ongoing) return null;
  if (e.ended_at) return e.ended_at;
  if (e.start_time) return new Date(localToDate(e.entry_date, e.start_time).getTime() + (e.duration_min || 0) * 60000).toISOString();
  return localToDate(addDays(e.entry_date, 1)).toISOString();
}

export function readEpisode(fd, k, date, { now = new Date(), old = null } = {}) {
  const sev = fd.get(`sev_${k}`);
  if (sev == null || sev === '') return null;
  const severity = Number(sev);
  if (!Number.isInteger(severity) || severity < 0 || severity > 5) return { error: 'Pick a severity from 0 to 5.' };
  const dur = fd.get(`dur_${k}`) || '';
  const start = isValidTime(fd.get(`start_${k}`)) ? fd.get(`start_${k}`) : null;
  const end = isValidTime(fd.get(`end_${k}`)) ? fd.get(`end_${k}`) : null;
  const row = {
    entry_date: date, severity, start_time: start, duration_min: null, duration_label: null,
    ongoing: false, started_at: null, ended_at: null,
    areas: fd.getAll(`area_${k}`), symptoms: fd.getAll(`sym_${k}`),
    impacts: fd.getAll(`imp_${k}`).filter((x) => IMPACTS.some((i) => i.key === x)),
    note: text(fd.get(`note_${k}`)), mitigation: text(fd.get(`mit_${k}`)),
  };
  if (start && localToDate(date, start) > now) return { error: 'That start time has not happened yet. Check the time and the date.' };

  if (dur === 'ongoing') {
    row.start_time = start || (date === localDateStr(now) ? localTimeStr(now) : null);
    if (!row.start_time) return { error: 'A flare that is still going needs a start time.' };
    row.ongoing = true;
    row.started_at = localToDate(date, row.start_time).toISOString();
    row.duration_label = 'Still going';
  } else if (dur === 'exact') {
    if (!start || !end) return { error: 'Exact times need both a start and an end.' };
    if (start === end) return { error: 'The start and end times are the same.' };
    const a = localToDate(date, start);
    const b = localToDate(end > start ? date : addDays(date, 1), end); // ran past midnight
    if (b > now) return { error: 'That end time has not happened yet. If it is not over, pick "Still going".' };
    row.duration_min = Math.round((b - a) / 60000);
    row.duration_label = `${start}-${end}`;
  } else if (dur === 'keep' && old) {
    row.duration_min = old.duration_min;
    row.duration_label = old.duration_label;
    row.ended_at = old.ended_at;
    row.started_at = old.started_at;
    if (old.ended_at && (start !== old.start_time || date !== old.entry_date)) {
      // An ended flare whose start was corrected: the end stays, the length follows.
      if (!start) return { error: 'This flare has an end time, so it needs a start time too.' };
      const a = localToDate(date, start);
      const min = Math.round((new Date(old.ended_at) - a) / 60000);
      if (min < 1) return { error: 'The start is after the recorded end. Pick how long it lasted instead.' };
      row.started_at = a.toISOString();
      row.duration_min = min;
    }
  } else {
    const d = DURATIONS.find((x) => x.key === dur);
    if (!d) return { error: 'How long did it last? Tap one.' };
    row.duration_min = d.min;
    row.duration_label = d.label;
  }
  row.event_end = eventEnd(row);
  return row;
}

// End a "still going" flare. Blank time = now.
export function readEnd(e, { time, date, severity } = {}, now = new Date()) {
  const ended = isValidTime(time) ? localToDate(date || localDateStr(now), time) : now;
  if (ended > now) return { error: 'That end time has not happened yet.' };
  const started = new Date(e.started_at);
  if (ended < started) return { error: 'That end time is before the flare started.' };
  const iso = ended.toISOString();
  return {
    ongoing: false, ended_at: iso, event_end: iso,
    severity: /^[0-5]$/.test(severity || '') ? Number(severity) : e.severity,
    duration_min: Math.max(1, Math.round((ended - started) / 60000)),
    duration_label: `Ended ${localDateStr(ended) === e.entry_date ? '' : `${localDateStr(ended)} `}${localTimeStr(ended)}`,
  };
}

export function fmtDuration(min) {
  if (min == null) return '';
  if (min < 60) return `${min} min`;
  const h = Math.round((min / 60) * 10) / 10;
  return `${h} hr${h === 1 ? '' : 's'}`;
}
export function durationText(e) {
  if (e.ongoing) return 'Still going';
  if (e.duration_label && e.duration_min != null && !/\d/.test(e.duration_label)) return `${e.duration_label} (~${fmtDuration(e.duration_min)})`;
  return e.duration_min != null ? fmtDuration(e.duration_min) : e.duration_label || '';
}
