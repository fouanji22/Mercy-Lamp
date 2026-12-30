// PDF and Word (.docx) files written by hand, so they work on web and phones with no extra libraries.
import type { Block } from './sermon';

// Helvetica widths (per 1000 em) for ASCII 32..126. Bold and Times are scaled from it; close enough for wrapping.
const HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const SCALE: Record<string, number> = { F1: 1, F2: 1.08, F3: 0.9, F4: 0.88 };
const textWidth = (t: string, font: string, size: number) => {
  let w = 0;
  for (const ch of t) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 126 ? HELV[c - 32] : 556; }
  return (w * SCALE[font] * size) / 1000;
};

const WIN: Record<number, number> = { 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2013: 0x96, 0x2014: 0x97, 0x2026: 0x85, 0x2022: 0x95, 0x20ac: 0x80 };
const winStr = (t: string) =>
  Array.from(String(t).normalize('NFC'))
    .map((c) => { const n = c.codePointAt(0)!; return n < 128 || (n >= 160 && n < 256) ? c : WIN[n] ? String.fromCharCode(WIN[n]) : '?'; })
    .join('');

/** Letter-size PDF using the built-in Helvetica and Times fonts. */
export function makePdf(blocks: Block[]): Uint8Array {
  const W = 612, H = 792, M = 64, TW = W - 2 * M;
  const ST: Record<string, [string, number, number, number]> = {
    meta: ['F1', 10, 14, 0.45], title: ['F2', 24, 30, 0], big: ['F4', 14, 20, 0.2], h: ['F2', 15, 20, 0], lbl: ['F2', 11, 16, 0.29],
    ref: ['F2', 10.5, 15, 0.29], verse: ['F3', 12, 17, 0.15], p: ['F1', 11.5, 16.5, 0], prayer: ['F4', 11.5, 16.5, 0.15], li: ['F1', 11.5, 16.5, 0], foot: ['F1', 9, 13, 0.45],
  };
  const GAP: Record<string, number> = { title: 10, h: 6, meta: 6, big: 10, lbl: 2, ref: 2, verse: 10, p: 8, prayer: 8, li: 4, foot: 0 };
  const BEFORE: Record<string, number> = { h: 14, lbl: 6, foot: 18 };
  const pages: string[][] = [];
  let ops: string[] = [];
  let y = H - M;
  const newPage = () => { pages.push(ops); ops = []; y = H - M; };
  const wrap = (t: string, f: string, sz: number, w: number) => {
    const out: string[] = [];
    let line = '';
    for (const word of winStr(t).split(/\s+/)) {
      const tryL = line ? line + ' ' + word : word;
      if (textWidth(tryL, f, sz) > w && line) { out.push(line); line = word; } else line = tryL;
    }
    if (line) out.push(line);
    return out;
  };
  const esc = (s: string) => s.replace(/[\\()]/g, (m) => '\\' + m);
  for (const [k, t] of blocks) {
    const [f, sz, lh, gray] = ST[k] ?? ST.p;
    const ind = k === 'verse' ? 14 : k === 'li' ? 10 : 0;
    y -= BEFORE[k] ?? 0;
    const lines = wrap(t, f, sz, TW - ind);
    if (k === 'h' && y - lh * 3 < M) newPage();
    if (k === 'verse') ops.push(`0.94 0.71 0.16 RG 2 w ${M + 3} ${y + lh * 0.2} m ${M + 3} ${y - lh * (lines.length - 0.5)} l S`);
    for (const ln of lines) {
      if (y - lh < M) newPage();
      y -= lh;
      ops.push(`BT /${f} ${sz} Tf ${gray} g ${M + ind} ${(y + lh - sz).toFixed(1)} Td (${esc(ln)}) Tj ET`);
    }
    y -= GAP[k] ?? 0;
  }
  newPage();
  const objs: (string | null)[] = [];
  const add = (s: string) => { objs.push(s); return objs.length; };
  const fonts = {
    F1: add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
    F2: add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'),
    F3: add('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>'),
    F4: add('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>'),
  };
  const pagesId = objs.length + 1;
  objs.push(null);
  const kids: number[] = [];
  pages.forEach((o, i) => {
    const body = o.join('\n') + `\nBT /F1 9 Tf 0.5 g ${W - M - 40} 36 Td (Page ${i + 1} of ${pages.length}) Tj ET`;
    const c = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${fonts.F1} 0 R /F2 ${fonts.F2} 0 R /F3 ${fonts.F3} 0 R /F4 ${fonts.F4} 0 R >> >> /Contents ${c} 0 R >>`));
  });
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  const cat = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return bytes;
}

const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

/** A "stored" (uncompressed) zip, which is all a .docx needs. */
function zip(files: [string, string][]): Uint8Array {
  const parts: Uint8Array[] = [], cen: Uint8Array[] = [];
  let off = 0;
  for (const [name, str] of files) {
    const n = utf8(name), d = utf8(str), crc = crc32(d);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true); lh.setUint16(26, n.length, true);
    parts.push(new Uint8Array(lh.buffer), n, d);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, off, true);
    cen.push(new Uint8Array(ch.buffer), n);
    off += 30 + n.length + d.length;
  }
  const cenLen = cen.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cenLen, true); end.setUint32(16, off, true);
  const all = [...parts, ...cen, new Uint8Array(end.buffer)];
  const outLen = all.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

export function makeDocx(blocks: Block[]): Uint8Array {
  const x = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  type St = { sz: number; b?: 1; i?: 1; font?: string; before?: number; after?: number; color?: string; ind?: number; shade?: string };
  const ST: Record<string, St> = {
    meta: { sz: 18, color: '7A6A72' }, title: { sz: 44, b: 1, font: 'Georgia', after: 160 }, big: { sz: 26, i: 1, font: 'Georgia', after: 240 },
    h: { sz: 28, b: 1, font: 'Georgia', before: 320, after: 120, color: '4B1531' }, lbl: { sz: 20, b: 1, before: 160, after: 40, color: '4B1531' },
    ref: { sz: 20, b: 1, after: 40 }, verse: { sz: 23, font: 'Georgia', after: 200, ind: 360, shade: 'F6EDF1' }, p: { sz: 22, after: 160 },
    prayer: { sz: 22, i: 1, after: 160 }, li: { sz: 22, after: 80, ind: 240 }, foot: { sz: 16, color: '7A6A72', before: 360 },
  };
  const body = blocks.map(([k, t]) => {
    const s = ST[k] ?? ST.p;
    const font = s.font ?? 'Calibri';
    const ppr = `<w:pPr><w:spacing w:before="${s.before ?? 0}" w:after="${s.after ?? 120}" w:line="300" w:lineRule="auto"/>${s.ind ? `<w:ind w:left="${s.ind}"/>` : ''}${s.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${s.shade}"/>` : ''}${k === 'h' ? '<w:keepNext/>' : ''}</w:pPr>`;
    const rpr = `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${s.b ? '<w:b/>' : ''}${s.i ? '<w:i/>' : ''}${s.color ? `<w:color w:val="${s.color}"/>` : ''}<w:sz w:val="${s.sz}"/></w:rPr>`;
    return `<w:p>${ppr}<w:r>${rpr}<w:t xml:space="preserve">${x(t)}</w:t></w:r></w:p>`;
  }).join('');
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1300" w:right="1300" w:bottom="1300" w:left="1300" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', doc],
  ]);
}

export const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } as const;
