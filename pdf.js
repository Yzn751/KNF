"use strict";
/* إنشاء العقد PDF داخل الجهاز: نرسم صفحات A4 بالمتصفح (فيطلع العربي صحيحًا) ثم نجمعها في ملف واحد. */
const KnfPdf = (function () {
  const W = 1240, H = 1754, M = 90, FONT = '"Segoe UI",system-ui,-apple-system,"Noto Sans Arabic",Tahoma,Arial,sans-serif';
  const img = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const b64 = (s) => { const b = atob(s.split(",")[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

  function assemble(pages) {
    const enc = new TextEncoder(), parts = [], offs = [];
    let len = 0;
    const put = (x) => { const a = typeof x === "string" ? enc.encode(x) : x; parts.push(a); len += a.length; };
    const obj = (n, body) => { offs[n] = len; put(n + " 0 obj\n"); body(); put("\nendobj\n"); };
    put("%PDF-1.4\n");
    obj(1, () => put("<</Type/Catalog/Pages 2 0 R>>"));
    obj(2, () => put("<</Type/Pages/Count " + pages.length + "/Kids[" + pages.map((p, i) => (3 + i * 3) + " 0 R").join(" ") + "]>>"));
    pages.forEach((p, i) => {
      const n = 3 + i * 3, c = "q 595 0 0 842 0 0 cm /I Do Q";
      obj(n, () => put("<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I " + (n + 2) + " 0 R>>>>/Contents " + (n + 1) + " 0 R>>"));
      obj(n + 1, () => put("<</Length " + c.length + ">>\nstream\n" + c + "\nendstream"));
      obj(n + 2, () => { put("<</Type/XObject/Subtype/Image/Width " + W + "/Height " + H + "/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length " + p.length + ">>\nstream\n"); put(p); put("\nendstream"); });
    });
    const x = len, n = 3 + pages.length * 3;
    put("xref\n0 " + n + "\n0000000000 65535 f \n");
    for (let i = 1; i < n; i++) put(String(offs[i]).padStart(10, "0") + " 00000 n \n");
    put("trailer\n<</Size " + n + "/Root 1 0 R>>\nstartxref\n" + x + "\n%%EOF");
    return new Blob(parts, { type: "application/pdf" });
  }

  // doc: { title, subtitle, logo, footer, sections: [{ title, rtl, rows?, list?, text?, image? }] }
  async function build(doc) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"), pages = [];
    let y = 0;
    const font = (s, bold) => { g.font = (bold ? "700 " : "400 ") + s + "px " + FONT; };
    const start = () => { g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); y = M; };
    const finish = () => {
      font(20); g.fillStyle = "#7d6a58"; g.direction = "rtl"; g.textAlign = "center";
      g.fillText(doc.footer + " — صفحة " + (pages.length + 1), W / 2, H - 42);
      pages.push(b64(cv.toDataURL("image/jpeg", 0.88)));
    };
    const need = (h) => { if (y + h > H - 100) { finish(); start(); } };
    const wrap = (t, w) => {
      const out = []; let line = "";
      String(t).split(/\s+/).forEach((word) => {
        const next = line ? line + " " + word : word;
        if (line && g.measureText(next).width > w) { out.push(line); line = word; } else line = next;
      });
      if (line) out.push(line);
      return out;
    };
    const say = (t, x, yy, rtl, align) => { g.direction = rtl ? "rtl" : "ltr"; g.textAlign = align || (rtl ? "right" : "left"); g.fillText(t, x, yy); };

    start();
    const logo = await img(doc.logo);
    if (logo) { g.drawImage(logo, W / 2 - 70, y, 140, 140); y += 160; }
    font(42, true); g.fillStyle = "#3b2a1e"; say(doc.title, W / 2, y + 36, true, "center"); y += 60;
    font(24); g.fillStyle = "#7d6a58"; say(doc.subtitle, W / 2, y + 20, false, "center"); y += 42;
    if (doc.status) { font(24, true); g.fillStyle = "#6b4a2f"; say(doc.status, W / 2, y + 22, true, "center"); y += 44; }
    g.fillStyle = "#b98a52"; g.fillRect(M, y, W - 2 * M, 3); y += 22;

    for (const s of doc.sections) {
      const rtl = s.rtl !== false, edge = rtl ? W - M : M;
      need(130);
      font(29, true); g.fillStyle = "#6b4a2f"; say(s.title, edge, y + 32, rtl); y += 52;
      if (s.boxes) { // مربعان متقابلان: الدخول والخروج
        const bw = (W - 2 * M - 20) / 2, bh = 176;
        need(bh + 10);
        s.boxes.forEach((b, k) => {
          const right = W - M - k * (bw + 20), mid = right - bw / 2;
          g.fillStyle = "#faf5ea"; g.fillRect(right - bw, y, bw, bh);
          g.fillStyle = "#6b4a2f"; g.fillRect(right - bw, y, bw, 44);
          font(25, true); g.fillStyle = "#fff"; say(b[0], mid, y + 31, true, "center");
          font(27, true); g.fillStyle = "#33241a"; say(b[1], mid, y + 82, true, "center");
          font(22); g.fillStyle = "#7d6a58"; say(b[2], mid, y + 116, true, "center");
          font(25, true); g.fillStyle = "#6b4a2f"; say(b[3], mid, y + 156, true, "center");
        });
        y += bh + 10;
      }
      if (s.rows) {
        const cw = (W - 2 * M - 20) / 2;
        for (let i = 0; i < s.rows.length; i += 2) {
          font(24, true);
          const pair = s.rows.slice(i, i + 2).map((r) => [r[0], wrap(r[1], cw - 230)]);
          const h = Math.max(...pair.map((p) => p[1].length)) * 34 + 22;
          need(h + 8);
          pair.forEach((p, k) => {
            const right = W - M - k * (cw + 20);
            g.fillStyle = "#faf5ea"; g.fillRect(right - cw, y, cw, h);
            font(22); g.fillStyle = "#7d6a58"; say(p[0], right - 14, y + 36, true);
            font(24, true); g.fillStyle = "#33241a"; p[1].forEach((l, q) => say(l, right - 200, y + 36 + q * 34, true));
          });
          y += h + 8;
        }
      }
      (s.list || []).forEach((t, i) => {
        font(23);
        const lines = wrap(t, W - 2 * M - 56);
        lines.forEach((l, q) => {
          need(36); font(q ? 23 : 23, false); g.fillStyle = "#33241a";
          if (!q) say((i + 1) + (rtl ? " ." : "."), edge, y + 26, rtl);
          say(l, rtl ? edge - 56 : edge + 56, y + 26, rtl); y += 36;
        });
        y += 7;
      });
      if (s.image) { const im = await img(s.image); if (im) { const w = 420, h = Math.min(250, w * im.height / im.width); need(h + 20); g.strokeStyle = "#e2d3ba"; g.strokeRect(edge - w, y, w, h); g.drawImage(im, edge - w, y, w, h); y += h + 16; } }
      if (s.text) { font(23); g.fillStyle = "#33241a"; wrap(s.text, W - 2 * M).forEach((l) => { need(36); say(l, edge, y + 26, rtl); y += 36; }); }
      y += 16;
    }
    finish();
    return assemble(pages);
  }

  // الجوال: قائمة المشاركة (حفظ في الملفات / واتساب). الكمبيوتر: تنزيل مباشر
  async function save(blob, name) {
    const file = new File([blob], name, { type: blob.type || "application/pdf" });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  return { build, save };
})();
