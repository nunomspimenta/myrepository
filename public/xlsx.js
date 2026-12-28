// Gera um ficheiro Excel (.xlsx) simples no browser: um ZIP sem compressão com o XML mínimo.
const enc = new TextEncoder();
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  const push = (list, ...chunks) => list.push(...chunks);
  for (const [name, content] of files) {
    const n = enc.encode(name), data = enc.encode(content);
    const head = new DataView(new ArrayBuffer(26)); // campos comuns aos dois cabeçalhos
    head.setUint16(0, 20, true); head.setUint16(2, 0x0800, true); head.setUint16(8, 0x21, true);
    head.setUint32(10, crc32(data), true); head.setUint32(14, data.length, true); head.setUint32(18, data.length, true); head.setUint16(22, n.length, true);
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, offset, true);
    push(central, Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), new Uint8Array(head.buffer), new Uint8Array(tail.buffer), n);
    push(parts, Uint8Array.of(0x50, 0x4b, 3, 4), new Uint8Array(head.buffer), n, data);
    offset += 30 + n.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, central.reduce((s, c) => s + c.length, 0), true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

/** rows: listas de textos e números. Uma linha { bold: [...] } fica a negrito. Os números são valores em euros. */
export function buildXlsx(sheet, rows) {
  const widths = [];
  const body = rows.map((r, y) => {
    const cells = r.bold ?? r;
    return `<row r="${y + 1}">${cells.map((v, x) => {
      if (v === null || v === undefined || v === '') return '';
      if (cells.length > 2) widths[x] = Math.min(50, Math.max(widths[x] ?? 12, String(v).length + 3));
      const at = `r="${col(x)}${y + 1}"`;
      return typeof v === 'number' ? `<c ${at} s="${r.bold ? 3 : 2}"><v>${v}</v></c>` : `<c ${at} t="inlineStr" s="${r.bold ? 1 : 0}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('')}</row>`;
  }).join('');
  const cols = Array.from(widths, (w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w ?? 14}" customWidth="1"/>`).join('');
  const name = esc(sheet.replace(/[\\/?*[\]:]/g, '-').slice(0, 31));
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook ${NS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${XML}<styleSheet ${NS}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${XML}<worksheet ${NS}>${cols && `<cols>${cols}</cols>`}<sheetData>${body}</sheetData></worksheet>`],
  ]);
}

export function downloadXlsx(filename, sheet, rows) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(buildXlsx(sheet, rows));
  link.download = `${filename.replace(/[^\p{L}\p{N}._-]+/gu, '-')}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
