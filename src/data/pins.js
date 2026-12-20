// PINs are a privacy curtain on a shared device, not strong security: the log itself is not
// encrypted. Only salted hashes are stored, and they are never put in a backup.
import * as store from './store.js';

const ITERATIONS = 210000;
const ROLES = ['veteran', 'agent', 'helper'];
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function hashPin(pin, salt = crypto.getRandomValues(new Uint8Array(16)), iterations = ITERATIONS) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return { salt: b64(salt), iterations, hash: b64(bits) };
}
const matches = async (pin, rec) => (await hashPin(pin, unb64(rec.salt), rec.iterations)).hash === rec.hash;

export const isSet = (role) => !!store.security().pins[role];
export const validPin = (p) => /^\d{4,8}$/.test(p);

async function whose(pin) {
  const { pins } = store.security();
  for (const role of ROLES) if (pins[role] && await matches(pin, pins[role])) return role;
  return null;
}
// Returns an error message, or null when saved.
export async function setPin(role, pin) {
  if (!validPin(pin)) return 'Use 4 to 8 numbers.';
  const owner = await whose(pin);
  if (owner && owner !== role) return 'Pick a different PIN. That one is already in use on this device.';
  const rec = await hashPin(pin);
  await store.saveSecurity({ pins: { ...store.security().pins, [role]: rec }, fails: 0, until: 0 });
  return null;
}
// The other PINs mean nothing without the veteran's, so they go with it.
export function clearPin(role) {
  const pins = { ...store.security().pins };
  delete pins[role];
  return store.saveSecurity({ pins: role === 'veteran' ? {} : pins });
}

// 5 wrong tries: wait 30 seconds, doubling with each wrong try after that, up to an hour.
const MAX_WAIT = 3600;
export const waitFor = (fails) => (fails < 5 ? 0 : Math.min(MAX_WAIT, 30 * 2 ** (fails - 5)));
export function secondsLeft(now = Date.now()) {
  const left = Math.ceil((store.security().until - now) / 1000);
  return left > 0 && left <= MAX_WAIT ? left : 0;
}
// Returns the role the PIN opens, or null.
export async function tryPin(pin) {
  if (secondsLeft()) return null;
  const role = await whose(pin);
  if (role) {
    if (store.security().fails) await store.saveSecurity({ fails: 0, until: 0 });
    return role;
  }
  const fails = store.security().fails + 1;
  await store.saveSecurity({ fails, until: Date.now() + waitFor(fails) * 1000 });
  return null;
}
