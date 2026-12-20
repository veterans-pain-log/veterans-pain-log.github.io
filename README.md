# Veterans Pain Log

A free pain and symptom log for veterans to keep their own day-to-day record for VA disability claims and exams. It installs from a link onto a phone or computer, works without internet, and keeps every entry on that device. No account, no server, no tracking.

Veterans Pain Log is a free, open-source personal record-keeping tool made by a veteran for veterans. It is not affiliated with or endorsed by the Department of Veterans Affairs. It does not give medical or legal advice and does not file anything with VA. Your entries stay only on this device: you are responsible for keeping backups. Provided as-is, with no warranty. Talk to your VSO or accredited representative about your claim.

## What it does

- **Check-in:** tap how bad it got, tap how long it lasted. Everything else is optional.
- **Flares still going** stay at the top until you end them, and the length fills in.
- **Printed report** for an exam: a summary, a section per condition, and a signature page.
- **Honest marks on paper:** L (entered later), E (edited, earlier version kept), H (entered by a helper, confirmed by the veteran).
- **Backup file** you save yourself, plus a spreadsheet copy.
- **Optional PINs** for a shared device, including one for a spouse or caregiver who logs entries for the veteran to confirm. PINs are a privacy curtain. The log is not encrypted.

## For people who want to change it

Plain HTML, CSS and JavaScript. There is no build step and nothing to install except [Node.js](https://nodejs.org), which is only needed for testing.

- Try it: `node tools/serve.mjs`, then open http://localhost:8440/
- Test it: `npm test`

| Where | What |
|---|---|
| `src/text/` | The notice and the certification wording |
| `src/data/seeds.js` | Starter conditions |
| `src/data/` | Storage, backup, PINs |
| `src/logic/` | Entry rules, statistics, chart |
| `src/views/` | The screens and the report |
| `sw.js` | Offline copy and updates |

Rules that keep people's logs safe:

1. Nothing may be sent off the device or loaded from another website.
2. Never rename or remove a key in `src/utils/vocab.js` or `src/data/seeds.js`. Labels may change.
3. Storage changes are new numbered steps in `src/data/db.js`. Never edit an old step.
4. Never add a required field. Never hard-delete an entry.
5. On every release, bump the version in `src/version.js` and `sw.js`. A new file must be added to the list in `sw.js`. The tests check both.

## License

MIT. See [LICENSE](LICENSE).
