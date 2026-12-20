// Change one entry, review a helper's entries, the log list, and sorting "Other".
import { html } from '../utils/html.js';
import * as store from '../data/store.js';
import { DURATIONS, IMPACTS, labelOf } from '../utils/vocab.js';
import { addDays, isValidDate, localDateStr, longDate, shortDate, stamp } from '../utils/dates.js';
import { durationText, eventEnd, readEpisode } from '../logic/entryform.js';
import { go, again, onSubmit, onTap, showError } from '../ui.js';
import { bodyChips, episodeFields, sevBadge, wireFields } from './fields.js';
import { endForm, wireEnd } from './checkin.js';

const dayPath = (d) => (d === localDateStr() ? '/' : `/day/${d}`);
const ACTIONS = { edit: 'Changed', delete: 'Removed', end: 'Flare ended', confirm: 'Confirmed', reject: 'Rejected', merge: 'Other version, from a merged backup' };

export const marks = (e) => [e.late && `entered later (${shortDate(e.logged_date)})`, e.edits && 'edited', e.source === 'helper' && `entered by ${e.helper_name || 'helper'}`].filter(Boolean);

export function entry({ id }) {
  const e = store.entry(id);
  if (!e) return { title: 'Not found', body: html`<h1>That entry is not here</h1><p><a class="btn" href="#/log">Open the log</a></p>` };
  const today = localDateStr();
  const waiting = e.status === 'pending';
  const episode = e.kind === 'episode';
  const back = waiting ? '/review' : dayPath(e.entry_date);
  const conds = store.conditions({ includeInactive: true });
  const exact = /^\d{2}:\d{2}-(\d{2}:\d{2})$/.exec(e.duration_label || '');
  const known = DURATIONS.find((d) => d.label === e.duration_label && d.min === e.duration_min);
  const dur = e.ongoing ? 'ongoing' : known ? known.key : exact ? 'exact' : 'keep';
  const old = store.history(e.id);
  return {
    title: 'Change an entry',
    body: html`<p><a class="btn secondary" href="#${back}">&#8249; Back</a></p>
      <h1>${episode ? e.cond_name : 'Day with no symptoms'}</h1>
      <p class="muted">Entered ${stamp(e.logged_at)}${marks(e).map((m) => html` <span class="badge">${m}</span>`)}</p>
      ${e.ongoing && !waiting ? html`<section class="panel open"><h2>Still going since ${e.start_time}</h2>${endForm(e, today)}</section>` : ''}
      <form id="edit" class="cond" novalidate><div data-error></div>
        <label>Date<input type="date" name="date" value="${e.entry_date}" max="${today}"></label>
        ${episode ? html`<label>Condition<select name="cond">${conds.map((c) => html`<option value="${c.key}"${c.key === e.cond ? html` selected` : ''}>${c.name}</option>`)}</select></label>
          <div class="field-label">Worst severity</div>
          ${episodeFields('x', store.condition(e.cond) || { name: e.cond_name, areas: [], symptoms: [] }, { v: e, dur, end: exact ? exact[1] : '', collapse: false, durNote: dur === 'keep' ? `Recorded as ${durationText(e) || 'no length'}.` : '' })}`
    : html`<label>Note<textarea name="note_x" rows="3" maxlength="4000">${e.note || ''}</textarea></label>`}
        <div class="save-bar"><button class="wide big">${waiting ? 'Save and confirm' : 'Save changes'}</button></div>
      </form>
      ${waiting ? '' : html`<button type="button" class="danger" id="remove">Remove this entry</button>`}
      ${old.length ? html`<h2>Earlier versions</h2><ul class="plain">${old.map((h) => html`<li><b>${ACTIONS[h.action] || h.action}</b> ${stamp(h.changed_at)}<br>
        <span class="muted">Before: ${shortDate(h.before.entry_date)} ${h.before.start_time || ''}${h.before.kind === 'clear' ? ' no symptoms' : html`, ${(store.condition(h.before.cond) || {}).name}, severity ${h.before.severity}, ${durationText(h.before)}`}${h.before.note ? `, "${h.before.note}"` : ''}</span></li>`)}</ul>` : ''}`,
    mount(root) {
      const form = root.querySelector('#edit');
      wireFields(form);
      wireEnd(root, (m) => go(dayPath(e.entry_date), m));
      if (episode) form.elements.cond.addEventListener('change', () => {
        const fd = new FormData(form);
        form.querySelector('[data-body]').innerHTML = String(bodyChips('x', store.condition(fd.get('cond')), { areas: fd.getAll('area_x'), symptoms: fd.getAll('sym_x') }));
      });
      onSubmit(form, async (fd) => {
        const date = fd.get('date');
        if (!isValidDate(date) || date > today) { showError(form, 'Pick a date that is today or earlier.'); return; }
        let patch;
        if (episode) {
          patch = readEpisode(fd, 'x', date, { old: e });
          if (!patch || patch.error) { showError(form, (patch && patch.error) || 'Pick a severity.'); return; }
          patch.cond = fd.get('cond');
        } else {
          patch = { entry_date: date, note: fd.get('note_x').trim() || null };
          patch.event_end = eventEnd({ ...e, ...patch });
        }
        const changed = await store.editEntry(e.id, patch, { confirm: waiting });
        if (waiting) go('/review', changed ? 'Changed and confirmed.' : 'Confirmed.');
        else go(dayPath(date), changed ? 'Changes saved. The earlier version is kept.' : 'Nothing was different, so nothing was changed.');
      });
      onTap(root.querySelector('#remove'), async () => {
        if (!confirm('Remove this entry? It leaves your log and reports. A copy stays in the history and in your backups.')) return;
        await store.removeEntry(e.id);
        go(dayPath(e.entry_date), 'Entry removed.');
      });
    },
  };
}

export function review() {
  const list = store.pending();
  return {
    title: 'Entries to review',
    body: html`<p><a class="btn secondary" href="#/">&#8249; Back</a></p><h1>Entries to review</h1>
      <p>These were entered for you. They do not count or print until you confirm them.</p>
      ${list.length ? list.map((e) => html`<section class="cond">
        <h3>${sevBadge(e.severity)} ${e.kind === 'clear' ? 'No symptoms' : e.cond_name}</h3>
        <p>${longDate(e.entry_date)}${e.start_time ? `, ${e.start_time}` : ''}${e.kind === 'clear' ? '' : html`<br>${durationText(e)}`}</p>
        ${[...e.areas, ...e.symptoms].length ? html`<p>${[...e.areas, ...e.symptoms].join(', ')}</p>` : ''}
        ${e.impacts.length ? html`<p>Stopped you doing: ${e.impacts.map((k) => labelOf(IMPACTS, k)).join('; ')}</p>` : ''}
        ${e.note && e.kind !== 'clear' ? html`<p>"${e.note}"</p>` : ''}${e.mitigation ? html`<p>What helped: ${e.mitigation}</p>` : ''}
        <p class="muted">Entered by ${e.helper_name}, ${stamp(e.logged_at)}</p>
        <div class="actions"><button type="button" data-ok="${e.id}">Confirm</button>
          <a class="btn secondary" href="#/entry/${e.id}">Edit, then confirm</a>
          <button type="button" class="danger" data-no="${e.id}">Reject</button></div></section>`) : html`<p class="muted">Nothing is waiting.</p>`}`,
    mount(root) {
      root.querySelectorAll('[data-ok]').forEach((b) => onTap(b, async () => { await store.confirmEntry(b.dataset.ok); again('Confirmed.'); }));
      root.querySelectorAll('[data-no]').forEach((b) => onTap(b, async () => {
        if (!confirm('Reject this entry? It will never count or print. A copy is kept in your backups.')) return;
        await store.rejectEntry(b.dataset.no);
        again('Rejected.');
      }));
    },
  };
}

export function log(_, q) {
  const cond = store.condition(q.get('c')) ? q.get('c') : '';
  const month = /^\d{4}-\d{2}$/.test(q.get('m') || '') ? q.get('m') : '';
  const rows = store.entries({ cond: cond || undefined, from: month ? `${month}-01` : addDays(localDateStr(), -60), to: month ? `${month}-31` : undefined });
  const days = [...new Set(rows.map((e) => e.entry_date))];
  return {
    title: 'Log',
    body: html`<h1>Log</h1>
      <form class="filters"><label>Condition<select name="c"><option value="">All</option>${store.conditions({ includeInactive: true }).map((c) => html`<option value="${c.key}"${c.key === cond ? html` selected` : ''}>${c.name}</option>`)}</select></label>
        <label>Month<input type="month" name="m" value="${month}" placeholder="YYYY-MM"></label></form>
      <p class="muted">${month ? '' : 'Last 60 days. '}${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}. Tap one to change it.</p>
      ${days.map((d) => html`<h2 class="dayhead"><a href="#${dayPath(d)}">${longDate(d)}</a></h2><ul class="daylist">${rows.filter((e) => e.entry_date === d).map((e) => html`<li><a class="daycard" href="#/entry/${e.id}">${sevBadge(e.severity)}
        <span class="dc-main"><b>${e.kind === 'clear' ? 'No symptoms' : e.cond_name}</b>${e.kind === 'clear' ? '' : html`<span class="muted">${e.start_time ? `${e.start_time} · ` : ''}${durationText(e)}</span>`}
        ${e.note && e.kind !== 'clear' ? html`<span class="muted clip">${e.note}</span>` : ''}${marks(e).length ? html`<span class="muted">${marks(e).join(' · ')}</span>` : ''}</span></a></li>`)}</ul>`)}`,
    mount(root) {
      const f = root.querySelector('.filters');
      f.addEventListener('submit', (ev) => ev.preventDefault());
      f.addEventListener('change', () => { location.hash = `/log?${new URLSearchParams(new FormData(f))}`; });
    },
  };
}

export function sortOther() {
  const rows = store.entries({ cond: 'other' });
  const targets = store.conditions({ includeInactive: true }).filter((c) => c.key !== 'other');
  return {
    title: 'Sort "Other"',
    body: html`<p><a class="btn secondary" href="#/settings">&#8249; Settings</a></p><h1>Sort "Other" entries</h1>
      ${rows.length ? html`<p>Tick the entries that belong together, then move them. Each move is kept in the entry's history and prints with the "E" (edited) mark.</p>
      <form id="sort" novalidate><ul class="daylist">${rows.map((e) => html`<li><label class="daycard"><input type="checkbox" name="ids" value="${e.id}">${sevBadge(e.severity)}
        <span class="dc-main"><b>${shortDate(e.entry_date)}</b><span class="muted">${e.note || '(no note)'}</span></span></label></li>`)}</ul>
        <div class="panel"><h2>Move the ticked ones to</h2><div data-error></div>
          <label>A condition you have<select name="target"><option value="">(a new one, named below)</option>${targets.map((c) => html`<option value="${c.key}">${c.name}</option>`)}</select></label>
          <label>Or a new condition<input type="text" name="name" maxlength="80" placeholder="Example: Left elbow"></label>
          <button>Move</button></div></form>` : html`<p class="muted">Nothing left under Other.</p>`}`,
    mount(root) {
      const form = root.querySelector('#sort');
      if (form) onSubmit(form, async (fd) => {
        const ids = fd.getAll('ids');
        const name = fd.get('name').trim();
        if (!ids.length) { showError(form, 'Tick at least one entry.'); return; }
        if (!fd.get('target') && !name) { showError(form, 'Pick a condition, or type a name for a new one.'); return; }
        const c = fd.get('target') ? store.condition(fd.get('target')) : store.conditionNamed(name) || await store.addCondition(name);
        if (c.key === 'other') { showError(form, 'They are already under Other. Pick a different name.'); return; }
        await store.moveEntries(ids, c.key);
        again(`Moved ${ids.length} to ${c.name}.`);
      });
    },
  };
}
