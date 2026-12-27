// Liten PDF-skrivare utan externa bibliotek. A4 i punkter, origo uppe till vänster.
export const PAGE = { w: 595, h: 842 };
const CP = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 };
const W = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
// Tecken som standardtypsnittet saknar (till exempel emojier) blir ?
const clean = t => [...String(t).normalize('NFC').replace(/[\u200d\ufe0f]/g, '')].map(c => {
  const n = c.codePointAt(0);
  return CP[c] ? String.fromCharCode(CP[c]) : n < 32 ? ' ' : n < 127 || (n >= 160 && n < 256) ? c : '?';
}).join('');
const charW = c => W[c.charCodeAt(0) - 32] ?? W[c.normalize('NFD').charCodeAt(0) - 32] ?? 556;
export const width = (t, size, bold) => [...clean(t)].reduce((s, c) => s + charW(c), 0) * size / 1000 * (bold ? 1.06 : 1);
export function wrap(t, size, max) {
  const out = [];
  for (const para of String(t).split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      if (line && width(line + ' ' + word, size) > max) { out.push(line); line = ''; }
      while (width(word, size) > max) { let n = word.length; while (n > 1 && width(word.slice(0, n), size) > max) n--; out.push(word.slice(0, n)); word = word.slice(n); }
      line = line ? line + ' ' + word : word;
    }
    out.push(line);
  }
  return out;
}
const f = n => +n.toFixed(2), Y = y => f(PAGE.h - y);
const rgb = h => [1, 3, 5].map(i => f(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
export class Pdf {
  pages = [];
  add() { this.pages.push([]); return this; }
  put(s) { this.pages.at(-1).push(s); }
  text(x, y, t, { size = 10, bold = false, color = '#000000', align = 'left' } = {}) {
    const w = align === 'left' ? 0 : width(t, size, bold);
    this.put(`BT /${bold ? 'B' : 'R'} ${size} Tf ${rgb(color)} rg ${f(x - (align === 'right' ? w : w / 2))} ${Y(y)} Td (${clean(t).replace(/[\\()]/g, '\\$&')}) Tj ET`);
  }
  line(pts, color, w = 1, dash = '') { this.put(`${rgb(color)} RG ${w} w 1 j [${dash}] 0 d ${pts.map((p, i) => `${f(p[0])} ${Y(p[1])} ${i ? 'l' : 'm'}`).join(' ')} S`); }
  fill(pts, color) { this.put(`${rgb(color)} rg ${pts.map((p, i) => `${f(p[0])} ${Y(p[1])} ${i ? 'l' : 'm'}`).join(' ')} f`); }
  circle(x, y, r, color) { this.fill(Array.from({ length: 20 }, (_, i) => [x + r * Math.cos(i * Math.PI / 10), y + r * Math.sin(i * Math.PI / 10)]), color); }
  bytes(title) {
    const n = this.pages.length, obj = [
      '<</Type/Catalog/Pages 2 0 R/Lang(sv)>>',
      `<</Type/Pages/Count ${n}/Kids[${this.pages.map((_, i) => `${6 + 2 * i} 0 R`).join(' ')}]>>`,
      '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
      '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>',
      `<</Title(${clean(title).replace(/[\\()]/g, '\\$&')})>>`];
    this.pages.forEach((p, i) => {
      const s = p.join('\n');
      obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PAGE.w} ${PAGE.h}]/Resources<</Font<</R 3 0 R/B 4 0 R>>>>/Contents ${7 + 2 * i} 0 R>>`, `<</Length ${s.length}>>\nstream\n${s}\nendstream`);
    });
    let out = '%PDF-1.4\n'; const at = [];
    obj.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = out.length;
    out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${obj.length + 1}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${x}\n%%EOF`;
    return Uint8Array.from(out, c => c.charCodeAt(0));
  }
}
