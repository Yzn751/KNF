/* ملف إكسل (xlsx) بدون أي مكتبة خارجية.
   النصوص تُكتب كنص صريح، فلا يمكن أن يتحول اسم أو ملاحظة إلى معادلة داخل إكسل. */
const KnfXlsx = (() => {
  const TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = "http://schemas.openxmlformats.org/";
  const x = (s) => String(s === null || s === undefined ? "" : s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, "$1")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function col(i) { let s = ""; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }
  function serial(iso) { // رقم اليوم في إكسل
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 + 25569 : null;
  }

  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n >>> 0; });
  function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = [];
    let at = 0, dirSize = 0;
    const rec = (sig, fields) => { // [القيمة، عدد البايتات]
      const b = new Uint8Array(4 + fields.reduce((n, f) => n + f[1], 0)), v = new DataView(b.buffer);
      v.setUint32(0, sig, true);
      let p = 4;
      fields.forEach(([n, size]) => { size === 4 ? v.setUint32(p, n, true) : v.setUint16(p, n, true); p += size; });
      return b;
    };
    files.forEach(([name, text]) => {
      const n = enc.encode(name), d = enc.encode(text), crc = crc32(d);
      const common = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
      const local = rec(0x04034b50, common);
      const central = rec(0x02014b50, [[20, 2]].concat(common, [[0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]));
      parts.push(local, n, d);
      dir.push(central, n);
      at += local.length + n.length + d.length;
      dirSize += central.length + n.length;
    });
    const end = rec(0x06054b50, [[0, 2], [0, 2], [files.length, 2], [files.length, 2], [dirSize, 4], [at, 4], [0, 2]]);
    return new Blob(parts.concat(dir, [end]), { type: TYPE });
  }

  /* sheets: [{ name, columns: [{ title, width, type: "text" | "number" | "date" }], rows, total }]
     rows مصفوفات بنفس ترتيب الأعمدة، و total صف إجمالي اختياري بخط عريض */
  function sheetXml({ columns, rows, total }) {
    const cell = (v, c, r, type, bold) => {
      const ref = col(c) + r;
      if (v === null || v === undefined || v === "") return "";
      if (type === "number" && Number.isFinite(Number(v))) return '<c r="' + ref + '" s="' + (bold ? 6 : 2) + '"><v>' + Number(v) + "</v></c>";
      if (type === "date" && serial(v) !== null) return '<c r="' + ref + '" s="3"><v>' + serial(v) + "</v></c>";
      return '<c r="' + ref + '" s="' + (type === "head" ? 1 : bold ? 5 : 4) + '" t="inlineStr"><is><t xml:space="preserve">' + x(v) + "</t></is></c>";
    };
    return HEAD + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0">' +
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
      columns.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.width || 14) + '" customWidth="1"/>').join("") + "</cols><sheetData>" +
      '<row r="1">' + columns.map((c, i) => cell(c.title, i, 1, "head")).join("") + "</row>" +
      rows.map((row, r) => '<row r="' + (r + 2) + '">' + row.map((v, i) => cell(v, i, r + 2, columns[i].type)).join("") + "</row>").join("") +
      (total ? '<row r="' + (rows.length + 2) + '">' + total.map((v, i) => cell(v, i, rows.length + 2, columns[i].type, true)).join("") + "</row>" : "") +
      '</sheetData><autoFilter ref="A1:' + lastCell(columns, rows) + '"/></worksheet>';
  }
  const lastCell = (columns, rows) => col(columns.length - 1) + (rows.length + 1);
  function build(sheets) {
    const styles = HEAD + '<styleSheet xmlns="' + NS + 'spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts>' +
      '<fonts count="3"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>' +
      '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF6B4A2F"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFF3E7D3"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
      '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="49" fontId="2" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>' +
      '<xf numFmtId="3" fontId="2" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>' +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    const main = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    return zip([
      ["[Content_Types].xml", HEAD + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + main + 'sheet.main+xml"/>' +
        sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + main + 'worksheet+xml"/>').join("") + '<Override PartName="/xl/styles.xml" ContentType="' + main + 'styles+xml"/></Types>'],
      ["_rels/.rels", HEAD + '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + NS + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ["xl/workbook.xml", HEAD + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + NS + 'officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' +
        sheets.map((s, i) => '<sheet name="' + x(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") + "</sheets>" +
        "<definedNames>" + sheets.map((s, i) => '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + x(s.name) + "'!$A$1:$" +
          lastCell(s.columns, s.rows).replace(/(\d+)$/, "$$$1") + "</definedName>").join("") + "</definedNames></workbook>"],
      ["xl/_rels/workbook.xml.rels", HEAD + '<Relationships xmlns="' + NS + 'package/2006/relationships">' +
        sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + NS + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join("") +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + NS + 'officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ["xl/styles.xml", styles]
    ].concat(sheets.map((s, i) => ["xl/worksheets/sheet" + (i + 1) + ".xml", sheetXml(s)])));
  }
  return { build };
})();
