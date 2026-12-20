// Report options, and the printable report itself.
import { html } from '../utils/html.js';
import * as store from '../data/store.js';
import { SCALE, IMPACTS, labelOf } from '../utils/vocab.js';
import { addDays, isValidDate, localDateStr, longDate, shortDate } from '../utils/dates.js';
import { durationText, fmtDuration } from '../logic/entryform.js';
import { conditionStats, coverage, helperSummary } from '../logic/stats.js';
import { chartSvg } from '../logic/chart.js';
import { COPIES, DRAFT, helperCertification, veteranCertification } from '../text/certifications.js';
import { showError } from '../ui.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function readParams(q) {
  const today = localDateStr();
  const last = store.lastReport();
  const first = store.firstEntryDate() || today;
  const next = last && addDays(last.date_to, 1);
  let from = isValidDate(q.get('from')) ? q.get('from') : last ? (next > today ? last.date_from : next) : first;
  let to = isValidDate(q.get('to')) ? q.get('to') : today;
  if (to > today) to = today;
  if (from > to) from = to;
  const all = store.entries();
  const conds = store.conditions({ includeInactive: true });
  const stats = conds.map((c) => conditionStats(all, c, from, to));
  const asked = q.has('picked') ? q.getAll('c') : null;
  const keys = asked || stats.filter((s) => s.n || s.ongoing).map((s) => s.cond.key);
  return { today, from, to, last, first, all, conds, stats, keys, exam: isValidDate(q.get('exam')) ? q.get('exam') : '', note: (q.get('note') || '').slice(0, 200) };
}
const query = (p, keys) => new URLSearchParams([['from', p.from], ['to', p.to], ['exam', p.exam], ['note', p.note], ['picked', '1'], ...keys.map((k) => ['c', k])]).toString();
const flareDates = (f, d = shortDate) => (f.days > 1 ? `${d(f.start)} to ${shortDate(f.end)}` : d(f.end));

export function reportForm(_, q) {
  const p = readParams(q);
  const cov = coverage(p.all, p.from, p.to);
  const waiting = store.pending().filter((e) => e.entry_date >= p.from && e.entry_date <= p.to).length;
  const flares = p.stats.filter((s) => s.fl.last);
  const listed = p.conds.filter((c) => c.active || p.stats.find((s) => s.cond === c).n);
  return {
    title: 'Report',
    body: html`<h1>Report for an exam</h1>
      <p>Pick the period and the conditions this exam covers. ${p.last ? `Your last report ended ${longDate(p.last.date_to)}, so this one starts after it.` : 'This starts at your first entry.'}</p>
      ${waiting ? html`<a class="banner warn" href="#/review"><b>${plural(waiting, 'helper entry', 'helper entries')} in this period not confirmed. They will not print.</b><span>Review</span></a>` : ''}
      <form id="rform" novalidate><div data-error></div>
        <div class="times"><label>From<input type="date" name="from" value="${p.from}" max="${p.today}"></label>
          <label>To<input type="date" name="to" value="${p.to}" max="${p.today}"></label></div>
        ${p.from > p.first ? html`<p><button type="button" class="link" id="fromfirst">Start from my first entry (${shortDate(p.first)})</button></p>` : ''}
        <label>Exam date <span class="hint">optional</span><input type="date" name="exam" value="${p.exam}"></label>
        <label>Exam or clinic, for the top of the page <span class="hint">optional</span><input type="text" name="note" value="${p.note}" maxlength="200" placeholder="Example: C&amp;P exam, back"></label>
        <div class="field-label">Conditions to print</div>
        <div class="chips">${listed.map((c) => html`<label class="chip"><input type="checkbox" name="c" value="${c.key}"${p.keys.includes(c.key) ? html` checked` : ''}><span>${c.name}</span></label>`)}</div>
        <p><button type="button" class="link" data-all="1">Pick all</button> &nbsp; <button type="button" class="link" data-all="">Pick none</button></p>
        <div class="save-bar"><button class="wide big">Open printable report</button></div>
      </form>
      <h2>Flare-ups at a glance</h2>
      <p class="muted">A flare-up is any entry rated 3 or higher. Back-to-back days count as one.</p>
      ${flares.length ? flares.map((s) => { const f = s.fl, L = f.last; return html`<div class="statcard"><h3>${s.cond.name}</h3>
        <p>Last: <b>${L.ongoing ? 'now' : flareDates(L)}</b>, worst ${L.worst}${L.days > 1 ? `, ${L.days} days` : ''}</p>
        <p>Last 30 days: <b>${f.last30}</b> &middot; Last 90 days: <b>${f.last90}</b> &middot; This period: <b>${f.n}</b>${f.worstN ? html` (${f.worstN} reached 4 or 5)` : ''}</p></div>`; }) : html`<p class="muted">None logged yet.</p>`}
      <h2>This period: ${shortDate(p.from)} to ${shortDate(p.to)}</h2>
      <p>Logged on ${cov.logged} of ${plural(cov.days, 'day')}. Days you did not log are not counted as good days.</p>
      ${p.stats.filter((s) => s.n).map((s) => html`<div class="statcard"><h3>${s.cond.name}</h3>
        <p>${plural(s.n, 'episode')}${s.perWeek != null ? `, ${s.perWeek} a week` : ''} &middot; average ${s.avgSeverity ?? '-'}, worst ${s.worst ?? '-'}${s.avgDuration != null ? html` &middot; usually ${fmtDuration(s.avgDuration)}` : ''}</p>
        <p><a href="#/report/print?${query(p, [s.cond.key])}">Print only this</a></p></div>`)}`,
    mount(root) {
      const form = root.querySelector('#rform');
      const params = () => { const u = new URLSearchParams(new FormData(form)); u.set('picked', '1'); return u; };
      const redraw = () => { location.hash = `/report?${params()}`; };
      ['from', 'to'].forEach((n) => form.elements[n].addEventListener('change', () => { if (isValidDate(form.elements[n].value)) redraw(); }));
      const ff = root.querySelector('#fromfirst');
      if (ff) ff.addEventListener('click', () => { form.elements.from.value = p.first; redraw(); });
      root.querySelectorAll('[data-all]').forEach((b) => b.addEventListener('click', () => form.querySelectorAll('[name=c]').forEach((x) => { x.checked = !!b.dataset.all; })));
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (!params().has('c')) { showError(form, 'Pick at least one condition.'); return; }
        location.hash = `/report/print?${params()}`;
      });
    },
  };
}

const sevBox = (n) => html`<span class="sevbox s${n}">${n}</span>`;
const yr = (d) => html`<span class="yr">/${d.slice(2, 4)}</span>`;
const markLetters = (e) => [e.late ? 'L' : '', e.edits ? 'E' : '', e.source === 'helper' ? 'H' : ''].join(' ').trim();
const markNotes = (e) => html`${e.late ? html`<div class="small">entered ${shortDate(e.logged_date)}</div>` : ''}${e.source === 'helper' ? html`<div class="small">entered by ${e.helper_name || 'helper'}, confirmed by veteran ${e.confirmed_at ? shortDate(localDateStr(new Date(e.confirmed_at))) : ''}</div>` : ''}`;

function conditionSection(st) {
  const f = st.fl;
  return html`<section class="page cond">
    <h2>${st.cond.name}${st.cond.claim_note ? html` <span class="claim">(${st.cond.claim_note})</span>` : ''}</h2>
    <p class="lead">${st.n ? html`<b>${st.n}</b> episode${st.n === 1 ? '' : 's'} logged in ${plural(st.days, 'day')}${st.perWeek != null ? html`: about <b>${st.perWeek} per week</b>` : ''}${st.perMonth != null ? ` (${st.perMonth} per month)` : ''}, on ${plural(st.symptomDays, 'day', 'different days')}.
      Average severity <b>${st.avgSeverity ?? '-'}</b>, worst <b>${st.worst ?? '-'}</b>${st.worstEntry ? ` (${shortDate(st.worstEntry.entry_date)})` : ''}.
      ${plural(st.severeN, 'episode')} rated 3 or higher (required interrupting work or lying down).
      ${st.avgDuration != null ? html`Average length <b>${fmtDuration(st.avgDuration)}</b>, longest ${fmtDuration(st.longest)}, about ${fmtDuration(Math.round(st.totalMinutes))} in total.` : ''}` : 'No finished episodes logged for this condition in this period.'}
      ${st.ongoing ? `${plural(st.ongoing, 'episode')} still going when this was printed, not counted in these figures.` : ''}</p>
    ${f.n || f.last ? html`<p class="lead"><b>Flare-ups (rated 3+):</b> ${f.n ? html`<b>${f.n}</b> in this period${f.perMonth != null ? html`, about <b>${f.perMonth} per month</b>` : ''}; ${f.worstN} reached 4 or 5, ${f.multiDay} lasted more than one day.` : 'none in this period.'}
      ${f.last ? html`Most recent: <b>${f.last.ongoing ? `in progress since ${longDate(f.last.start)}` : flareDates(f.last, longDate)}</b>, worst ${f.last.worst}.` : ''}</p>` : ''}
    ${f.list.length ? html`<table class="log"><thead><tr><th class="d">Flare-up</th><th>Days</th><th class="sv">Worst</th><th>Hours logged</th><th>What it stopped me doing</th><th class="m">Mark</th></tr></thead><tbody>
      ${f.list.slice().reverse().map((x) => html`<tr><td class="d2">${flareDates(x)}${yr(x.end)}${x.ongoing ? ' (still going)' : ''}</td><td>${x.days}</td><td class="sv">${sevBox(x.worst)}</td><td>${x.hours || '-'}</td><td>${x.impacts.map((k) => labelOf(IMPACTS, k)).join('; ')}</td><td class="m">${[x.late ? 'L' : '', x.edited ? 'E' : '', x.helper ? 'H' : ''].join(' ')}</td></tr>`)}</tbody></table>` : ''}
    ${st.impacts.length ? html`<p class="lead"><b>What it stopped me doing:</b> ${st.impacts.map((i) => `${i.label.toLowerCase()} (${i.n}x)`).join('; ')}.</p>` : ''}
    ${st.n ? html`${chartSvg(st)}<table class="log"><thead><tr><th class="d">Date</th><th class="t">Start</th><th class="l">Length</th><th class="sv">Sev</th><th>Where / what</th><th>What it stopped / what helped</th><th>Notes</th><th class="m">Mark</th></tr></thead><tbody>
      ${st.episodes.slice().reverse().map((e) => html`<tr><td class="d">${shortDate(e.entry_date)}${yr(e.entry_date)}</td><td class="t">${e.start_time || ''}</td><td class="l">${durationText(e)}</td><td class="sv">${sevBox(e.severity)}</td>
        <td>${[...e.areas, ...e.symptoms].join(', ')}</td><td>${e.impacts.map((k) => labelOf(IMPACTS, k)).join('; ')}${e.impacts.length && e.mitigation ? '. ' : ''}${e.mitigation ? `Did: ${e.mitigation}` : ''}</td>
        <td class="note">${e.note || ''}</td><td class="m">${markLetters(e)}${markNotes(e)}</td></tr>`)}</tbody></table>` : ''}
  </section>`;
}

const signTable = (name, p) => html`<table class="sigtable">
  <tr><td class="lbl">Signature</td><td class="line"></td></tr><tr><td class="lbl">Printed name</td><td class="line">${name}</td></tr><tr><td class="lbl">Date signed</td><td class="line"></td></tr>
  ${p ? html`<tr><td class="lbl">Exam date</td><td class="line">${p.exam ? longDate(p.exam) : ''}</td></tr><tr><td class="lbl">Exam / facility</td><td class="line">${p.note}</td></tr>` : ''}</table>`;

// Chrome and Edge can print the name, page number and initials line on every page.
const canFoot = () => 'CSSMarginRule' in window;
const cssText = (t) => String(t).replace(/[\\"]/g, '\\$&').replace(/[\r\n]/g, ' ');

export function reportPrint(_, q) {
  const p = readParams(q);
  const s = store.settings();
  const chosen = p.stats.filter((x) => p.keys.includes(x.cond.key));
  const cov = coverage(p.all, p.from, p.to);
  const helpers = helperSummary(p.all, chosen.map((x) => x.cond), p.from, p.to);
  const name = s.report_name;
  const range = `${longDate(p.from)} to ${longDate(p.to)}`;
  const foot = canFoot() ? '' : html`<p class="pagefoot">${name || 'Name ____________________'} &nbsp; printed ${p.today} &nbsp; Initials ________</p>`;
  return {
    title: `Symptom log ${p.from} to ${p.to}`,
    sheet: 'report',
    body: html`<div class="toolbar noprint">
        <button type="button" id="print">Print / Save as PDF</button>
        <a href="#/report?${query(p, p.keys)}">Back to report options</a>
        ${name ? '' : html`<span><b>Your name is blank.</b> <a href="#/settings">Add it in Settings</a>, or write it in by hand.</span>`}
        ${DRAFT ? html`<span><b>Draft:</b> the certification wording has not been reviewed by a VSO yet.</span>` : ''}
        <span>${canFoot() ? 'In the print window, leave the browser\'s own "Headers and footers" turned off.' : 'This browser cannot number the pages. For page numbers and an initials line on every page, print from Chrome or Edge.'}</span>
      </div>
      <section class="page">
        <header class="doc-head"><div><h1>Symptom Log</h1><p class="sub">${name || 'Name ______________________________'} &nbsp;&middot;&nbsp; VA file no. ____________________</p></div>
          <div class="right"><p><b>Period:</b> ${range}</p><p><b>Printed:</b> ${longDate(p.today)}</p>${p.exam || p.note ? html`<p><b>Exam:</b> ${[p.exam && longDate(p.exam), p.note].filter(Boolean).join(' · ')}</p>` : ''}</div></header>
        <h3>Summary</h3>
        <table class="sum"><thead><tr><th>Condition</th><th>Episodes</th><th>Per week</th><th>Days with symptoms</th><th>Avg severity</th><th>Worst</th><th>Severity 3+</th><th>Avg length</th><th>Longest</th></tr></thead><tbody>
          ${chosen.map((x) => html`<tr><td><b>${x.cond.name}</b></td><td>${x.n}</td><td>${x.perWeek ?? '-'}</td><td>${x.symptomDays} of ${x.days}</td><td>${x.avgSeverity ?? '-'}</td><td>${x.worst ?? '-'}</td><td>${x.severeN}${x.severeN && x.severePerMonth != null ? ` (${x.severePerMonth}/mo)` : ''}</td><td>${fmtDuration(x.avgDuration) || '-'}</td><td>${fmtDuration(x.longest) || '-'}</td></tr>`)}</tbody></table>
        <h3>Flare-ups</h3>
        <table class="sum"><thead><tr><th>Condition</th><th>Most recent flare-up</th><th>Flare-ups this period</th><th>Per month</th><th>Reached 4 or 5</th><th>Lasted 2+ days</th><th>Logged within ${s.late_hours} hours</th></tr></thead><tbody>
          ${chosen.map((x) => { const f = x.fl, L = f.last; return html`<tr><td><b>${x.cond.name}</b></td><td>${L ? `${L.ongoing ? `In progress since ${longDate(L.start)}` : flareDates(L, longDate)}, worst ${L.worst}` : 'none logged'}</td><td>${f.n}</td><td>${f.n && f.perMonth != null ? f.perMonth : '-'}</td><td>${f.worstN}</td><td>${f.multiDay}</td><td>${f.n ? `${f.onTime} of ${f.n}` : '-'}</td></tr>`; })}</tbody></table>
        <p class="small">A <b>flare-up</b> is an episode I rated 3 or higher (3 = required interrupting work or my primary activity, or lying down). Entries on back-to-back days are counted as one flare-up.</p>
        <p class="small">Logged on ${cov.logged} of ${plural(cov.days, 'day')} in this period${cov.clear ? `, ${cov.clear} of them logged as having no symptoms` : ''}. A day with no entry was not logged; it does not mean the day was symptom-free.</p>
        <div class="cols"><div><h3>Severity scale</h3><table class="scale">${SCALE.map((x) => html`<tr><td class="n s${x.n}">${x.n}</td><td><b>${x.label}</b> - ${x.text}</td></tr>`)}</table></div>
          <div><h3>How to read the entries</h3><ul class="small">
            <li><b>Episodes</b> are counted per condition. Averages use only that condition's own entries.</li>
            <li><b>Length</b> is the time from start to end. "Most of the day" counts as about 12 hours, "All day" as 16 waking hours.</li>
            <li><b>L</b> = entered later than ${s.late_hours} hours after the episode (the date entered is shown).</li>
            <li><b>E</b> = corrected after entry. The app keeps every earlier version.</li>
            ${helpers.length ? html`<li><b>H</b> = entered by my helper, then reviewed and confirmed by me.</li>` : ''}</ul></div></div>
        ${helpers.map((h) => html`<h3>Entries made by a helper: ${h.name}</h3><table class="sum helper"><thead><tr><th>Condition</th><th>Helper entries I confirmed</th></tr></thead><tbody>${h.rows.map((r) => html`<tr><td>${r.name}</td><td>${r.n}</td></tr>`)}<tr><td><b>Total</b></td><td><b>${h.total}</b></td></tr></tbody></table>`)}
        ${foot}
      </section>
      ${chosen.map(conditionSection)}
      <section class="page sign"><h2>Certification</h2>
        ${veteranCertification({ hours: s.late_hours, helpers: helpers.map((h) => h.name) }).map((t) => html`<p>${t}</p>`)}
        <p>Conditions in this report: ${chosen.map((x) => x.cond.name).join('; ')}. Period: ${range}.</p>
        ${signTable(name, p)}<p class="small">${COPIES}</p>${foot}</section>
      ${helpers.map((h) => html`<section class="page sign"><h2>Helper's certification</h2>
        ${helperCertification(h).map((t) => html`<p>${t}</p>`)}<p>Conditions: ${h.rows.map((r) => `${r.name} (${r.n})`).join('; ')}. Period: ${range}.</p>${signTable(h.name)}${foot}</section>`)}`,
    mount(root) {
      const style = document.createElement('style');
      style.textContent = `@page {
        @bottom-left { content: "${cssText(name || 'Symptom log')}  -  printed ${p.today}"; font-size: 8pt; color: #444; }
        @bottom-center { content: "Page " counter(page) " of " counter(pages); font-size: 8pt; color: #444; }
        @bottom-right { content: "Initials ________"; font-size: 9pt; color: #000; } }`;
      root.append(style);
      root.querySelector('#print').addEventListener('click', async () => {
        // Remembered so the next report can start where this one ended.
        try { await store.logReport({ date_from: p.from, date_to: p.to, conditions: p.keys, exam_note: [p.exam, p.note].filter(Boolean).join(' · ') || null }); } catch (e) { console.error(e); }
        window.print();
      });
    },
  };
}
