// Starts the app: opens the log, checks for a PIN, draws the right screen, handles updates.
import { html } from './utils/html.js';
import * as store from './data/store.js';
import * as pins from './data/pins.js';
import { app, askToKeep, go } from './ui.js';
import { checkin, helperHome } from './views/checkin.js';
import { entry, log, review, sortOther } from './views/entry.js';
import { reportForm, reportPrint } from './views/report.js';
import { backupView, condition, settings } from './views/settings.js';
import { help } from './views/help.js';
import { setup, welcome } from './views/welcome.js';
import { showLock } from './views/lock.js';

const main = document.getElementById('app');
const lockEl = document.getElementById('lock');
const nav = document.getElementById('nav');
const sheets = { app: document.getElementById('css-app'), report: document.getElementById('css-report') };

// [pattern, screen, menu item]
const ROUTES = [
  [/^\/$/, checkin, 'checkin'], [/^\/day\/(?<date>[\d-]+)$/, checkin, 'checkin'],
  [/^\/entry\/(?<id>[^/]+)$/, entry, 'log'], [/^\/review$/, review, 'checkin'],
  [/^\/log$/, log, 'log'], [/^\/sort-other$/, sortOther, 'settings'],
  [/^\/report$/, reportForm, 'report'], [/^\/report\/print$/, reportPrint, 'report'],
  [/^\/settings$/, settings, 'settings'], [/^\/condition\/(?<key>[^/]+)$/, condition, 'settings'], [/^\/backup$/, backupView, 'settings'],
  [/^\/help(\/(?<part>\w+))?$/, help, 'help'],
];
const FIRST_RUN = [[/^\/setup$/, setup], [/^\/help(\/(?<part>\w+))?$/, help], [/./, welcome]];
const HELPER = [[/^\/helper\/day\/(?<date>[\d-]+)$/, helperHome], [/./, helperHome]]; // a helper can reach nothing else

const showSheet = (which) => { sheets.app.disabled = which !== 'app'; sheets.report.disabled = which !== 'report'; };
let sheet = 'app';
let shown = null;

function render() {
  const ready = store.settings().setup_done;
  if (ready && !app.role) return;
  const [path, search = ''] = (location.hash.slice(1) || '/').split('?');
  if (ready && app.role === 'helper' && !path.startsWith('/helper')) { location.replace('#/helper'); return; }
  const table = !ready ? FIRST_RUN : app.role === 'helper' ? HELPER : ROUTES;
  const hit = table.find(([re]) => re.test(path)) || ROUTES[0];
  const params = Object.fromEntries(Object.entries((path.match(hit[0]) || {}).groups || {}).map(([k, v]) => [k, v && decodeURIComponent(v)]));
  const view = hit[1](params, new URLSearchParams(search));
  const moved = shown !== location.hash;
  const flash = app.flash;
  app.flash = null;
  app.dirty = false;
  sheet = view.sheet || 'app';
  if (lockEl.hidden) showSheet(sheet);
  document.title = `${view.title} - Veterans Pain Log`;
  nav.hidden = sheet !== 'app' || view.bare || app.role !== 'veteran';
  document.getElementById('helper-bar').hidden = app.role !== 'helper';
  nav.querySelectorAll('a').forEach((a) => { if (a.dataset.nav === hit[2]) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  main.className = sheet === 'app' ? 'container' : '';
  main.innerHTML = String(html`${flash ? html`<p class="flash" role="status">${flash}</p>` : ''}${view.body}`);
  if (moved || flash) {
    window.scrollTo(0, 0);
    const h = main.querySelector('h1');
    if (h && shown !== null) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  shown = location.hash;
  if (view.mount) view.mount(main);
}

// ---- locking ----
function lock() {
  if (!pins.isSet('veteran')) return;
  const was = app.role;
  app.role = null;
  main.hidden = true; nav.hidden = true;
  document.getElementById('helper-bar').hidden = true;
  document.title = 'Veterans Pain Log';
  lockEl.hidden = false;
  showSheet('app');
  showLock(lockEl, (role) => {
    lockEl.hidden = true;
    main.hidden = false;
    app.role = role;
    // Same person back: a half-filled check-in is still there. Otherwise draw that person's own screen.
    if (role === was && role === 'veteran' && main.childElementCount) { showSheet(sheet); nav.hidden = sheet !== 'app'; return; }
    main.innerHTML = '';
    if (role === 'helper') go('/helper'); else if (location.hash.startsWith('#/helper')) go('/'); else render();
  });
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (app.role && Date.now() - hiddenAt > 5 * 60000) lock();
});

// ---- updates: the new version waits until the veteran taps, and never touches the log ----
function offerUpdate(worker) {
  const bar = document.getElementById('update');
  bar.hidden = false;
  bar.querySelector('button').onclick = () => {
    if (app.dirty && !confirm('You have something on screen that is not saved. Update anyway?')) return;
    app.dirty = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    worker.postMessage('update');
  };
}
async function startWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w); });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  } catch (e) { console.warn('Offline use is not available', e); }
}

window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); app.installPrompt = ev; });
window.addEventListener('beforeunload', (ev) => { if (app.dirty) ev.preventDefault(); });
let backing = false;
window.addEventListener('hashchange', () => {
  if (backing) { backing = false; return; }
  if (app.dirty && app.role && !confirm('You have something on screen that is not saved. Leave without saving it?')) { backing = true; location.hash = shown || '/'; return; }
  render();
});

Object.assign(app, { render, lock });
try {
  await store.init({
    onOutdated: () => { alert('A new version of this app is open in another window. This window will reload.'); location.reload(); },
    onChange: () => {
      if (app.role === 'veteran' && !pins.isSet('veteran') && !store.settings().setup_done) { location.reload(); return; }
      if (!app.dirty && app.role) render();
    },
  });
  if (!store.settings().setup_done) render();
  else if (pins.isSet('veteran')) lock();
  else { app.role = 'veteran'; render(); }
  if (store.settings().setup_done) askToKeep();
} catch (e) {
  console.error(e);
  main.innerHTML = String(html`<h1>The log could not be opened</h1><p>This browser is not letting the app use storage on this device. Private or incognito windows often do this. Open it in a normal window, or install the app.</p><p class="muted">${e && e.message}</p>`);
}
startWorker();
