// First screen (also the public landing page), setup, and the install guides.
import { html, raw } from '../utils/html.js';
import { SEEDS } from '../data/seeds.js';
import * as store from '../data/store.js';
import { applyRestore } from '../data/backup.js';
import { NOTICE } from '../text/notice.js';
import { app, askToKeep, device, go, isInstalled, onSubmit, showError } from '../ui.js';
import { backupSelect, pinInputs, savePin, wireRestore } from './settings.js';

const pic = (inner) => raw(`<svg class="pic" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`);
const PICS = {
  dots: pic('<g fill="currentColor"><circle cx="32" cy="14" r="4"/><circle cx="32" cy="32" r="4"/><circle cx="32" cy="50" r="4"/></g>'),
  install: pic('<rect x="16" y="6" width="32" height="52" rx="5"/><path d="M32 18v20M24 31l8 8 8-8"/>'),
  share: pic('<path d="M22 26h-8v30h36V26h-8M32 40V8M22 17L32 7l10 10"/>'),
  plus: pic('<rect x="10" y="10" width="44" height="44" rx="9"/><path d="M32 22v20M22 32h20"/>'),
  home: pic('<rect x="14" y="14" width="36" height="36" rx="9" fill="#1f3a5f"/><g stroke="#fff"><path d="M24 40v-6M32 40V30M40 40V24"/></g>'),
  screen: pic('<rect x="6" y="10" width="52" height="34" rx="4"/><path d="M22 56h20M32 18v14M25 26l7 7 7-7"/>'),
};
const GUIDES = {
  android: { name: 'Android phone or tablet', steps: [['dots', 'In Chrome, tap the three dots at the top right.'], ['install', 'Tap "Install app" or "Add to Home screen", then "Install".'], ['home', 'Open Veterans Pain Log from your home screen.']] },
  ios: { name: 'iPhone or iPad', steps: [['share', 'In Safari, tap the Share button (a square with an arrow pointing up). If you do not see it, tap the three dots first.'], ['plus', 'Scroll down and tap "Add to Home Screen", then "Add".'], ['home', 'Open Veterans Pain Log from your Home Screen. Always use it from there, not from Safari.']] },
  computer: { name: 'Windows or Mac computer', steps: [['screen', 'In Chrome or Edge, click the install icon at the right end of the address bar.'], ['install', 'Click "Install".'], ['home', 'Open Veterans Pain Log from your desktop, Start menu or Dock.']] },
};
export function installGuides() {
  const mine = device();
  return html`${[mine, ...Object.keys(GUIDES).filter((k) => k !== mine)].map((k) => html`<details class="guide"${k === mine ? html` open` : ''}><summary><b>${GUIDES[k].name}</b></summary>
    <ol>${GUIDES[k].steps.map(([p, t]) => html`<li>${PICS[p]}<span>${t}</span></li>`)}</ol></details>`)}`;
}

export function welcome() {
  const ios = device() === 'ios';
  const installed = isInstalled();
  const start = html`<a class="btn wide big" href="#/setup">Get started</a>`;
  return {
    title: 'Welcome', bare: true,
    body: html`<h1>Veterans Pain Log</h1>
      <p class="lead">A free log of your pain and symptoms, for your own records and for VA exams. It works without internet. What you enter stays on this device unless you send it to someone yourself.</p>
      ${installed ? start : html`<button type="button" class="wide big" id="install">Install on this device</button>
        <div id="guides" hidden><h2>How to install</h2>${installGuides()}</div>
        ${ios ? html`<p class="note"><b>On an iPhone or iPad, install first.</b> Safari can erase entries made in a web page, and they may not carry over to the installed app.</p><p class="center"><a href="#/setup">Use it in Safari anyway</a></p>`
      : html`<p class="center">or</p><a class="btn wide big secondary" href="#/setup">Get started without installing</a>`}`}
      <p class="notice">${NOTICE}</p>
      <p class="center"><a href="#/help">About and help</a></p>`,
    mount(root) {
      const b = root.querySelector('#install');
      if (!b) return;
      b.addEventListener('click', async () => {
        if (app.installPrompt) {
          const p = app.installPrompt;
          app.installPrompt = null;
          try { await p.prompt(); if ((await p.userChoice).outcome === 'accepted') return; } catch (e) { /* show the guide instead */ }
        }
        const g = root.querySelector('#guides');
        g.hidden = false;
        g.scrollIntoView({ block: 'start' });
      });
    },
  };
}

export function setup() {
  return {
    title: 'Set up', bare: true,
    body: html`<h1>Set up your log</h1>
      <details><summary>I already have a backup file to restore</summary><div id="restore"></div></details>
      <form id="setup" novalidate>
        <section class="panel"><h2>Your name</h2><label>As it should print on reports <span class="hint">optional, you can add it later</span><input type="text" name="name" maxlength="120" autocomplete="name"></label></section>
        <section class="panel"><h2>What do you want to track?</h2><p class="muted">Tap all that fit. You can change this any time. "Other" is always there too.</p>
          <div class="chips">${SEEDS.filter((s) => s.key !== 'other').map((s) => html`<label class="chip"><input type="checkbox" name="keys" value="${s.key}"><span>${s.name}</span></label>`)}</div>
          <label class="mt">Anything else? <span class="hint">one per line</span><textarea name="own" rows="2" maxlength="500"></textarea></label></section>
        <section class="panel"><h2>Backup reminder</h2><label>How often should we remind you to save a backup?${backupSelect(7)}</label></section>
        <details><summary>Add a PIN (optional)</summary><p>A PIN keeps family members who share this device from opening your log. It does not protect against someone skilled with computers.</p>${pinInputs()}</details>
        <div data-error></div>
        <button class="wide big">Start my log</button></form>`,
    mount(root) {
      const form = root.querySelector('#setup');
      form.addEventListener('change', () => { app.dirty = true; });
      onSubmit(form, async (fd) => {
        if (fd.get('pin') || fd.get('pin2')) {
          const err = await savePin('veteran', fd);
          if (err) { showError(form, err); return; }
        }
        const own = [...new Set(fd.get('own').split('\n').map((x) => x.trim().slice(0, 80)).filter(Boolean))];
        await store.finishSetup({ name: fd.get('name').trim(), keys: fd.getAll('keys'), own, backupDays: Number(fd.get('backup_days')) });
        await askToKeep();
        app.role = 'veteran';
        go('/', 'You are set. Tap a number for anything bothering you today.');
      });
      wireRestore(root.querySelector('#restore'), { button: 'Restore this backup', onConfirm: async (data) => {
        await applyRestore(data);
        await askToKeep();
        app.role = 'veteran';
        go('/', 'Your log is restored.');
      } });
    },
  };
}
