"use strict";
/* قراءة رسالة العميل (واتساب) وتحويلها لبيانات حجز. تعمل داخل الجهاز ولا ترسل الرسالة لأي جهة. */
const MSG_TEMPLATE = "لإتمام الحجز فضلًا عبّئ البيانات التالية:\nالاسم: \nالجوال: \nرقم الهوية: \nالوحدة (كنف 1 أو كنف 2): \nتاريخ الدخول: \nعدد الليالي: 1";

const KnfParse = (function () {
  const MONTHS = { "يناير": 1, "فبراير": 2, "مارس": 3, "ابريل": 4, "مايو": 5, "يونيو": 6, "يونيه": 6, "يوليو": 7, "يوليه": 7, "اغسطس": 8, "سبتمبر": 9, "اكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12 };
  const HIJRI = { "محرم": 1, "صفر": 2, "ربيع الاول": 3, "ربيع الثاني": 4, "ربيع الاخر": 4, "جمادى الاولى": 5, "جمادي الاولي": 5, "جمادى الاخرة": 6, "جمادي الثانيه": 6, "رجب": 7, "شعبان": 8, "رمضان": 9, "شوال": 10, "ذو القعده": 11, "ذي القعده": 11, "ذو الحجه": 12, "ذي الحجه": 12 };
  const DAYS = { "الاحد": 0, "الاثنين": 1, "الثلاثاء": 2, "الاربعاء": 3, "الخميس": 4, "الجمعه": 5, "السبت": 6 };
  const LABELS = {
    guest_name: ["اسم العميل", "اسم الزبون", "اسم الضيف", "اسم المستاجر", "الاسم الكامل", "الاسم الثلاثي", "الاسم", "اسم", "العميل", "name"],
    phone: ["رقم الجوال", "رقم الهاتف", "رقم الواتساب", "الجوال", "جوال", "الهاتف", "phone", "mobile"],
    national_id: ["رقم الهويه", "الهويه الوطنيه", "الهويه", "هويه", "رقم الاقامه", "الاقامه", "السجل المدني", "id"],
    nationality: ["الجنسيه"],
    unit: ["الوحده", "رقم الوحده", "الاستراحه", "المنتجع", "القسم"],
    checkin: ["تاريخ الدخول", "تاريخ الحجز", "موعد الحجز", "يوم الدخول", "الدخول", "التاريخ", "الموعد", "اليوم"],
    checkout: ["تاريخ الخروج", "الخروج"],
    nights: ["عدد الليالي", "عدد الايام", "الليالي", "المده"],
    total: ["اجمالي الحجز", "المبلغ الاجمالي", "اجمالي المبلغ", "الاجمالي", "المبلغ", "السعر", "القيمه"],
    deposit: ["العربون", "عربون"],
    paid: ["المبلغ المدفوع", "المدفوع", "المحول", "تم تحويل", "دفع"],
    security_deposit: ["التامين", "تامين"],
    source: ["مصدر الحجز", "المصدر"],
    notes: ["ملاحظات", "ملاحظه"]
  };
  const ALL = [];
  Object.keys(LABELS).forEach((f) => LABELS[f].forEach((l) => ALL.push([f, l])));
  ALL.sort((a, b) => b[1].length - a[1].length);

  const digits = (s) => s.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
  const clean = (s) => digits(String(s)).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u0640\u064b-\u0652*_~]/g, "").replace(/\u00a0/g, " ");
  // نفس الطول دائمًا حتى تبقى مواقع النص صحيحة
  const norm = (s) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه");
  const pad2 = (n) => String(n).padStart(2, "0");
  const iso = (y, m, d) => {
    const t = new Date(y, m - 1, d);
    return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? y + "-" + pad2(m) + "-" + pad2(d) : "";
  };
  const plus = (s, n) => { const p = s.split("-").map(Number); const t = new Date(p[0], p[1] - 1, p[2] + n); return iso(t.getFullYear(), t.getMonth() + 1, t.getDate()); };

  function soon(m, d, today) { // بدون سنة: أقرب تاريخ قادم
    const y = Number(today.slice(0, 4));
    const a = iso(y, m, d);
    return a && a >= today ? a : iso(y + 1, m, d);
  }
  function fromHijri(d, m, y, today) {
    let f;
    try { f = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "numeric", year: "numeric" }); } catch (e) { return ""; }
    for (let i = 0; i < 740; i++) {
      const s = plus(today, i), p = s.split("-").map(Number), o = {};
      f.formatToParts(new Date(p[0], p[1] - 1, p[2], 12)).forEach((x) => { o[x.type] = parseInt(x.value, 10); });
      if (o.day === d && o.month === m && (!y || o.year === y)) return s;
    }
    return "";
  }
  function dates(text, today) {
    const s = norm(clean(text)), out = [];
    const add = (i, v) => { if (v) out.push([i, v]); };
    let rest = s.replace(/(\d{4})\s*[-\/.]\s*(\d{1,2})\s*[-\/.]\s*(\d{1,2})/g, (x, y, m, d, i) => {
      add(i, +y < 1700 ? fromHijri(+d, +m, +y, today) : iso(+y, +m, +d)); return " ".repeat(x.length);
    });
    rest = rest.replace(/(\d{1,2})\s*[-\/.]\s*(\d{1,2})\s*[-\/.]\s*(\d{4}|\d{2})(?!\d)/g, (x, d, m, y, i) => {
      y = +y < 100 ? 2000 + +y : +y;
      add(i, y < 1700 ? fromHijri(+d, +m, y, today) : iso(y, +m, +d)); return " ".repeat(x.length);
    });
    const named = (map, fn) => {
      const keys = Object.keys(map).sort((a, b) => b.length - a.length).join("|");
      rest = rest.replace(new RegExp("(\\d{1,2})\\s*(?:من\\s*)?(?:شهر\\s*)?(" + keys + ")(?:\\s*(\\d{4}))?", "g"), (x, d, m, y, i) => {
        add(i, fn(+d, map[m], y ? +y : 0)); return " ".repeat(x.length);
      });
    };
    named(MONTHS, (d, m, y) => y ? iso(y, m, d) : soon(m, d, today));
    named(HIJRI, (d, m, y) => fromHijri(d, m, y, today));
    rest = rest.replace(/(^|[^\d])(\d{1,2})\s*[-\/]\s*(\d{1,2})(?!\d)/g, (x, p, d, m, i) => { add(i, soon(+m, +d, today)); return " ".repeat(x.length); });
    if (!out.length) {
      if (/بعد (بكره|بكرا|غد)/.test(rest)) add(0, plus(today, 2));
      else if (/بكره|بكرا|(^|\s)غدا/.test(rest)) add(0, plus(today, 1));
      else {
        const p = today.split("-").map(Number), now = new Date(p[0], p[1] - 1, p[2]).getDay();
        Object.keys(DAYS).some((k) => rest.includes(k) ? (add(0, plus(today, (DAYS[k] - now + 7) % 7)), true) : false);
        if (!out.length && /(^|\s)اليوم/.test(rest)) add(0, today);
      }
    }
    return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }
  function phone(v) {
    let d = v.replace(/\D/g, "").replace(/^00/, "");
    if (/^9665\d{8}$/.test(d)) d = "0" + d.slice(3);
    if (/^96605\d{8}$/.test(d)) d = d.slice(3);
    if (/^5\d{8}$/.test(d)) d = "0" + d;
    return /^05\d{8}$/.test(d) ? d : "";
  }
  function amount(v) {
    const m = v.replace(/(\d)[,،٬](?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/);
    if (!m) return "";
    return Number(m[0]) * (/^\s*(الف|آلاف|الاف)/.test(v.slice(v.indexOf(m[0]) + m[0].length)) ? 1000 : 1);
  }
  function unitOf(v) {
    const s = norm(v);
    const m = s.match(/كنف\s*(?:رقم\s*)?([12])(?!\d)/);
    if (m) return +m[1];
    if (/كنف\s*(الثاني|اثنين|ثاني)/.test(s)) return 2;
    if (/كنف\s*(الاول|واحد|اول)/.test(s)) return 1;
    return 0;
  }
  function nightsOfText(v, bare) {
    const s = norm(v);
    const m = s.match(/(\d{1,2})\s*(ليال|ليله|ايام|يوم)/) || (bare && s.match(/^\s*(\d{1,2})\s*$/));
    if (m) return +m[1];
    if (/ليلتين|يومين/.test(s)) return 2;
    if (/ليله واحده|يوم واحد|(^|\s)ليله(\s|$)/.test(s)) return 1;
    return 0;
  }

  function parse(text, today) {
    const r = {}, loose = [];
    let waiting = "";
    const set = (f, v) => {
      v = v.trim();
      if (f === "phone") { v = phone(v); }
      else if (f === "national_id") { v = (v.replace(/\D/g, "").match(/^\d{10}$/) || [""])[0]; }
      else if (["total", "deposit", "paid", "security_deposit"].includes(f)) { v = amount(v); }
      else if (f === "unit") { const m = norm(v).match(/^\D*([12])(?!\d)/); v = unitOf(v) || (m ? +m[1] : /ثاني|اثنين/.test(norm(v)) ? 2 : /اول|واحد/.test(norm(v)) ? 1 : 0); }
      else if (f === "nights") { v = nightsOfText(v, true); }
      else if (f === "checkin" || f === "checkout") {
        const d = dates(v, today);
        if (f === "checkin" && d[1] && !r.checkout) r.checkout = d[1];
        if (f === "checkin" && !r.nights) { const n = nightsOfText(v); if (n) r.nights = n; }
        v = d[0] || "";
      }
      if (v !== "" && v !== 0 && (r[f] === undefined || r[f] === "")) r[f] = v;
      else if ((f === "deposit" || f === "paid") && v === 0 && r[f] === undefined) r[f] = 0;
    };
    clean(text).split(/\r?\n/).forEach((line) => {
      line = line.replace(/^\s*\[[^\]]*\d[^\]]*\]\s*[^:]*:\s*/, ""); // ترويسة نسخ واتساب
      const t = line.replace(/^[^\p{L}\p{N}+]+/u, "").trim();
      if (!t) return;
      const n = norm(t);
      const hit = ALL.find(([f, l]) => {
        if (!n.startsWith(l)) return false;
        const after = n.slice(l.length);
        if (/^\s*(\([^)]*\))?\s*[:=\/\-–؛]/.test(after)) return true;
        return l !== "اليوم" && l !== "id" && l !== "name" && l !== "العميل" && /^(\s|$)/.test(after);
      });
      if (hit) {
        const v = t.slice(hit[1].length).replace(/^\s*(\([^)]*\))?\s*[:=\/\-–؛]*\s*/, "");
        if (v) { set(hit[0], v); waiting = ""; if (hit[0] !== "unit" && hit[0] !== "notes" && !r.unit) { const u = unitOf(v); if (u) r.unit = u; } }
        else waiting = hit[0];
      } else if (waiting) { set(waiting, t); waiting = ""; }
      else loose.push(t);
    });
    // ما كُتب بدون عناوين
    loose.forEach((t) => {
      let s = t;
      (s.match(/\+?\d[\d ]{7,}\d/g) || []).forEach((x) => {
        const p = phone(x), d = x.replace(/\D/g, "");
        if (p) { if (!r.phone) r.phone = p; s = s.replace(x, " "); }
        else if (/^[12]\d{9}$/.test(d)) { if (!r.national_id) r.national_id = d; s = s.replace(x, " "); }
      });
      if (!r.unit) { const u = unitOf(s); if (u) r.unit = u; }
      if (!r.nights) { const k = nightsOfText(s); if (k) r.nights = k; }
      const m = norm(s).match(/(عربون|مدفوع|دفعت|حولت|تامين)?\D{0,8}(\d[\d,،٬.]*\s*(?:الف|الاف)?)\s*(?:ريال|ر\.?س|sar)/);
      if (m) { const f = !m[1] ? "total" : m[1] === "عربون" ? "deposit" : m[1] === "تامين" ? "security_deposit" : "paid"; if (r[f] === undefined) r[f] = amount(m[2]); }
      const d = dates(s, today);
      if (d.length && !r.checkin) { r.checkin = d[0]; if (d[1] && !r.checkout) r.checkout = d[1]; }
      if (!r.guest_name && !d.length && /^[\p{L} .']+$/u.test(s.trim())) {
        const w = s.trim().split(/\s+/);
        if (w.length >= 2 && w.length <= 5 && !/(^|\s)(ال)?(سلام|مرحبا|اهلا|حجز|احجز|ابغى|ابغا|ابي|اريد|كنف|شكرا|ليله|ليلتين|صباح|مساء|بيانات|عميل|تاكيد|ريال|سمحت|الله|يعطيك|متاح|ممكن)(\s|$)/.test(norm(s))) r.guest_name = s.trim();
      }
    });
    if (r.checkin && r.checkout) {
      const a = r.checkin.split("-"), b = r.checkout.split("-");
      const k = Math.round((new Date(b[0], b[1] - 1, b[2]) - new Date(a[0], a[1] - 1, a[2])) / 86400000);
      if (k > 0 && k <= 60) r.nights = k;
    }
    delete r.checkout;
    if (r.nights > 60) delete r.nights;
    return r;
  }
  return { parse };
})();
if (typeof module !== "undefined") module.exports = KnfParse;
