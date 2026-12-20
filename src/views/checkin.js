// Home screen: check-in, flares still going, and the day's entries. Also the helper's screen.
import { html } from '../utils/html.js';
import * as store from '../data/store.js';
import { backupStatus } from '../data/backup.js';
import { SCALE } from '../utils/vocab.js';
import { addDays, isValidDate, localDateStr, longDate, shortDate, stamp } from '../utils/dates.js';
import { durationText, eventEnd, readEnd, readEpisode } from '../logic/entryform.js';
import { app, device, go, again, isInstalled, onSubmit, onTap, showError } from '../ui.js';
import { crisisLine, episodeFields, scaleHelp, sevBadge, wireFields } from './fields.js';

function dayNav(base, date, today) {
  const link = (d) => (d === today ? base || '/' : `${base}/day/${d}`);
  return html`<div class="daynav">
      <a class="arrow" href="#${link(addDays(date, -1))}" aria-label="Previous day">&#8249;</a>
      <input type="date" id="daypick" value="${date}" max="${today}" aria-label="Pick a day">
      ${date < today ? html`<a class="arrow" href="#${link(addDays(date, 1))}" aria-label="Next day">&#8250;</a>` : html`<span class="arrow off" aria-hidden="true">&#8250;</span>`}
    </div>
    <p class="day"><b>${longDate(date)}</b>${date === today ? ' (today)' : ''}</p>`;
}
function wireDayNav(root, base, today) {
  root.querySelector('#daypick').addEventListener('change', (ev) => {
    const d = ev.target.value;
    if (isValidDate(d) && d <= today) go(d === today ? base || '/' : `${base}/day/${d}`);
  });
}

function checkinForm(conds, date, today, more) {
  const isToday = date === today;
  return html`<form id="checkin" novalidate>
      ${more ? html`<h2>Add another for ${isToday ? 'today' : shortDate(date)}</h2>` : ''}
      ${isToday ? '' : html`<p class="note">You are adding to an earlier day. If it is more than ${store.settings().late_hours} hours after the fact, it prints marked "entered later" with today's date. That is fine, and it keeps the log believable.</p>`}
      <p>Tap how bad each one got${isToday ? ' today' : ''}, then how long. Skip the rest if you like.</p>
      <div data-error></div>
      ${conds.map((c) => html`<section class="cond" data-k="${c.key}"><h3>${c.name}</h3><div data-err></div>${episodeFields(c.key, c)}</section>`)}
      <div class="save-bar"><button class="wide big">${more ? 'Save new entries' : 'Save check-in'}</button></div>
    </form>
    <button type="button" class="secondary wide big" id="clear">No symptoms ${isToday ? 'today' : 'this day'}</button>`;
}

function wireCheckin(root, conds, date, { helper = null, done }) {
  const form = root.querySelector('#checkin');
  wireFields(form);
  onSubmit(form, async (fd) => {
    const rows = [];
    let firstBad = null;
    conds.forEach((c) => {
      const r = readEpisode(fd, c.key, date);
      const box = form.querySelector(`[data-k="${CSS.escape(c.key)}"]`);
      box.classList.toggle('has-error', !!(r && r.error));
      box.querySelector('[data-err]').innerHTML = r && r.error ? String(html`<p class="error" role="alert">${r.error}</p>`) : '';
      if (r && r.error) firstBad = firstBad || box; else if (r) rows.push({ ...r, cond: c.key });
    });
    showError(form, null);
    if (firstBad) { firstBad.scrollIntoView({ block: 'start' }); return; }
    if (!rows.length) { showError(form, 'Nothing is picked yet. Tap a number for each condition that bothered you, or use "No symptoms" below.'); return; }
    await store.addEntries(rows, { helper });
    done(`Saved ${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}.`);
  });
  onTap(root.querySelector('#clear'), async () => {
    if (app.dirty && !confirm('You have picked something above that is not saved. Log this as a day with no symptoms instead?')) return;
    if (!helper) {
      const day = store.entries({ from: date, to: date });
      if (day.some((e) => e.kind === 'clear')) { showError(form, 'This day is already logged as having no symptoms.'); return; }
      if (day.some((e) => e.severity > 0)) { showError(form, 'This day already has symptoms logged. If that was a mistake, remove those entries first.'); return; }
    }
    const row = { kind: 'clear', entry_date: date, note: 'No symptoms to report' };
    await store.addEntries([{ ...row, event_end: eventEnd(row) }], { helper });
    done('Logged as a day with no symptoms.');
  });
}

const elapsed = (e) => { const m = Math.max(0, Math.round((Date.now() - new Date(e.started_at)) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

export function endForm(e, today) {
  return html`<form class="endform" data-end="${e.id}" novalidate><div data-error></div>
    <button name="how" value="now">Ended now</button>
    <details><summary>Ended earlier, or got worse</summary>
      <div class="times"><label>Ended at<input type="time" name="time"></label>
      <label>On<input type="date" name="date" value="${today}" max="${today}"></label></div>
      <label>Worst severity<select name="severity"><option value="">Keep ${e.severity}</option>${SCALE.filter((s) => s.n).map((s) => html`<option value="${s.n}">${s.n} ${s.label}</option>`)}</select></label>
      <button class="secondary" name="how" value="set">Save the end</button>
    </details></form>`;
}
export function wireEnd(root, done) {
  root.querySelectorAll('[data-end]').forEach((form) => onSubmit(form, async (fd, btn) => {
    const e = store.entry(form.dataset.end);
    if (!e || !e.ongoing) { done(null); return; }
    const set = (btn && btn.value === 'set') || !!fd.get('time'); // Enter in the time box counts as "save the end"
    if (set && !fd.get('time')) { showError(form, 'Fill in the time it ended, or tap "Ended now".'); return; }
    const r = readEnd(e, { time: set ? fd.get('time') : '', date: fd.get('date'), severity: fd.get('severity') });
    if (r.error) { showError(form, r.error); return; }
    await store.endFlare(e.id, r);
    done('Flare ended, and its length is recorded.');
  }));
}

function dayCards(list) {
  const sig = (x) => [x.kind, x.cond, x.start_time, x.duration_label, x.severity].join('|');
  const seen = {};
  list.forEach((x) => { seen[sig(x)] = (seen[sig(x)] || 0) + 1; });
  return html`<ul class="daylist">${list.slice().reverse().map((e) => {
    const dup = seen[sig(e)] > 1;
    return html`<li class="dayrow"><a href="#/entry/${e.id}" class="daycard${dup ? ' dup' : ''}">${sevBadge(e.severity)}
      <span class="dc-main"><b>${e.kind === 'clear' ? 'No symptoms' : e.cond_name}</b>
        ${e.kind === 'clear' ? '' : html`<span class="muted">${e.start_time ? `${e.start_time} · ` : ''}${durationText(e)}</span>`}
        ${e.note && e.kind !== 'clear' ? html`<span class="muted clip">${e.note}</span>` : ''}
        ${dup ? html`<span class="dup-tag">Looks like a duplicate</span>` : ''}</span>
      <span class="dc-edit">Edit</span></a>
      <button type="button" class="danger" data-remove="${e.id}" aria-label="Remove ${e.kind === 'clear' ? 'this clear day' : e.cond_name}">Remove</button></li>`;
  })}</ul>`;
}

export function checkin({ date: asked } = {}) {
  const today = localDateStr();
  const date = isValidDate(asked) && asked <= today ? asked : today;
  const s = store.settings();
  const conds = store.conditionsByUse(); // worked out once per screen, so it never moves while you tap
  const day = store.entries({ from: date, to: date });
  const open = store.openFlares();
  const waiting = store.pending();
  const bk = backupStatus(s, !store.isEmpty());
  const others = store.otherRecent();
  const who = [...new Set(waiting.map((e) => e.helper_name))].join(' and ');
  return {
    title: 'Check-in',
    body: html`<h1>Check-in</h1>
      ${device() === 'ios' && !isInstalled() ? html`<p class="banner warn">You are using this in Safari, which can erase saved entries. <a href="#/help/install">Add it to your Home Screen</a>, then move your entries with a <a href="#/backup">backup file</a>.</p>` : ''}
      ${waiting.length ? html`<a class="banner" href="#/review"><b>${waiting.length} ${waiting.length === 1 ? 'entry' : 'entries'} from ${who} to review</b><span>Open</span></a>` : ''}
      ${bk.due ? html`<a class="banner warn" href="#/backup"><b>Time to save a backup${bk.last ? '' : '. You have not made one yet'}</b><span>Save</span></a>` : ''}
      ${dayNav('', date, today)}
      ${open.length ? html`<section class="panel open"><h2>Still going</h2>${open.map((e) => html`<div class="openrow">
        <p>${sevBadge(e.severity)} <b>${e.cond_name}</b> since ${e.entry_date === today ? '' : `${shortDate(e.entry_date)} `}${e.start_time} <span class="muted">(${elapsed(e)})</span></p>
        ${endForm(e, today)}
        <button type="button" class="danger" data-remove="${e.id}">Remove (mistake or duplicate)</button></div>`)}</section>` : ''}
      ${day.length ? html`<section><h2>Logged for ${date === today ? 'today' : shortDate(date)}</h2><p class="muted">Tap one to change it.</p>${dayCards(day)}</section>` : ''}
      ${checkinForm(conds, date, today, day.length > 0)}
      ${others >= 3 ? html`<p class="note">You used "Other" ${others} times in the last 30 days. If something keeps coming back, <a href="#/sort-other">give it its own condition</a>.</p>` : ''}
      ${scaleHelp()}
      <p class="muted center"><a href="#/backup">Last backup: ${bk.last ? stamp(bk.last) : 'never'}</a></p>
      ${crisisLine()}`,
    mount(root) {
      wireDayNav(root, '', today);
      wireCheckin(root, conds, date, { done: again });
      wireEnd(root, again);
      root.querySelectorAll('[data-remove]').forEach((b) => onTap(b, async () => {
        if (!confirm('Remove this entry? It leaves your log and reports. A copy stays in the history and in your backups.')) return;
        await store.removeEntry(b.dataset.remove);
        again('Entry removed.');
      }));
    },
  };
}

// The helper sees the check-in and their own entries that are still waiting. Nothing else.
export function helperHome({ date: asked } = {}) {
  const today = localDateStr();
  const date = isValidDate(asked) && asked <= today ? asked : today;
  const name = store.settings().helper_name || 'Helper';
  const conds = store.conditions(); // plain order: "most used first" would hint at what is in the log
  const mine = store.pending().filter((e) => e.helper_name === name);
  return {
    title: 'Helper check-in',
    body: html`<h1>Check-in by ${name}</h1>
      <p class="note">Log what you saw. Each entry waits for the veteran to review it before it counts.</p>
      ${dayNav('/helper', date, today)}
      ${checkinForm(conds, date, today, false)}
      <h2>Waiting for review (${mine.length})</h2>
      ${mine.length ? html`<ul class="daylist">${mine.map((e) => html`<li class="daycard">${sevBadge(e.severity)}<span class="dc-main"><b>${e.kind === 'clear' ? 'No symptoms' : e.cond_name}</b>
        <span class="muted">${shortDate(e.entry_date)}${e.kind === 'clear' ? '' : ` · ${durationText(e)}`}</span>${e.note && e.kind !== 'clear' ? html`<span class="muted">${e.note}</span>` : ''}</span></li>`)}</ul>` : html`<p class="muted">Nothing waiting.</p>`}
      ${scaleHelp()}${crisisLine()}`,
    mount(root) {
      wireDayNav(root, '/helper', today);
      wireCheckin(root, conds, date, { helper: name, done: (msg) => again(`${msg} The veteran will review it before it counts.`) });
    },
  };
}
