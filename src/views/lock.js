// The PIN screen. onOpen(role) is called with 'veteran' or 'helper'.
import { html } from '../utils/html.js';
import * as pins from '../data/pins.js';
import { applyRestore } from '../data/backup.js';
import * as store from '../data/store.js';
import { onSubmit, showError } from '../ui.js';
import { pinInputs, savePin, wireRestore } from './settings.js';

let timer = null;

export function showLock(el, onOpen, msg = '') {
  clearInterval(timer);
  el.innerHTML = String(html`<main class="container lockbox"><h1 tabindex="-1">Veterans Pain Log</h1>
    ${msg ? html`<p class="flash" role="status">${msg}</p>` : ''}
    <form novalidate><div data-error></div><label>Enter your PIN<input type="password" name="pin" inputmode="numeric" autocomplete="off" maxlength="8"></label>
      <button class="wide big">Open</button></form>
    <p class="center"><button type="button" class="link" id="lost">I forgot my PIN</button></p></main>`);
  const form = el.querySelector('form');
  const input = form.elements.pin;
  input.focus();
  const waiting = () => {
    const left = pins.secondsLeft();
    if (left) showError(form, `Too many wrong tries. Wait ${left > 90 ? `${Math.ceil(left / 60)} minutes` : `${left} seconds`}, then try again.`);
    return left;
  };
  if (waiting()) timer = setInterval(() => { if (!waiting()) { clearInterval(timer); showError(form, null); } }, 1000);
  onSubmit(form, async (fd) => {
    if (waiting()) return;
    const role = await pins.tryPin(fd.get('pin') || '');
    if (role === 'agent') { agentReset(el, onOpen); return; }
    if (role) { clearInterval(timer); el.innerHTML = ''; onOpen(role); return; }
    if (pins.secondsLeft()) { showLock(el, onOpen); return; }
    input.value = '';
    showError(form, 'That PIN is not right. Try again.');
    input.focus();
  });
  el.querySelector('#lost').addEventListener('click', () => lostPin(el, onOpen));
}

// The trusted agent can set a new PIN for the veteran, and nothing else.
function agentReset(el, onOpen) {
  clearInterval(timer);
  const who = store.settings().report_name || 'the veteran';
  el.innerHTML = String(html`<main class="container lockbox"><h1 tabindex="-1">Set a new PIN for ${who}</h1>
    <p>This does not open the log. Tell ${who} the new PIN when you are done.</p>
    <form novalidate><div data-error></div>${pinInputs()}<button class="wide big">Save new PIN</button></form>
    <p class="center"><button type="button" class="link" id="back">Cancel</button></p></main>`);
  el.querySelector('h1').focus();
  const form = el.querySelector('form');
  onSubmit(form, async (fd) => {
    const err = await savePin('veteran', fd);
    if (err) showError(form, err); else showLock(el, onOpen, 'New PIN saved.');
  });
  el.querySelector('#back').addEventListener('click', () => showLock(el, onOpen));
}

function lostPin(el, onOpen) {
  clearInterval(timer);
  el.innerHTML = String(html`<main class="container lockbox"><h1 tabindex="-1">Forgot your PIN?</h1>
    ${pins.isSet('agent') ? html`<p class="note">You set up a trusted agent. Ask them to enter their PIN on the first screen. They can set a new PIN for you, and nothing is lost.</p>` : html`<p>No one can look up your PIN, not even the people who made this app.</p>`}
    <h2>Start fresh and restore from a backup</h2>
    <p>This erases the log on this device and puts back what is in your backup file. <b>Anything you logged after that backup is gone for good.</b> PINs are turned off.</p>
    <div id="restore"></div>
    <details><summary>I do not have a backup</summary><p>You can erase everything and begin with an empty log. This cannot be undone.</p>
      <button type="button" class="danger" id="erase">Erase everything and start over</button></details>
    <p class="center"><button type="button" class="link" id="back">Go back</button></p></main>`);
  el.querySelector('h1').focus();
  wireRestore(el.querySelector('#restore'), {
    button: 'Erase this device\'s log and restore', warn: 'Anything logged on this device after this backup was made will be lost for good.',
    onConfirm: async (data) => {
      if (!confirm('Erase the log on this device and replace it with this backup?')) return;
      await applyRestore(data, { wipe: true });
      location.hash = '/';
      location.reload();
    },
  });
  el.querySelector('#erase').addEventListener('click', async () => {
    if (!confirm('Erase every entry on this device? There is no way to get them back.')) return;
    if (!confirm('Last check: erase everything and start with an empty log?')) return;
    await store.commit([], { wipe: true });
    location.hash = '/';
    location.reload();
  });
  el.querySelector('#back').addEventListener('click', () => showLock(el, onOpen));
}
