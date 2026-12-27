import * as S from './stats.js';
const { FIELDS, toKey, fromKey, utc } = S;
const $ = id => document.getElementById(id);
const DAYS = ['mån', 'tis', 'ons', 'tor', 'fre', 'lör', 'sön'];
const MON = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const LINES = ['m', 'h', 't'], PILLS = ['i', 's'], ALL = [...LINES, ...PILLS];
const esc = t => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const dec = x => x.toFixed(1).replace('.', ',');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const day = n => utc(n).getUTCDate(), mon = n => utc(n).getUTCMonth(), year = n => utc(n).getUTCFullYear();
const label = (n, y = true) => `${day(n)} ${MON[mon(n)].slice(0, 3)}${y ? ' ' + year(n) : ''}`;
const span = (a, b) => a === b ? label(a) : `${label(a, year(a) !== year(b))} – ${label(b)}`;
const longName = f => FIELDS[f].long || FIELDS[f].name;
const pref = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('mk-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mk-' + k, JSON.stringify(v)); } catch {} },
};

// ---------- lagring ----------
let dbp;
const db = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('migrankalender', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('days', { keyPath: 'd' });
  r.onsuccess = () => { r.result.onclose = () => { dbp = null; }; ok(r.result); };
  r.onerror = () => { dbp = null; no(r.error); };
});
async function tx(mode, fn) {
  const t = (await db()).transaction('days', mode);
  return new Promise((ok, no) => {
    let req;
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error);
    req = fn(t.objectStore('days'));
  });
}
let data = new Map();
const load = async () => { data = new Map((await tx('readonly', s => s.getAll())).map(r => [r.d, r])); };
async function setValue(n, f, v) {
  const d = toKey(n), r = { d, ...data.get(d) };
  if (v) r[f] = v; else delete r[f];
  const empty = !ALL.some(x => r[x]) && !r.c;
  await tx('readwrite', s => empty ? s.delete(d) : s.put(r));
  if (empty) data.delete(d); else data.set(d, r);
}

let toastT;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, 4000); }

// ---------- kalender ----------
let now = S.today(), at = S.fortnight(now);
const pct = (f, v) => Math.round(12 + 43 * v / (FIELDS[f].pill ? 6 : FIELDS[f].max)) + '%';
$('kal-month').innerHTML = MON.map((m, i) => `<option value="${i}">${m[0].toUpperCase() + m.slice(1)}</option>`).join('');

function drawCal() {
  $('kal-title').textContent = span(at, at + 13);
  // Månaden som de flesta av dagarna hör till, eller den man valt
  const ref = picked ?? at + 6;
  $('kal-month').value = mon(ref); $('kal-year').value = year(ref);
  let h = `<div class="g gh"><span>Dag</span>${ALL.map(f => `<span>${FIELDS[f].name}</span>`).join('')}</div>`;
  for (let n = at; n < at + 14; n++) {
    if (!S.weekday(n)) h += `<div class="wk">Vecka ${S.weekNo(n)}</div>`;
    const r = data.get(toKey(n)) || {};
    h += `<div class="g d${n === now ? ' now' : ''}"><span>${day(n)}<small>${DAYS[S.weekday(n)]}</small></span>` + ALL.map(f =>
      `<button data-n="${n}" data-f="${f}" ${n > now ? 'disabled' : ''} class="${r[f] ? 'on' : ''}" style="--c:var(--${f});--p:${r[f] ? pct(f, r[f]) : 0}" aria-label="${FIELDS[f].name} ${label(n)}: ${r[f] || 'tomt'}">${r[f] || ''}</button>`).join('') + '</div>';
    if (n <= now) h += `<button class="n${r.c ? ' on' : ''}" data-note="${n}" aria-label="Kommentar ${label(n)}${r.c ? ': ' + esc(r.c) : ''}">${r.c ? esc(r.c) : 'Skriv kommentar'}</button>`;
  }
  $('grid').innerHTML = h;
  const last = pref.get('backup', 0) || pref.get('start', Date.now());
  $('remind').hidden = !(data.size && Date.now() - last > 30 * 864e5);
}
let picked = null;
const go = n => { picked = null; at = S.fortnight(n); drawCal(); };
$('kal-prev').onclick = () => go(at - 14);
$('kal-next').onclick = () => go(at + 14);
$('kal-today').onclick = () => go(now);
$('kal-month').onchange = $('kal-year').onchange = () => {
  const y = +$('kal-year').value;
  if (!(y >= 2000 && y <= 2999)) return drawCal();
  picked = S.ymd(y, +$('kal-month').value, 1); at = S.fortnight(picked); drawCal();
};

let cell;
$('grid').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.note) return openNote(+b.dataset.note);
  cell = { n: +b.dataset.n, f: b.dataset.f };
  const F = FIELDS[cell.f], v = data.get(toKey(cell.n))?.[cell.f];
  $('sheet-title').textContent = `${F.name}, ${DAYS[S.weekday(cell.n)]} ${day(cell.n)} ${MON[mon(cell.n)]}`;
  $('sheet-hint').textContent = F.pill ? 'Antal tabletter' : cell.f === 't' ? '1 är lite trött, 5 är tröttast' : '1 är svagast, 10 är värst';
  $('nums').innerHTML = Array.from({ length: F.max }, (_, i) =>
    `<button data-v="${i + 1}" aria-pressed="${v === i + 1}" style="--c:var(--${cell.f});--p:${pct(cell.f, F.pill ? 1 : i + 1)}">${i + 1}</button>`).join('');
  $('clear').disabled = !v;
  $('sheet').showModal();
};
async function save(v) {
  const c = cell; $('sheet').close();
  try { await setValue(c.n, c.f, v); } catch { toast('Det gick inte att spara. Försök igen.'); }
  drawCal();
  $('grid').querySelector(`[data-n="${c.n}"][data-f="${c.f}"]`)?.focus({ preventScroll: true });
}
$('nums').onclick = e => { const b = e.target.closest('button'); if (b) save(+b.dataset.v); };
$('clear').onclick = () => save(0);
$('close').onclick = () => $('sheet').close();
// Kommentaren sparas när rutan stängs, oavsett hur, och när appen läggs i bakgrunden
let noteDay;
function openNote(n) {
  noteDay = n;
  $('note-title').textContent = `Kommentar, ${DAYS[S.weekday(n)]} ${day(n)} ${MON[mon(n)]}`;
  $('note-text').value = data.get(toKey(n))?.c || '';
  $('note').showModal();
}
async function saveNote() {
  const t = $('note-text').value.trim();
  if (t !== (data.get(toKey(noteDay))?.c || '')) await setValue(noteDay, 'c', t);
}
$('note-ok').onclick = () => $('note').close();
$('note').addEventListener('close', async () => {
  const n = noteDay;
  try { await saveNote(); } catch { toast('Kommentaren kunde inte sparas. Försök igen.'); return $('note').showModal(); }
  drawCal();
  $('grid').querySelector(`[data-note="${n}"]`)?.focus({ preventScroll: true });
});
for (const id of ['sheet', 'note', 'ask']) $(id).addEventListener('click', e => { if (e.target === $(id) && e.offsetY < 0) $(id).close(); });

// ---------- statistik ----------
let sType = pref.get('type', 'man'), sAt = now, show = pref.get('show', { m: 1, h: 1, t: 1, i: 1, s: 1 });
let own = [now - 13, now];
$('stat-type').value = sType;

const mark = (f, x, y, r = 4.5) => {
  const a = `fill="var(--${f})" stroke="var(--bg)" stroke-width="2" paint-order="stroke"`;
  if (f === 'h') return `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" ${a}/>`;
  if (f === 't') return `<path d="M${x} ${y - r - 1}L${x + r + 1} ${y + r}H${x - r - 1}Z" ${a}/>`;
  return `<circle cx="${x}" cy="${y}" r="${r}" ${a}/>`;
};
const keyIcon = f => `<svg width="12" height="12" aria-hidden="true">${mark(f, 6, 6, 4.5)}</svg>`;

function view() {
  const [from, to] = sType === 'egen' ? own : S.period(sType, sAt);
  const c = S.counted(data, from, to, now);
  const u = $('stat-unit').value, unit = u === 'auto' ? S.autoUnit(to - from + 1) : u;
  return { from, to, c, unit, b: c ? S.buckets(data, ...c, unit) : [], sum: c && S.summary(data, ...c) };
}
const bName = (b, unit) => unit === 'dag' ? `${DAYS[S.weekday(b.a)]} ${label(b.a)}` : unit === 'vecka' ? `v. ${S.weekNo(b.a)}, ${span(b.a, b.b)}` : `${MON[mon(b.a)]} ${year(b.a)}`;

function chartSvg(v, W) {
  const pills = PILLS.filter(f => show[f]), L = 24, R = 10, T = 10, H = 220;
  const rows = T + H + 30, h = rows + pills.length * 48, len = v.to - v.from + 1;
  const X = n => L + (W - L - R) * (n - v.from) / len, Y = y => T + H - H * y / 10;
  const mid = b => +((X(b.a) + X(b.b + 1)) / 2).toFixed(1);
  let g = '';
  for (let y = 0; y <= 10; y += 2) g += `<line x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(y) + 4}" text-anchor="end">${y}</text>`;
  // Tidsaxel: hela månader för långa perioder, annars datum
  const ticks = [], room = Math.floor((W - L - R) / 52);
  if (len > 62) {
    const ms = []; for (let n = S.monthStart(v.from); n <= v.to; n = S.monthStart(n, 1)) if (n >= v.from) ms.push(n);
    const k = Math.ceil(ms.length / room); ms.forEach((n, i) => i % k || ticks.push([n, MON[mon(n)].slice(0, 3) + (len > 370 ? ' ' + String(year(n)).slice(2) : '')]));
  } else { const k = Math.ceil(len / room); for (let n = v.from; n <= v.to; n += k) ticks.push([n, label(n, false)]); }
  for (const [n, t] of ticks) {
    const x = len > 62 ? X(n) : (X(n) + X(n + 1)) / 2;
    g += `<line x1="${x}" x2="${x}" y1="${T + H}" y2="${T + H + 5}" stroke="var(--mute)"/><text x="${Math.min(x, W - 18)}" y="${T + H + 19}" text-anchor="middle">${t}</text>`;
  }
  for (const f of LINES) if (show[f]) {
    const p = v.b.map(b => [mid(b), +Y(b[f].avg).toFixed(1)]);
    g += `<path d="M${p.map(q => q.join(' ')).join('L')}" fill="none" stroke="var(--${f})" stroke-width="2" stroke-linejoin="round"/>`;
    if (p.length <= 31) g += p.map(q => mark(f, ...q, p.length > 16 ? 3 : 4.5)).join('');
  }
  pills.forEach((f, i) => {
    const y = rows + i * 48 + 34;
    g += `<text x="${L}" y="${y - 18}">${FIELDS[f].name}, antal tabletter</text><line x1="${L}" x2="${W - R}" y1="${y + 3}" y2="${y + 3}" stroke="var(--line)"/>`;
    for (const b of v.b) if (b[f].sum) g += `<text x="${mid(b)}" y="${y + 1}" text-anchor="middle" style="fill:var(--ink);font-weight:700;font-size:${v.b.length > 31 ? 9 : 12}px">${b[f].sum}</text>`;
  });
  return `<svg width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="Genomsnittlig nivå ${span(v.from, v.to)}">${g}<line id="cross" y1="${T}" y2="${T + H}" stroke="var(--mute)" visibility="hidden"/></svg>`;
}
const table = (rows, unit, head, notes) => `<table><thead><tr><th>${head}</th>${ALL.map(f => `<th>${FIELDS[f].name}</th>`).join('')}</tr></thead><tbody>${rows.map(b => {
  const c = notes && data.get(toKey(b.a))?.c;
  return `<tr${c ? ' class="has"' : ''}><td>${unit === 'vecka' ? 'v. ' + S.weekNo(b.a) + ' ' + label(b.a, false) : unit === 'manad' ? MON[mon(b.a)].slice(0, 3) + ' ' + year(b.a) : DAYS[S.weekday(b.a)] + ' ' + label(b.a)}</td>${ALL.map(f =>
    `<td>${unit === 'dag' ? b[f].sum || '–' : FIELDS[f].pill ? b[f].sum : dec(b[f].avg)}</td>`).join('')}</tr>${c ? `<tr class="note"><td colspan="6">${esc(c)}</td></tr>` : ''}`;
}).join('')}</tbody></table>`;
function sumText(v) {
  const s = v.sum;
  return PILLS.map(f => `<p><strong>${FIELDS[f].name}:</strong> ${plural(s[f].sum, 'tablett', 'tabletter')} under ${plural(s[f].n, 'dag', 'dagar')}</p>`).join('') +
    `<p class="note">Snittet gäller ${span(...v.c)}, ${plural(s.days, 'dag', 'dagar')}. ${plural(s.logged, 'dag är ifylld', 'dagar är ifyllda')}, tomma rutor räknas som 0.</p>`;
}
const EMPTY = '<p class="empty">Det finns inget att visa för den här perioden än. Fyll i kalendern eller välj en annan period.</p>';

let cur;
function drawStat() {
  const v = cur = view();
  $('stat-title').textContent = sType === 'man' ? MON[mon(v.from)][0].toUpperCase() + MON[mon(v.from)].slice(1) + ' ' + year(v.from) : sType === 'ar' ? 'År ' + year(v.from) : span(v.from, v.to);
  $('own').hidden = sType !== 'egen'; $('stat-prev').hidden = $('stat-next').hidden = sType === 'egen';
  if (document.activeElement !== $('own-from')) $('own-from').value = toKey(own[0]);
  if (document.activeElement !== $('own-to')) $('own-to').value = toKey(own[1]);
  $('chips').innerHTML = ALL.map(f => `<button data-f="${f}" aria-pressed="${!!show[f]}">${LINES.includes(f) ? keyIcon(f) : ''}${longName(f)}</button>`).join('');
  $('chart').innerHTML = v.c ? chartSvg(v, $('chart').clientWidth) + '<div id="tip" hidden></div>' : EMPTY;
  $('sum').innerHTML = v.c ? `<div class="big">${LINES.map(f => `<div><i style="background:var(--${f})"></i>${f === 't' ? 'Trötthet' : FIELDS[f].name}<b>${dec(v.sum[f].avg)}</b>i snitt av ${FIELDS[f].max}<br>högst ${v.sum[f].max}<br>${plural(v.sum[f].n, 'dag', 'dagar')}</div>`).join('')}</div>${sumText(v)}` : '';
  $('tbl').innerHTML = v.c ? table(v.b, v.unit, 'Snitt') : '';
  $('print').hidden = !v.c;
}
$('chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; const f = b.dataset.f; show[f] = show[f] ? 0 : 1; pref.set('show', show); drawStat(); $('chips').querySelector(`[data-f=${f}]`).focus(); };
$('stat-type').onchange = e => {
  if (e.target.value === 'egen' && sType !== 'egen') own = S.period(sType, sAt);
  sType = e.target.value; pref.set('type', sType); drawStat();
};
$('stat-unit').onchange = drawStat;
$('stat-prev').onclick = () => { sAt = S.step(sType, sAt, -1); drawStat(); };
$('stat-next').onclick = () => { sAt = S.step(sType, sAt, 1); drawStat(); };
$('own-from').onchange = $('own-to').onchange = e => {
  if (!S.validKey(e.target.value) || e.target.value < '2000') return;
  const i = e.target.id === 'own-to' ? 1 : 0; own[i] = fromKey(e.target.value);
  if (own[0] > own[1]) own[1 - i] = own[i];
  $('own-from').value = toKey(own[0]); $('own-to').value = toKey(own[1]); drawStat();
};
function tip(e) {
  if (!cur?.c) return;
  const W = $('chart').clientWidth, n = cur.from + (e.clientX - $('chart').getBoundingClientRect().left - 24) / (W - 34) * (cur.to - cur.from + 1);
  const b = cur.b.reduce((p, q) => Math.abs((q.a + q.b + 1) / 2 - n) < Math.abs((p.a + p.b + 1) / 2 - n) ? q : p);
  const x = 24 + (W - 34) * ((b.a + b.b + 1) / 2 - cur.from) / (cur.to - cur.from + 1);
  const c = $('cross'), t = $('tip');
  c.setAttribute('x1', x); c.setAttribute('x2', x); c.setAttribute('visibility', 'visible');
  t.innerHTML = `<strong>${bName(b, cur.unit)}</strong>` + ALL.filter(f => show[f]).map(f => `<br>${FIELDS[f].name}: ${FIELDS[f].pill ? b[f].sum + ' st' : cur.unit === 'dag' ? b[f].sum : dec(b[f].avg)}`).join('');
  t.hidden = false;
  t.style.left = Math.max(0, Math.min(W - t.offsetWidth, x < W / 2 ? x + 10 : x - t.offsetWidth - 10)) + 'px';
}
$('chart').addEventListener('pointerdown', tip);
$('chart').addEventListener('pointermove', tip);
$('chart').addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && $('tip')) { $('tip').hidden = true; $('cross').setAttribute('visibility', 'hidden'); } });
let lastW = 0;
new ResizeObserver(() => { const w = $('chart').clientWidth; if (w && w !== lastW) { lastW = w; drawStat(); } }).observe($('chart'));

// ---------- utskrift ----------
function paper() {
  const v = view();
  if (!v.c) { $('paper').innerHTML = '<h1>Migränkalender</h1><p>Inga uppgifter för perioden.</p>'; return; }
  $('paper').innerHTML = `<h1>Migränkalender ${span(v.from, v.to)}</h1>
    <div class="key">${LINES.filter(f => show[f]).map(f => `<span>${keyIcon(f)}${longName(f)}</span>`).join('')}<span>Snitt per ${{ dag: 'dag', vecka: 'vecka', manad: 'månad' }[v.unit]}</span></div>
    ${chartSvg(v, 660).replace(' id="cross"', '')}
    <h2>Sammanfattning</h2>
    <table><thead><tr><th></th><th>Snitt</th><th>Högst</th><th>Dagar</th></tr></thead><tbody>${LINES.map(f => `<tr><td>${longName(f)}</td><td>${dec(v.sum[f].avg)}</td><td>${v.sum[f].max}</td><td>${v.sum[f].n}</td></tr>`).join('')}</tbody></table>
    ${sumText(v)}
    <h2>Dag för dag</h2>${table(S.buckets(data, ...v.c, 'dag'), 'dag', 'Dag', true)}`;
}
addEventListener('beforeprint', paper);
$('print').onclick = () => { paper(); const t = document.title; document.title = `Migränkalender ${toKey(cur.from)} till ${toKey(cur.to)}`; window.print(); setTimeout(() => { document.title = t; }, 1000); };

// ---------- säkerhetskopia ----------
function drawCopy() {
  const b = pref.get('backup', 0);
  $('copy-info').textContent = `${plural(data.size, 'dag är ifylld', 'dagar är ifyllda')}. ${b ? 'Senaste kopian sparades ' + label(S.today(new Date(b))) + '.' : 'Du har inte sparat någon kopia än.'}`;
}
$('export').onclick = () => {
  const days = [...data.values()].sort((a, b) => a.d < b.d ? -1 : 1);
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'migrankalender', version: 1, days })], { type: 'application/json' }));
  a.href = url; a.download = `migrankalender-${toKey(S.today())}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
  pref.set('backup', Date.now()); drawCopy(); toast('Kopian sparas i mappen Hämtade filer.');
};
let incoming;
$('import').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try { incoming = S.parseBackup(await file.text()); } catch { toast('Filen är ingen giltig kopia. Inget har ändrats.'); return; } finally { e.target.value = ''; }
  const ks = incoming.map(r => r.d).sort();
  $('ask-text').textContent = `Kopian har ${plural(ks.length, 'ifylld dag', 'ifyllda dagar')}${ks.length ? ` (${span(fromKey(ks[0]), fromKey(ks.at(-1)))})` : ''}. De ersätter ${plural(data.size, 'ifylld dag', 'ifyllda dagar')} som finns i mobilen nu.`;
  $('ask').showModal();
};
$('ask-no').onclick = () => $('ask').close();
$('ask-yes').onclick = async () => {
  $('ask').close();
  try { await tx('readwrite', s => { s.clear(); for (const r of incoming) s.put(r); }); await load(); drawCopy(); toast('Uppgifterna är återställda.'); }
  catch { toast('Det gick inte att återställa. Inget har ändrats.'); }
};

// ---------- navigering och start ----------
let tab = 'kal';
const draw = () => ({ kal: drawCal, stat: drawStat, kopia: drawCopy })[tab]();
function open(v) {
  tab = v;
  for (const b of document.querySelectorAll('nav button')) b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  for (const x of ['kal', 'stat', 'kopia']) $('v-' + x).hidden = x !== v;
  scrollTo(0, 0); draw();
}
document.querySelector('nav').onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.v); };
$('remind-go').onclick = () => open('kopia');
document.addEventListener('visibilitychange', async () => {
  if (document.hidden && $('note').open) saveNote().catch(() => {});
  if (document.hidden || document.querySelector('dialog[open]')) return;
  const old = now; now = S.today();
  try { await load(); } catch {}
  if (old !== now && at === S.fortnight(old)) at = S.fortnight(now);
  if (old !== now && sAt === old) sAt = now;
  draw();
});
if (!pref.get('start')) pref.set('start', Date.now());
try { await load(); } catch { toast('Uppgifterna kunde inte läsas. Starta om appen.'); }
open('kal');
navigator.storage?.persist?.().catch(() => {});
navigator.serviceWorker?.register('sw.js').catch(() => {});
