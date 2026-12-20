// About & Help.
import { html } from '../utils/html.js';
import * as store from '../data/store.js';
import { NOTICE } from '../text/notice.js';
import { BUILD_DATE, SOURCE_URL, VERSION } from '../version.js';
import { longDate } from '../utils/dates.js';
import { askToKeep, again, isInstalled, onTap, storageStatus } from '../ui.js';
import { crisisLine, scaleHelp } from './fields.js';
import { installGuides } from './welcome.js';

const STORAGE = {
  protected: 'Protected. This device has agreed not to clear your log to free up space.',
  standard: 'Not protected yet. If this device runs very low on space, it could clear your log. Installing the app and using it often helps. Keep backups.',
  unknown: 'This browser does not say. Keep backups.',
};

export function help({ part } = {}) {
  const ready = store.settings().setup_done;
  return {
    title: 'About and help', bare: !ready,
    body: html`${ready ? '' : html`<p><a class="btn secondary" href="#/">&#8249; Back</a></p>`}<h1>About and help</h1>
      <p class="note">Version <b>${VERSION}</b>, built ${longDate(BUILD_DATE)}</p>
      <section id="how"><h2>Day to day</h2>
        <p><b>Something hurts:</b> tap how bad it got for each condition, tap how long, then Save. Where, what, and what it stopped you doing are optional, but they help at an exam.</p>
        <p><b>Nothing hurts:</b> tap "No symptoms today". Good days make the log believable.</p>
        <p><b>It is not over yet:</b> pick "Still going". It stays at the top until you tap "Ended now", and the length fills in by itself.</p>
        <p><b>You missed a day:</b> use the arrows or the date box to go back. Entries made well after the fact print with an "L" and the date you entered them.</p>
        <p><b>You made a mistake:</b> tap the entry to change it. It prints with an "E", and the earlier version is kept.</p>
        <p><b>Before an exam:</b> open Report, pick the conditions and dates, then print. Sign the last page and initial each page.</p></section>
      ${scaleHelp()}
      <section id="install"><h2>Install it</h2>${isInstalled() ? html`<p>It is installed on this device.</p>` : ''}${installGuides()}</section>
      <section><h2>Where your entries are kept</h2>
        <p>Only on this device. Nothing is sent anywhere, and there is no account. That also means no one can recover your log for you. <b>Deleting the app, or clearing your browser's data, deletes your log.</b></p>
        <p>Storage on this device: <span id="storage">checking...</span></p><p><button type="button" class="secondary" id="keep" hidden>Ask this device to protect it</button></p></section>
      <section><h2>Back up and restore</h2>
        <p><b>Back up:</b> Settings, then "Backup and restore". Save the file somewhere off this device, such as your email.</p>
        <p><b>New phone:</b> install the app there, then choose "I already have a backup file to restore" during setup.</p>
        <p><b>Two devices:</b> pick one as home base. They do not update each other. You can move entries over with a backup file.</p></section>
      <section><h2>Locked out?</h2><p>If you set up a trusted agent, they can enter their PIN and set a new one for you. If not, tap "I forgot my PIN" to start fresh from your last backup.</p></section>
      ${crisisLine()}
      <section><h2>About</h2><p class="notice">${NOTICE}</p>
        ${SOURCE_URL ? html`<p><a href="${SOURCE_URL}" target="_blank" rel="noopener">Source code</a> (opens a website)</p>` : ''}
        <details id="license"><summary>License (MIT)</summary><pre></pre></details></section>`,
    async mount(root) {
      if (part) { const t = root.querySelector(`#${CSS.escape(part)}`); if (t) t.scrollIntoView(); }
      const keep = root.querySelector('#keep');
      onTap(keep, async () => { await askToKeep(); again((await storageStatus()) === 'protected' ? 'Your log is now protected on this device.' : 'This device said no for now. It usually agrees once the app is installed and used regularly.'); });
      root.querySelector('#license').addEventListener('toggle', async (ev) => {
        const pre = ev.target.querySelector('pre');
        if (!pre.textContent) pre.textContent = await (await fetch('./LICENSE')).text();
      });
      const s = await storageStatus();
      root.querySelector('#storage').textContent = STORAGE[s];
      keep.hidden = s !== 'standard';
    },
  };
}
