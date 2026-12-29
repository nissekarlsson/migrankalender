import assert from 'node:assert/strict';
import * as S from './stats.js';
const D = S.fromKey, M = o => new Map(Object.entries(o).map(([d, r]) => [d, { d, ...r }]));
const data = M({ '2027-01-04': { m: 8, i: 2 }, '2027-01-06': { m: 4, t: 5 } });
// snittet bara på dagar med besvär
let s = S.summary(data, D('2027-01-04'), D('2027-01-07'));
assert.equal(s.m.avg, 6); assert.equal(s.t.avg, 5); assert.equal(s.h.avg, 0); assert.equal(s.m.n, 2); assert.equal(s.m.max, 8); assert.equal(s.logged, 2); assert.equal(s.i.sum, 2);
// före första anteckningen och framtiden räknas inte
assert.deepEqual(S.counted(data, D('2027-01-01'), D('2027-01-31'), D('2027-01-10')), [D('2027-01-04'), D('2027-01-10')]);
assert.equal(S.counted(data, D('2028-01-01'), D('2028-01-31'), D('2027-01-10')), null);
assert.equal(S.counted(new Map(), 0, 1e5, 1e5), null);
// skottdag
assert.equal(S.toKey(D('2028-02-28') + 1), '2028-02-29');
assert.deepEqual(S.period('man', D('2028-02-10')).map(S.toKey), ['2028-02-01', '2028-02-29']);
assert(!S.validKey('2027-02-29')); assert(S.validKey('2028-02-29'));
// årsskifte, veckor
assert.equal(S.weekNo(D('2027-01-01')), 53); assert.equal(S.weekNo(D('2027-01-04')), 1); assert.equal(S.weekNo(D('2028-12-31')), 52);
assert.equal(S.weekday(D('2027-01-04')), 0); assert.equal(S.weekday(D('2027-01-03')), 6);
assert.equal(S.toKey(S.step('ar', D('2027-05-05'), 1)), '2028-05-01');
assert.deepEqual(S.period('3m', D('2027-01-15')).map(S.toKey), ['2026-11-01', '2027-01-31']);
// tvåveckorsblock täcker flera år utan glapp
for (let n = D('2026-01-01'); n < D('2032-01-01'); n++) { const f = S.fortnight(n); assert(f <= n && n < f + 14 && S.weekday(f) === 0); }
// sommartid (mars 2027), lokal tid nära midnatt
assert.equal(S.toKey(S.today(new Date(2027, 2, 28, 23, 59))), '2027-03-28');
assert.equal(S.toKey(S.today(new Date(2027, 2, 29, 0, 1))), '2027-03-29');
// grupper
const b = S.buckets(data, D('2027-01-04'), D('2027-02-02'), 'manad');
assert.deepEqual(b.map(x => x.days), [28, 2]);
assert.equal(S.buckets(data, D('2027-01-06'), D('2027-01-12'), 'vecka').length, 2);
// säkerhetskopia
const days = [...data.values()];
assert.deepEqual(S.parseBackup(JSON.stringify({ app: 'migrankalender', days })), days);
for (const bad of [{ d: '2027-02-30' }, { d: '2027-01-01', m: 11 }, { d: '2027-01-01', t: 6 }, { d: '2027-01-01', i: 4 }, { d: '2027-01-01', m: '<b>' }])
  assert.throws(() => S.parseBackup(JSON.stringify({ app: 'migrankalender', days: [bad] })));
const wn = [{ d: '2027-01-01', c: 'sov dåligt' }];
assert.deepEqual(S.parseBackup(JSON.stringify({ app: 'migrankalender', days: wn })), wn);
assert.throws(() => S.parseBackup(JSON.stringify({ app: 'migrankalender', days: [{ d: '2027-01-01', c: 5 }] })));
const zero = [{ d: '2027-01-01', m: 0 }];
assert.deepEqual(S.parseBackup(JSON.stringify({ app: 'migrankalender', days: zero })), zero);
s = S.summary(M({ '2027-01-01': { m: 0 } }), D('2027-01-01'), D('2027-01-01')); assert.equal(s.logged, 1); assert.equal(s.m.n, 0);
const z = { m: 0, h: 0, t: 0 };
const cd = M({ '2027-01-01': z, '2027-01-02': { m: 0, h: 3 }, '2027-01-04': z, '2027-01-05': { m: 2 } });
assert.equal(S.freeDays(cd, D('2027-01-01'), D('2027-01-05')), 2);
assert.deepEqual(S.period('v', D('2028-01-01')).map(S.toKey), ['2027-12-27', '2028-01-02']);
assert.deepEqual(S.period('s30', D('2028-03-01')).map(S.toKey), ['2028-02-01', '2028-03-01']);
assert.equal(S.period('s7', S.step('s7', D('2027-01-10'), -1))[1], S.period('s7', D('2027-01-10'))[0] - 1);
// pdf: alla objekt ligger där xref säger, å ä ö och specialtecken klaras
const { Pdf, wrap, width } = await import('./pdf.js');
const p = new Pdf().add(); p.text(10, 10, 'Åäö – (test) \\ 😀'); p.add(); p.text(10, 10, 'x');
const raw = Buffer.from(p.bytes('Migrän')).toString('latin1');
const xref = +raw.match(/startxref\n(\d+)/)[1]; assert(raw.startsWith('xref', xref));
[...raw.slice(xref).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => assert(raw.startsWith(`${i + 1} 0 obj`, +m[1])));
assert(raw.includes('(Åäö \x96 \\(test\\) \\\\ ?)'));
assert(wrap('ord '.repeat(80) + 'x'.repeat(300), 9, 200).every(l => width(l, 9) <= 200));
console.log('Alla tester OK');
