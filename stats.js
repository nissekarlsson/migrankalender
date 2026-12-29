// Rena funktioner. Dagar räknas som heltal (dagar sedan 1970-01-01) så att sommartid aldrig påverkar.
export const FIELDS = {
  m: { name: 'Migrän', max: 10 },
  h: { name: 'Huvudvärk', max: 10 },
  t: { name: 'Trött utan migrän', long: 'Trötthet utan migrän (1–5)', max: 5 },
  i: { name: 'Ibumetin', max: 3, pill: true },
  s: { name: 'Sumatriptan', max: 3, pill: true },
};
export const NOTE_MAX = 1000;
const DAY = 864e5;
export const ymd = (y, m, d) => Math.round(Date.UTC(y, m, d) / DAY); // m är 0–11
export const utc = n => new Date(n * DAY);
export const toKey = n => utc(n).toISOString().slice(0, 10);
export const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return ymd(y, m - 1, d); };
export const validKey = k => typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k) && !isNaN(Date.parse(k)) && toKey(fromKey(k)) === k;
export const today = (now = new Date()) => ymd(now.getFullYear(), now.getMonth(), now.getDate());
export const weekday = n => (((n + 3) % 7) + 7) % 7; // 0 = måndag
export const weekNo = n => {
  const thu = n - weekday(n) + 3;
  return 1 + Math.floor((thu - ymd(utc(thu).getUTCFullYear(), 0, 1)) / 7);
};
// Fasta tvåveckorsblock med start på måndag
const ANCHOR = ymd(2026, 11, 28);
export const fortnight = n => ANCHOR + Math.floor((n - ANCHOR) / 14) * 14;
export const monthStart = (n, add = 0) => ymd(utc(n).getUTCFullYear(), utc(n).getUTCMonth() + add, 1);

const ROLL = { s7: 7, s30: 30, s365: 365 }; // senaste N dagarna till och med n
export function period(type, n) {
  if (ROLL[type]) return [n - ROLL[type] + 1, n];
  if (type === 'v') return [n - weekday(n), n - weekday(n) + 6];
  if (type === '2v') { const a = fortnight(n); return [a, a + 13]; }
  if (type === 'man') return [monthStart(n), monthStart(n, 1) - 1];
  if (type === '3m') return [monthStart(n, -2), monthStart(n, 1) - 1];
  const y = utc(n).getUTCFullYear();
  return [ymd(y, 0, 1), ymd(y, 11, 31)];
}
export function step(type, n, dir) {
  if (ROLL[type]) return n + ROLL[type] * dir;
  if (type === 'v') return n + 7 * dir;
  if (type === '2v') return n + 14 * dir;
  return monthStart(n, dir * { man: 1, '3m': 3, ar: 12 }[type]);
}
export const autoUnit = days => days <= 31 ? 'dag' : days <= 190 ? 'vecka' : 'manad';

// Dagar som räknas: från första anteckningen någonsin till och med idag
export function counted(data, from, to, now) {
  let first = Infinity;
  for (const k of data.keys()) first = Math.min(first, fromKey(k));
  const a = Math.max(from, first), b = Math.min(to, now);
  return a <= b ? [a, b] : null;
}
export function summary(data, a, b) {
  const out = { days: b - a + 1, logged: 0 };
  for (const f in FIELDS) out[f] = { sum: 0, max: 0, n: 0, avg: 0 };
  for (let n = a; n <= b; n++) {
    const r = data.get(toKey(n));
    if (!r) continue;
    out.logged++;
    for (const f in FIELDS) if (r[f]) {
      const o = out[f]; o.sum += r[f]; o.n++; o.max = Math.max(o.max, r[f]);
    }
  }
  // Snittet räknas bara på dagar med besvär (värde över 0)
  for (const f in FIELDS) out[f].avg = out[f].n ? out[f].sum / out[f].n : 0;
  return out;
}
// Ifyllda dagar helt utan migrän, huvudvärk och trötthet
export function freeDays(data, a, b) {
  let free = 0;
  for (let n = a; n <= b; n++) { const r = data.get(toKey(n)); if (r && r.m === 0 && r.h === 0 && r.t === 0) free++; }
  return free;
}
export function buckets(data, a, b, unit) {
  const out = [];
  for (let n = a; n <= b;) {
    const end = unit === 'dag' ? n : unit === 'vecka' ? n - weekday(n) + 6 : monthStart(n, 1) - 1;
    const e = Math.min(end, b);
    out.push({ a: n, b: e, ...summary(data, n, e) });
    n = e + 1;
  }
  return out;
}
export function parseBackup(text) {
  const j = JSON.parse(text);
  if (j?.app !== 'migrankalender' || !Array.isArray(j.days)) throw Error('fel fil');
  const seen = new Set();
  return j.days.map(r => {
    if (!validKey(r?.d) || seen.has(r.d)) throw Error('fel datum');
    seen.add(r.d);
    const o = { d: r.d };
    for (const f in FIELDS) if (r[f] != null) {
      if (!Number.isInteger(r[f]) || r[f] < 0 || r[f] > FIELDS[f].max) throw Error('fel värde');
      o[f] = r[f];
    }
    if (r.c != null) {
      if (typeof r.c !== 'string' || r.c.length > NOTE_MAX) throw Error('fel kommentar');
      if (r.c.trim()) o.c = r.c.trim();
    }
    return o;
  });
}
