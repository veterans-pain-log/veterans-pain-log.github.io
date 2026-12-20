// Settings: name, conditions, PINs, helper. And the backup screen.
import { html } from '../utils/html.js';
import * as store from '../data/store.js';
import * as backup from '../data/backup.js';
import * as pins from '../data/pins.js';
import { longDate, stamp } from '../utils/dates.js';
import { again, app, canShare, download, errorBox, go, onSubmit, onTap, share, showError } from '../ui.js';

const BACKUP_CHOICES = [[7, 'Every week'], [14, 'Every 2 weeks'], [30, 'Every month']];
export const backupSelect = (now) => html`<select name="backup_days">${BACKUP_CHOICES.map(([d, t]) => html`<option value="${d}"${d === now ? html` selected` : ''}>${t}</option>`)}</select>`;

export const pinInputs = () => html`<label>New PIN <span class="hint">4 to 8 numbers</span><input type="password" name="pin" inputmode="numeric" autocomplete="off" maxlength="8"></label>
  <label>Same PIN again<input type="password" name="pin2" inputmode="numeric" autocomplete="off" maxlength="8"></label>`;
// Returns an error message, or null when saved.
export async function savePin(role, fd) {
  if (!pins.validPin(fd.get('pin'))) return 'Use 4 to 8 numbers.';
  return fd.get('pin') !== fd.get('pin2') ? 'The two PINs do not match. Type them again.' : pins.setPin(role, fd.get('pin'));
}

function pinPanel(role, title, about, extra = '') {
  const on = pins.isSet(role);
  return html`<details class="pin"><summary><b>${title}</b> <span class="badge">${on ? 'On' : 'Off'}</span></summary><p>${about}</p>
    <form data-pin="${role}" novalidate><div data-error></div>${extra}${pinInputs()}
      <div class="actions"><button>${on ? 'Change PIN' : 'Turn on'}</button>${on ? html`<button type="button" class="danger" data-off="${role}">Turn off</button>` : ''}</div></form></details>`;
}

export function settings() {
  const s = store.settings();
  const conds = store.conditions({ includeInactive: true });
  const locked = pins.isSet('veteran');
  return {
    title: 'Settings',
    body: html`<h1>Settings</h1>
      <p><a class="btn wide" href="#/backup">Backup and restore</a></p>
      <form id="general" class="panel" novalidate><h2>Report and reminders</h2><div data-error></div>
        <label>Your name, as it should print<input type="text" name="report_name" value="${s.report_name}" maxlength="120" autocomplete="name"></label>
        <label>Remind me to save a backup${backupSelect(s.backup_days)}</label>
        <label>Mark an entry "entered later" after this many hours<input type="number" name="late_hours" value="${s.late_hours}" min="1" max="72" inputmode="numeric"></label>
        <button>Save</button></form>
      <section><h2>Conditions</h2><p class="muted">Tap one to change its name or choices, or to hide it.</p>
        <ul class="daylist">${conds.map((c) => html`<li><a class="daycard" href="#/condition/${c.key}"><span class="dc-main"><b>${c.name}</b>${c.active ? '' : html`<span class="muted">Hidden from check-in</span>`}${c.claim_note ? html`<span class="muted">${c.claim_note}</span>` : ''}</span><span class="dc-edit">Edit</span></a></li>`)}</ul>
        <form id="add" class="panel" novalidate><div data-error></div><label>Add a condition<input type="text" name="name" maxlength="80" placeholder="Example: Left elbow"></label><button>Add</button></form>
        <p><a href="#/sort-other">Sort "Other" entries into a condition</a></p></section>
      <section><h2>Privacy PINs</h2>
        <p>All optional. A PIN keeps family members who share this device out of your log. It is a curtain, not a safe: your entries are not encrypted, and someone skilled with computers could still get to them. Your phone's own lock is the real protection.</p>
        ${pinPanel('veteran', 'Your PIN', 'Opens everything. You will be asked for it each time the app opens.')}
        ${locked ? html`${pinPanel('agent', 'Trusted-agent PIN', 'For someone you trust to let you back in if you forget your PIN. It only opens a screen to set a new PIN for you. It cannot show your log.')}
          ${pinPanel('helper', 'Helper PIN', 'For a spouse or caregiver who logs entries for you. They see only the check-in screen and their own entries waiting for you. Nothing they enter counts until you confirm it.', html`<label>Helper's name, as it should print<input type="text" name="helper_name" value="${s.helper_name}" maxlength="80"></label>`)}
          <p><button type="button" class="secondary" id="lock">Lock now</button></p>` : html`<p class="muted">Turn on your own PIN first. Then you can add a trusted agent or a helper.</p>`}</section>`,
    mount(root) {
      onSubmit(root.querySelector('#general'), async (fd) => {
        const h = Number(fd.get('late_hours'));
        if (!Number.isInteger(h) || h < 1 || h > 72) { showError(root.querySelector('#general'), 'Hours must be a whole number from 1 to 72.'); return; }
        await store.saveSettings({ report_name: fd.get('report_name').trim(), backup_days: Number(fd.get('backup_days')), late_hours: h });
        again('Saved.');
      });
      onSubmit(root.querySelector('#add'), async (fd) => {
        const name = fd.get('name').trim();
        const form = root.querySelector('#add');
        if (!name) { showError(form, 'Type a name first.'); return; }
        if (store.conditionNamed(name)) { showError(form, 'You already have a condition with that name.'); return; }
        const c = await store.addCondition(name);
        go(`/condition/${c.key}`, `${c.name} added. You can list its choices here, or leave them blank.`);
      });
      root.querySelectorAll('[data-pin]').forEach((form) => onSubmit(form, async (fd) => {
        const role = form.dataset.pin;
        const helper = role === 'helper' ? fd.get('helper_name').trim() : null;
        if (helper === '') { showError(form, 'Type the helper\'s name. It prints on the report.'); return; }
        const err = await savePin(role, fd);
        if (err) { showError(form, err); return; }
        if (helper) await store.saveSettings({ helper_name: helper });
        again('PIN saved. Write it down somewhere safe.');
      }));
      root.querySelectorAll('[data-off]').forEach((b) => onTap(b, async () => {
        const all = b.dataset.off === 'veteran' && (pins.isSet('agent') || pins.isSet('helper'));
        if (!confirm(all ? 'Turn off your PIN? This also turns off the trusted-agent and helper PINs. Anyone who opens the app will see your log.' : 'Turn off this PIN?')) return;
        await pins.clearPin(b.dataset.off);
        again('PIN turned off.');
      }));
      onTap(root.querySelector('#lock'), () => app.lock());
    },
  };
}

export function condition({ key }) {
  const c = store.condition(key);
  if (!c) return { title: 'Not found', body: html`<h1>That condition is not here</h1><p><a class="btn" href="#/settings">Settings</a></p>` };
  const lines = (a) => a.join('\n');
  return {
    title: c.name,
    body: html`<p><a class="btn secondary" href="#/settings">&#8249; Settings</a></p><h1>${c.name}</h1>
      <form id="cond" class="panel" novalidate><div data-error></div>
        <label>Name<input type="text" name="name" value="${c.name}" maxlength="80"></label>
        <label>Note for the report <span class="hint">optional. Example: new claim, increase</span><input type="text" name="claim_note" value="${c.claim_note}" maxlength="120"></label>
        <label>Where it hurts <span class="hint">one per line</span><textarea name="areas" rows="6">${lines(c.areas)}</textarea></label>
        <label>Symptoms <span class="hint">one per line</span><textarea name="symptoms" rows="6">${lines(c.symptoms)}</textarea></label>
        ${c.key === 'other' ? '' : html`<label>Order <span class="hint">lower numbers come first</span><input type="number" name="sort" value="${c.sort}" inputmode="numeric" step="any"></label>
        <label class="check"><input type="checkbox" name="active"${c.active ? html` checked` : ''}> Show on the check-in screen</label>`}
        <button class="wide big">Save</button></form>
      <p class="muted">Hiding a condition keeps all its entries. They still show in the log and can still be printed.</p>`,
    mount(root) {
      const form = root.querySelector('#cond');
      onSubmit(form, async (fd) => {
        const name = fd.get('name').trim();
        const split = (t) => [...new Set(t.split('\n').map((x) => x.trim().slice(0, 100)).filter(Boolean))];
        if (!name) { showError(form, 'It needs a name.'); return; }
        const same = store.conditionNamed(name);
        if (same && same.key !== key) { showError(form, 'You already have a condition with that name.'); return; }
        const patch = { name, claim_note: fd.get('claim_note').trim(), areas: split(fd.get('areas')), symptoms: split(fd.get('symptoms')) };
        if (key !== 'other') Object.assign(patch, { sort: Number(fd.get('sort')) || 0, active: fd.has('active') });
        await store.saveCondition(key, patch);
        go('/settings', `${name} saved.`);
      });
    },
  };
}

// ---- backup ----
const summary = (data) => {
  const d = backup.describe(data);
  return html`<p><b>${d.count} ${d.count === 1 ? 'entry' : 'entries'}</b>${d.from ? `, from ${longDate(d.from)} to ${longDate(d.to)}` : ''}.${d.made ? ` Backup made ${stamp(d.made)}.` : ''}</p>
    ${data.skipped ? html`<p class="error-box">${data.skipped} ${data.skipped === 1 ? 'entry in this file is' : 'entries in this file are'} damaged and cannot be read. The rest can be restored.</p>` : ''}`;
};

// Pick a file, show what is in it, then run onConfirm(data). Used here, at setup and on the lock screen.
export function wireRestore(box, { describeMerge = false, button, warn = '', onConfirm }) {
  box.innerHTML = String(html`<label>Choose your backup file <span class="hint">named VPL-backup and a date</span><input type="file" accept=".json,application/json,text/plain"></label><div data-preview></div>`);
  const out = box.querySelector('[data-preview]');
  box.querySelector('input').addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    if (!file) { out.innerHTML = ''; return; }
    let data;
    try { data = backup.parseBackup(await file.text()); } catch (e) { out.innerHTML = String(errorBox(e.message)); return; }
    const plan = describeMerge ? backup.planMerge(data) : null;
    out.innerHTML = String(html`<div class="panel"><h3>What is in this file</h3>${summary(data)}
      ${plan ? html`<p>Adding it to the log on this device would bring in <b>${plan.added} new</b> and update ${plan.updated}. ${plan.same} already here will not be doubled.</p>` : ''}
      ${warn ? html`<p class="error-box">${warn}</p>` : ''}<button type="button" class="wide big">${button}</button></div>`);
    onTap(out.querySelector('button'), () => onConfirm(data, plan));
  });
}

export function backupView() {
  const s = store.settings();
  const st = backup.backupStatus(s, !store.isEmpty());
  const empty = store.isEmpty();
  const sharing = canShare(backup.backupFile());
  return {
    title: 'Backup',
    body: html`<h1>Backup and restore</h1>
      <p>Your log lives only on this device. If the device is lost or broken, or the app is deleted, a backup file is the only way to get it back.</p>
      <p class="${st.due ? 'error-box' : 'note'}">Last backup: <b>${st.last ? stamp(st.last) : 'never'}</b></p>
      <section class="panel"><h2>Save a backup</h2>
        <p>Keep a copy somewhere other than this device: email it to yourself, or save it to Drive or iCloud. The file is not locked, so anyone who has it can read it.</p>
        <div class="actions">${sharing ? html`<button type="button" id="share" class="big">Send or save a backup</button>` : ''}
        <button type="button" id="down" class="big${sharing ? ' secondary' : ''}">Download a backup</button></div></section>
      <section class="panel"><h2>${empty ? 'Restore from a backup' : 'Add entries from a backup'}</h2>
        <p>${empty ? 'Use this on a new device to bring back your log.' : 'Nothing on this device is erased. If an entry was changed in both places, the newest change is used and the other is kept in its history.'}</p><div id="restore"></div></section>
      <section class="panel"><h2>Spreadsheet copy</h2><p>One row per entry, for Excel or Google Sheets. This is not a backup and cannot be restored.</p><button type="button" class="secondary" id="csv">Download spreadsheet (CSV)</button></section>`,
    mount(root) {
      const saved = async (at, msg) => { await store.saveSettings({ last_backup_at: at }); again(msg); };
      onTap(root.querySelector('#down'), async () => {
        const at = new Date().toISOString();
        const f = backup.backupFile();
        download(f);
        await saved(at, `${f.name} is in your Downloads. Now copy it somewhere off this device.`);
      });
      onTap(root.querySelector('#share'), async () => {
        const at = new Date().toISOString();
        const r = await share(backup.backupFile());
        if (r === 'shared') await saved(at, 'Backup sent. Check that it arrived.');
        else if (r === 'failed') again('This device would not share the file. Use "Download a backup" instead.');
      });
      onTap(root.querySelector('#csv'), () => download(backup.csvFile()));
      wireRestore(root.querySelector('#restore'), {
        describeMerge: !empty, button: empty ? 'Restore this backup' : 'Add these entries',
        onConfirm: async (data, plan) => {
          if (empty) await backup.applyRestore(data); else await backup.applyMerge(backup.planMerge(data));
          go('/', empty ? 'Your log is restored.' : `Done. ${plan.added} added, ${plan.updated} updated.`);
        },
      });
    },
  };
}
