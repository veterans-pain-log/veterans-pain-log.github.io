// One condition's entry fields, used by check-in, edit and the helper screen. Field names end
// in the condition's key (check-in) or "x" (edit); logic/entryform.js reads them.
import { html } from '../utils/html.js';
import { SCALE, DURATIONS, IMPACTS } from '../utils/vocab.js';
import { app } from '../ui.js';

const chips = (name, items, on = []) => html`<div class="chips">${items.map((i) => html`<label class="chip"><input type="checkbox" name="${name}" value="${i.key ?? i}"${on.includes(i.key ?? i) ? html` checked` : ''}><span>${i.label ?? i}</span></label>`)}</div>`;
const union = (a, b) => [...new Set([...a, ...b])];

// The condition's own chips, plus any the entry already has that were since taken off the list.
export function bodyChips(k, c, v = {}) {
  const areas = union(c.areas, v.areas || []);
  const symptoms = union(c.symptoms, v.symptoms || []);
  return html`${areas.length ? html`<div class="field-label">Where</div>${chips(`area_${k}`, areas, v.areas)}` : ''}
    ${symptoms.length ? html`<div class="field-label">What</div>${chips(`sym_${k}`, symptoms, v.symptoms)}` : ''}`;
}

export const sevBadge = (n) => html`<span class="sevdot s${n}">${n}</span>`;

// v: an entry being edited. dur: which duration is chosen. collapse: hide details until a severity is tapped.
export function episodeFields(k, c, { v = {}, dur = '', end = '', collapse = true, durNote = '' } = {}) {
  const durChip = (key, label) => html`<label class="chip"><input type="radio" name="dur_${k}" value="${key}"${dur === key ? html` checked` : ''}><span>${label}</span></label>`;
  return html`
    <div class="sev" role="radiogroup" aria-label="Worst severity, ${c.name}">
      ${SCALE.filter((s) => s.n > 0 || !collapse).map((s) => html`<label class="sevchip s${s.n}">
        <input type="radio" name="sev_${k}" value="${s.n}"${v.severity === s.n ? html` checked` : ''}${collapse ? '' : html` data-keep`}>
        <span><b>${s.n}</b><small>${s.label}</small></span></label>`)}
    </div>
    <div class="details"${collapse ? html` hidden` : ''}>
      <div class="field-label">How long did it last?</div>
      ${durNote ? html`<p class="muted small">${durNote}</p>` : ''}
      <div class="chips" role="radiogroup" aria-label="How long, ${c.name}">
        ${dur === 'keep' ? durChip('keep', 'Leave as is') : ''}
        ${DURATIONS.map((d) => durChip(d.key, d.label))}${durChip('ongoing', 'Still going')}${durChip('exact', 'Exact times')}
      </div>
      <div class="times">
        <label>Started <span class="hint">optional</span><input type="time" name="start_${k}" value="${v.start_time || ''}"></label>
        <label class="endtime"${dur === 'exact' ? '' : html` hidden`}>Ended<input type="time" name="end_${k}" value="${end}"></label>
      </div>
      <div data-body>${bodyChips(k, c, v)}</div>
      <div class="field-label">What it stopped you doing</div>
      ${chips(`imp_${k}`, IMPACTS, v.impacts)}
      <label class="mt">Note <span class="hint">optional - you can use the keyboard's microphone</span>
        <textarea name="note_${k}" rows="2" maxlength="4000">${v.note || ''}</textarea></label>
      <label>What helped / what you did <span class="hint">optional</span>
        <input type="text" name="mit_${k}" value="${v.mitigation || ''}" maxlength="1000"></label>
    </div>`;
}

// Tapping a severity opens the details; tapping the same one again clears it.
export function wireFields(form) {
  form.querySelectorAll('.sev').forEach((group) => {
    const details = group.nextElementSibling;
    let last = (group.querySelector('input:checked') || {}).value ?? null;
    group.querySelectorAll('input').forEach((r) => r.addEventListener('click', () => {
      if ('keep' in r.dataset) return;
      if (last === r.value) { r.checked = false; last = null; details.hidden = true; return; }
      const first = last === null;
      last = r.value;
      details.hidden = false;
      if (first) details.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    }));
  });
  form.addEventListener('change', (ev) => {
    app.dirty = true;
    const box = ev.target.closest('.has-error');
    if (box) { box.classList.remove('has-error'); box.querySelector('[data-err]').innerHTML = ''; }
    form.classList.add('dirty');
    if (ev.target.name && ev.target.name.startsWith('dur_')) ev.target.closest('.details').querySelector('.endtime').hidden = ev.target.value !== 'exact';
  });
  form.addEventListener('input', () => { app.dirty = true; });
}

export const scaleHelp = () => html`<details id="scale"><summary>What the numbers mean (0-5)</summary>
  <dl class="scale">${SCALE.map((s) => html`<dt>${sevBadge(s.n)} ${s.label}</dt><dd>${s.text}</dd>`)}</dl></details>`;

export const crisisLine = () => html`<p class="crisis">Veterans Crisis Line: <a href="tel:988">dial 988</a>, then press 1. Or <a href="sms:838255">text 838255</a>.</p>`;
