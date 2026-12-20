// html`...` builds markup and escapes every value put into it, so nothing typed by a person
// (or read from a backup file) can act as code. Nested html`...` and arrays are fine.
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => MAP[c]);
const show = (v) => (v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(show).join('') : v instanceof Raw ? v.s : esc(v));
export const html = (parts, ...vals) => new Raw(parts.reduce((out, p, i) => out + p + (i < vals.length ? show(vals[i]) : ''), ''));
// Only for markup made by this app, never for typed text.
export const raw = (s) => new Raw(s);
