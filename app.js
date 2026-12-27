import * as S from './stats.js';
const ROLLS = { s7: 'Senaste 7 dagarna', s30: 'Senaste 30 dagarna', s365: 'Senaste 365 dagarna' };
const { FIELDS, toKey, fromKey, utc } = S;
const $ = id => document.getElementById(id);
const DAYS = ['mån', 'tis', 'ons', 'tor', 'fre', 'lör', 'sön'];
const LONGDAYS = ['måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag', 'söndag'];
const MON = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const LINES = ['m', 'h', 't'], PILLS = ['i', 's'], ALL = [...LINES, ...PILLS];
const esc = t => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cap = t => t[0].toUpperCase() + t.slice(1);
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
// 0 = "ingen", saknat värde = inte ifyllt
async function setValue(n, f, v) {
  const d = toKey(n), r = { d, ...data.get(d) };
  if (v == null || v === '') delete r[f]; else r[f] = v;
  const empty = !ALL.some(x => r[x] != null) && !r.c;
  await tx('readwrite', s => empty ? s.delete(d) : s.put(r));
  if (empty) data.delete(d); else data.set(d, r);
}

let toastT;
function toast(t, undo) {
  $('toast').textContent = t;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Ångra'; b.onclick = () => { $('toast').hidden = true; undo(); }; $('toast').append(b); }
  $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, undo ? 7000 : 4000);
}

// ---------- kalender ----------
let now = S.today(), at = S.monthStart(now), sel = now; // at = första dagen i månaden som visas, sel = vald dag
const pct = (f, v) => Math.round(12 + 43 * v / (FIELDS[f].pill ? 6 : FIELDS[f].max)) + '%';
$('kal-month').innerHTML = MON.map((m, i) => `<option value="${i}">${m[0].toUpperCase() + m.slice(1)}</option>`).join('');

// Bubbla för besvär, tablett för medicin
const dot = f => FIELDS[f].pill
  ? `<svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true"><g transform="rotate(-35 7 6)" stroke="var(--${f})" stroke-width="1.4"><rect x="1" y="3" width="12" height="6" rx="3" fill="var(--bg)"/><path d="M7 3H4a3 3 0 0 0 0 6h3z" fill="var(--${f})"/></g></svg>`
  : `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="4.5" fill="var(--${f})"/></svg>`;
const ring = f => `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="3.7" fill="none" stroke="var(--${f})" stroke-width="1.6"/></svg>`;
// Fylld bubbla = besvär, tom ring = inga besvär, ingenting = inte ifyllt.
// En dag helt utan besvär får bara migränringen.
const shown = r => LINES.every(f => r[f] === 0) ? ['m'] : LINES.filter(f => r[f] != null);
const marks = r => `<span class="dots">${shown(r).map(f => r[f] ? dot(f) : ring(f)).join('')}${PILLS.filter(f => r[f]).map(dot).join('')}</span>`;
const BUBBLE = '<svg width="13" height="12" viewBox="0 0 13 12" aria-hidden="true"><path d="M2 0h9a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H6l-3 3V9H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2z" fill="currentColor"/></svg>';
function drawCal() {
  const end = S.monthStart(at, 1) - 1;
  $('kal-title').textContent = `${cap(MON[mon(at)])} ${year(at)}`;
  $('kal-month').value = mon(at); $('kal-year').value = year(at);
  let h = '<span></span>' + DAYS.map(d => `<span>${d}</span>`).join('');
  for (let n = at - S.weekday(at); n <= end || S.weekday(n); n++) {
    if (!S.weekday(n)) h += `<small aria-label="Vecka ${S.weekNo(n)}">${S.weekNo(n)}</small>`;
    if (n < at || n > end) { h += '<span></span>'; continue; }
    const r = data.get(toKey(n)) || {}, has = ALL.filter(f => r[f] != null);
    const say = has.map(f => `${FIELDS[f].name} ${r[f]}`).concat(r.c ? 'kommentar' : []).join(', ') || 'inte ifyllt';
    h += `<button data-n="${n}" ${n > now ? 'disabled' : ''} class="${n === now ? 'now ' : ''}${has.length ? 'reg' : ''}" aria-pressed="${n === sel}" aria-label="${label(n)}: ${say}"><b>${day(n)}</b>${r.c ? BUBBLE : ''}${marks(r)}</button>`;
  }
  $('grid').innerHTML = h;
  drawDay();
  const last = pref.get('backup', 0) || pref.get('start', Date.now());
  $('remind').hidden = !(data.size && Date.now() - last > 30 * 864e5);
}
function drawDay() {
  if (sel === null) { $('day').innerHTML = '<p class="empty">Kommande dagar går inte att fylla i än.</p>'; return; }
  const r = data.get(toKey(sel)) || {};
  $('day').innerHTML = `<h2>${cap((sel === now ? 'idag, ' : '') + LONGDAYS[S.weekday(sel)])} ${day(sel)} ${MON[mon(sel)]}</h2><button id="fill" class="main">Fyll i dagen</button><div class="f">` + ALL.map(f =>
    `<button data-f="${f}" style="--c:var(--${f});--p:${r[f] ? pct(f, r[f]) : '0%'}" class="${r[f] ? 'on' : ''}"><span>${dot(f)} ${FIELDS[f].name}</span><b>${r[f] ?? '+'}</b></button>`).join('') + '</div>' +
    (r.c ? `<p class="c">${esc(r.c)}</p>` : '') + `<button id="note-open">${r.c ? 'Ändra kommentar' : 'Lägg till kommentar'}</button>`;
}
// Visar månaden som börjar dag n. Väljer idag i den här månaden, annars samma datum som var valt.
function go(n) {
  const d = day(sel ?? now);
  at = n;
  sel = at === S.monthStart(now) ? now : at > now ? null : Math.min(at + d - 1, S.monthStart(at, 1) - 1);
  drawCal();
}
$('kal-prev').onclick = () => go(S.monthStart(at, -1));
$('kal-next').onclick = () => go(S.monthStart(at, 1));
$('kal-today').onclick = () => { go(S.monthStart(now)); scrollTo(0, 0); };
$('kal-month').onchange = $('kal-year').onchange = () => {
  const y = +$('kal-year').value;
  if (!(y >= 2000 && y <= 2999)) return drawCal();
  go(S.ymd(y, +$('kal-month').value, 1));
};

$('grid').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  sel = +b.dataset.n; drawCal();
  $('grid').querySelector(`[data-n="${sel}"]`).focus({ preventScroll: true });
};
let cell, flow = false; // flow = går igenom alla fält i följd
$('day').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'note-open') return openNote(sel);
  flow = b.id === 'fill';
  cell = { n: sel, f: flow ? ALL[0] : b.dataset.f };
  drawSheet(); $('sheet').showModal();
};
function drawSheet() {
  const F = FIELDS[cell.f], v = data.get(toKey(cell.n))?.[cell.f];
  $('sheet-title').textContent = F.pill ? `Hur många ${F.name}?` : cell.f === 't' ? 'Hur trött är du?' : `Hur stark är din ${F.name.toLowerCase()}?`;
  $('sheet-hint').textContent = `${flow ? `${ALL.indexOf(cell.f) + 1} av ${ALL.length}. ` : ''}${F.pill ? 'Antal tabletter' : cell.f === 't' ? '1 är lite trött, 5 är tröttast' : '1 är svagast, 10 är värst'}, ${DAYS[S.weekday(cell.n)]} ${day(cell.n)} ${MON[mon(cell.n)]}`;
  $('nums').innerHTML = Array.from({ length: F.max }, (_, i) =>
    `<button data-v="${i + 1}" aria-pressed="${v === i + 1}" style="--c:var(--${cell.f});--p:${pct(cell.f, F.pill ? 1 : i + 1)}">${i + 1}</button>`).join('');
  $('none').textContent = { m: 'Ingen migrän', h: 'Ingen huvudvärk', t: 'Inte trött' }[cell.f] || 'Inga tabletter';
  $('none').setAttribute('aria-pressed', v === 0);
  $('clear').textContent = flow ? 'Hoppa över' : 'Ta bort';
  $('clear').disabled = v == null && !flow;
}
async function save(v) { // null = ta bort, undefined = hoppa över
  const c = cell, F = FIELDS[c.f], old = data.get(toKey(c.n))?.[c.f] ?? null;
  const next = flow && ALL[ALL.indexOf(c.f) + 1];
  if (!next) $('sheet').close();
  try { if (v !== undefined) await setValue(c.n, c.f, v); } catch { $('sheet').close(); toast('Det gick inte att spara. Försök igen.'); drawCal(); return; }
  drawCal();
  if (next) { if ($('sheet').open) { cell = { n: c.n, f: next }; drawSheet(); } return; }
  if (flow) toast('Klart, dagen är sparad.');
  else if (v !== old) toast(v !== null ? `${F.name} ${v} sparat.` : `${F.name} borttaget.`, async () => {
    try { await setValue(c.n, c.f, old); } catch { toast('Det gick inte att ångra.'); }
    drawCal();
  });
  $('day').querySelector(flow ? '#fill' : `[data-f="${c.f}"]`)?.focus({ preventScroll: true });
}
let saving = false; // ett tryck i taget, så att dubbeltryck inte hoppar över en fråga
const tap = async v => { if (saving) return; saving = true; try { await save(v); } finally { setTimeout(() => { saving = false; }, 250); } };
$('nums').onclick = e => { const b = e.target.closest('button'); if (b) tap(+b.dataset.v); };
$('none').onclick = () => tap(0);
$('clear').onclick = () => tap(flow ? undefined : null);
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
  try { await saveNote(); } catch { toast('Kommentaren kunde inte sparas. Försök igen.'); return $('note').showModal(); }
  drawCal();
  $('note-open')?.focus({ preventScroll: true });
});
for (const id of ['sheet', 'note', 'ask']) $(id).addEventListener('click', e => { if (e.target === $(id) && e.offsetY < 0) $(id).close(); });

// ---------- statistik ----------
let sType = pref.get('type', 'man'), sAt = now, show = pref.get('show', { m: 1, h: 1, t: 1, i: 1, s: 1 });
let own = [now - 13, now], unitPick = null; // null = välj efter periodens längd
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
  const unit = unitPick || S.autoUnit(to - from + 1);
  return { from, to, c, unit, b: c ? S.buckets(data, ...c, unit) : [], sum: c && S.summary(data, ...c) };
}
const bName = (b, unit) => unit === 'dag' ? `${DAYS[S.weekday(b.a)]} ${label(b.a)}` : unit === 'vecka' ? `v. ${S.weekNo(b.a)}, ${span(b.a, b.b)}` : `${MON[mon(b.a)]} ${year(b.a)}`;

function chartSvg(v, W) {
  const pills = PILLS.filter(f => show[f]), L = 24, R = 10, T = 10, any = LINES.some(f => show[f]), H = any ? 220 : 0;
  const top = show.t && !show.m && !show.h ? 5 : 10; // bara trötthet: skala 0–5
  const rows = T + H + 30, h = rows + pills.length * 48, len = v.to - v.from + 1;
  const X = n => L + (W - L - R) * (n - v.from) / len, Y = y => T + H - H * y / top;
  const mid = b => +((X(b.a) + X(b.b + 1)) / 2).toFixed(1);
  let g = '';
  if (any) for (let y = 0; y <= top; y += top / 5) g += `<line x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(y) + 4}" text-anchor="end">${y}</text>`;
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
    // Per dag ritas bara ifyllda dagar, med linje mellan punkterna
    const p = v.b.filter(b => v.unit !== 'dag' || data.get(toKey(b.a))?.[f] != null).map(b => [mid(b), +Y(b[f].avg).toFixed(1)]);
    if (!p.length) continue;
    g += `<path d="M${p.map(q => q.join(' ')).join('L')}" fill="none" stroke="var(--${f})" stroke-width="2" stroke-linejoin="round"/>`;
    if (v.b.length <= 100) g += p.map(q => mark(f, ...q, v.b.length > 31 ? 2 : v.b.length > 16 ? 3.5 : 4.5)).join('');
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
    `<td>${unit === 'dag' ? data.get(toKey(b.a))?.[f] ?? '–' : FIELDS[f].pill ? b[f].sum : dec(b[f].avg)}</td>`).join('')}</tr>${c ? `<tr class="note"><td colspan="6">${esc(c)}</td></tr>` : ''}`;
}).join('')}</tbody></table>`;
// Sammanfattningen räknar tillfällen (dagar), inte nivåer. Nivåerna visas för sig under grafen.
const times = n => n === 1 ? 'tillfälle' : 'tillfällen';
const tile = (head, big, sub, cls = '', style = '') => `<div class="tile ${cls}" style="${style}"><h3>${head}</h3><b>${big}</b><span>${sub}</span></div>`;
const lineName = f => f === 't' ? 'Trötthet' : FIELDS[f].name;
function board(v) {
  const s = v.sum, len = v.to - v.from + 1, free = S.freeDays(data, ...v.c);
  // Jämför bara när både perioden och den förra är hela
  const pt = sType === 'egen' ? [v.from - len, v.from - 1] : S.period(sType, S.step(sType, sAt, -1));
  const pc = S.counted(data, ...pt, now), whole = v.c[0] === v.from && v.c[1] === v.to && pc && pc[0] === pt[0] && pc[1] === pt[1];
  const p = whole && S.summary(data, ...pc);
  const before = f => p ? `<small>Förra perioden: ${p[f].n}</small>` : '';
  return `<h2>Sammanfattning</h2><div class="board">
    ${LINES.map(f => tile(`${dot(f)} ${lineName(f)}`, s[f].n, times(s[f].n) + before(f), 'tint', `--c:var(--${f})`)).join('')}
    ${tile('Utan besvär', free, free === 1 ? 'dag' : 'dagar')}
    ${PILLS.map(f => tile(`${dot(f)} ${FIELDS[f].name}`, s[f].n, `${times(s[f].n)}, ${plural(s[f].sum, 'tablett', 'tabletter')}${before(f)}`, 'tint', `--c:var(--${f})`)).join('')}</div>
  <p class="note">${span(...v.c)}. Ett tillfälle är en dag. ${plural(s.logged, 'dag är ifylld', 'dagar är ifyllda')} av ${s.days}.</p>`;
}
const levels = v => `<h2>Genomsnittlig nivå</h2><div class="board three">${LINES.map(f => tile(lineName(f), dec(v.sum[f].avg),
  `<em><i style="width:${v.sum[f].avg / FIELDS[f].max * 100}%"></i></em>av ${FIELDS[f].max}, högst ${v.sum[f].max}`, '', `--c:var(--${f})`)).join('')}</div>
  <p class="note">Dagar som inte är ifyllda räknas som 0.</p>`;
const EMPTY = '<p class="empty">Det finns inget att visa för den här perioden än. Fyll i kalendern eller välj en annan period.</p>';

let cur;
function drawStat() {
  const v = cur = view();
  for (const b of $('many').children) b.setAttribute('aria-pressed', +b.dataset.many === many);
  for (const b of $('units').children) b.setAttribute('aria-pressed', b.dataset.u === v.unit);
  $('stat-title').textContent = sType === 'man' ? MON[mon(v.from)][0].toUpperCase() + MON[mon(v.from)].slice(1) + ' ' + year(v.from) : sType === 'ar' ? 'År ' + year(v.from) : sType === 'v' ? `Vecka ${S.weekNo(v.from)}, ${span(v.from, v.to)}` : ROLLS[sType] && v.to === now ? ROLLS[sType] : span(v.from, v.to);
  $('stat-next').disabled = v.to >= now;
  $('own').hidden = sType !== 'egen'; $('stat-prev').hidden = $('stat-next').hidden = sType === 'egen';
  if (document.activeElement !== $('own-from')) $('own-from').value = toKey(own[0]);
  if (document.activeElement !== $('own-to')) $('own-to').value = toKey(own[1]);
  $('chips').innerHTML = ALL.map(f => `<button data-f="${f}" aria-pressed="${!!show[f]}" style="--c:var(--${f})">${LINES.includes(f) ? keyIcon(f) : dot(f)}${longName(f)}</button>`).join('');
  $('chart').innerHTML = v.c ? chartSvg(v, $('chart').clientWidth || 330) + '<div id="tip" hidden></div>' : EMPTY;
  $('sum').innerHTML = v.c ? board(v) : '';
  $('levels').innerHTML = v.c ? levels(v) : '';
  $('plot').hidden = !v.c;
  $('chart-note').textContent = !ALL.some(f => show[f]) ? 'Välj minst en sak ovanför.' : !LINES.some(f => show[f]) ? 'Siffrorna är antal tabletter.' : v.unit === 'dag' ? 'En punkt för varje ifylld dag. Tryck i grafen för att se siffrorna.' : `Varje punkt är snittet för en ${v.unit === 'vecka' ? 'vecka' : 'månad'}. Tryck i grafen för att se siffrorna.`;
  $('tbl').innerHTML = v.c ? table(v.b, v.unit, 'Snitt') : '';
  $('print').hidden = !v.c;
}
// En i taget eller flera samtidigt
let many = pref.get('many', 1);
$('chips').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const f = b.dataset.f;
  if (many) show[f] = show[f] ? 0 : 1; else show = { [f]: 1 };
  pref.set('show', show); drawStat(); $('chips').querySelector(`[data-f=${f}]`).focus({ preventScroll: true });
};
$('many').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  many = +b.dataset.many; pref.set('many', many);
  show = many ? { m: 1, h: 1, t: 1, i: 1, s: 1 } : { [ALL.find(f => show[f]) || 'm']: 1 };
  pref.set('show', show); drawStat();
};
$('stat-type').onchange = e => {
  const t = e.target.value;
  if (t === 'egen' && sType !== 'egen') own = S.period(sType, sAt);
  if (sType !== 'egen') { const [a, b] = S.period(sType, sAt); if (a <= now && now <= b) sAt = now; }
  if (t in ROLLS) sAt = now;
  unitPick = null; sType = e.target.value; pref.set('type', sType); drawStat();
};
$('units').onclick = e => { const b = e.target.closest('button'); if (b) { unitPick = b.dataset.u; drawStat(); } };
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
  t.innerHTML = `<strong>${bName(b, cur.unit)}</strong>` + ALL.filter(f => show[f]).map(f => `<br>${FIELDS[f].name}: ${FIELDS[f].pill ? b[f].sum + ' st' : cur.unit === 'dag' ? data.get(toKey(b.a))?.[f] ?? 'inte ifyllt' : dec(b[f].avg)}`).join('');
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
    <div class="key">${LINES.filter(f => show[f]).map(f => `<span>${keyIcon(f)}${longName(f)}</span>`).join('')}<span>${{ dag: 'Nivå varje dag', vecka: 'Snitt per vecka', manad: 'Snitt per månad' }[v.unit]}</span></div>
    ${chartSvg(v, 660).replace(' id="cross"', '')}
    <h2>Sammanfattning</h2>
    <table><thead><tr><th></th><th>Tillfällen</th><th>Tabletter</th></tr></thead><tbody>${ALL.map(f => `<tr><td>${lineName(f)}</td><td>${v.sum[f].n}</td><td>${FIELDS[f].pill ? v.sum[f].sum : ''}</td></tr>`).join('')}</tbody></table>
    <h2>Genomsnittlig nivå</h2>
    <table><thead><tr><th></th><th>Snitt</th><th>Högst</th></tr></thead><tbody>${LINES.map(f => `<tr><td>${longName(f)}</td><td>${dec(v.sum[f].avg)}</td><td>${v.sum[f].max}</td></tr>`).join('')}</tbody></table>
    <p>Gäller ${span(...v.c)}. Ett tillfälle är en dag. ${plural(v.sum.logged, 'dag är ifylld', 'dagar är ifyllda')} av ${v.sum.days}, övriga räknas som 0 i snittet.</p>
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
addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,select,textarea') || document.querySelector('dialog[open]')) return;
  const b = { kal: 'kal', stat: 'stat' }[tab] && $(`${tab}-${e.key === 'ArrowLeft' ? 'prev' : 'next'}`);
  if (b && !b.hidden && !b.disabled) { e.preventDefault(); b.click(); }
});
$('remind-go').onclick = () => open('kopia');
document.addEventListener('visibilitychange', async () => {
  if (document.hidden && $('note').open) saveNote().catch(() => {});
  if (document.hidden || document.querySelector('dialog[open]')) return;
  const old = now; now = S.today();
  try { await load(); } catch {}
  if (old !== now && sel === old) { sel = now; at = S.monthStart(now); }
  if (old !== now && sAt === old) sAt = now;
  draw();
});
if (!pref.get('start')) pref.set('start', Date.now());
try { await load(); } catch { toast('Uppgifterna kunde inte läsas. Starta om appen.'); }
open('kal');
navigator.storage?.persist?.().catch(() => {});
navigator.serviceWorker?.register('sw.js').catch(() => {});
