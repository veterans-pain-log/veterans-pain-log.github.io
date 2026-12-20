// Things every screen shares: moving between screens, messages, saving files, device checks.
import { html } from './utils/html.js';

export const app = {
  role: null,        // 'veteran' | 'helper' | null (locked)
  dirty: false,      // a half-filled form is on screen
  flash: null,       // message shown once at the top of the next screen
  render: () => {},  // set by app.js: draw the current screen again
  lock: () => {},    // set by app.js
  installPrompt: null,
};

export function go(path, flash = null) {
  app.flash = flash;
  app.dirty = false;
  if (location.hash === `#${path}`) app.render(); else location.hash = path;
}
export const again = (flash = null) => { app.flash = flash; app.dirty = false; app.render(); };

export const errorBox = (msg) => (msg ? html`<p class="error-box" role="alert">${msg}</p>` : '');

// Put an error into a screen's [data-error] spot without losing what was typed.
export function showError(root, msg) {
  const el = root.querySelector('[data-error]');
  if (!el) return;
  el.innerHTML = String(errorBox(msg));
  if (msg) el.scrollIntoView({ block: 'center' });
}

// Run a save once, however many times the button is tapped.
export function onSubmit(form, fn) {
  let busy = false;
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (busy) return;
    busy = true;
    const btns = [...form.querySelectorAll('button:not([type=button])')];
    btns.forEach((b) => { b.disabled = true; });
    try { await fn(new FormData(form), ev.submitter); } catch (e) { alertSave(e); } finally {
      busy = false;
      btns.forEach((b) => { b.disabled = false; });
    }
  });
}
// The same for a plain button.
export function onTap(el, fn) {
  if (!el) return;
  el.addEventListener('click', async () => {
    if (el.disabled) return;
    el.disabled = true;
    try { await fn(el); } catch (e) { alertSave(e); } finally { el.disabled = false; }
  });
}
function alertSave(e) {
  console.error(e);
  alert(`That did not work, and nothing was changed. ${e && e.name === 'QuotaExceededError' ? 'This device is out of storage space.' : 'Please try again.'}`);
}

// ---- files ----
export function download(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const canShare = (file) => { try { return !!navigator.canShare && navigator.canShare({ files: [file] }); } catch (e) { return false; } };
// 'shared', 'cancelled' or 'failed'
export async function share(file) {
  try { await navigator.share({ files: [file], title: file.name }); return 'shared'; } catch (e) { return e.name === 'AbortError' ? 'cancelled' : 'failed'; }
}

// ---- device ----
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export function device() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(ua) ? 'android' : 'computer';
}
export async function storageStatus() {
  if (!navigator.storage || !navigator.storage.persisted) return 'unknown';
  return (await navigator.storage.persisted()) ? 'protected' : 'standard';
}
export async function askToKeep() {
  try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) { /* the browser decides */ }
}
