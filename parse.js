"use strict";
/* قراءة رسالة العميل (واتساب) وتحويلها لبيانات حجز. تعمل داخل الجهاز ولا ترسل الرسالة لأي جهة. */
const MSG_TEMPLATE = "لإتمام الحجز فضلًا عبّئ البيانات التالية:\nالاسم: \nالجوال: \nرقم الهوية: \nالوحدة (كنف 1 أو كنف 2): \nتاريخ الدخول: \nعدد الليالي: 1\nالمبلغ: ";

const KnfParse = (function () {
  const MONTHS = { "يناير": 1, "فبراير": 2, "مارس": 3, "ابريل": 4, "مايو": 5, "يونيو": 6, "يونيه": 6, "يوليو": 7, "يوليه": 7, "اغسطس": 8, "سبتمبر": 9, "اكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12,
    "كانون الثاني": 1, "شباط": 2, "اذار": 3, "نيسان": 4, "ايار": 5, "حزيران": 6, "تموز": 7, "ايلول": 9, "تشرين الاول": 10, "تشرين الثاني": 11, "كانون الاول": 12,
    "january": 1, "february": 2, "march": 3, "april": 4, "june": 6, "july": 7, "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6, "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12 };
  const SPELL = Object.keys(MONTHS).slice(0, 14);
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

  // كنف 1، كنف: 1، كنف رقم (2)، الوحدة 2، كنف الثاني… وليس «كنف 2/3» أو «كنف 2 فبراير» لأنها تواريخ
  const UNIT = new RegExp("(?<!\\p{L})(?:[وبل]|ال|بال|لل|وال)?(?:كنف|knf|kana?f|وحده|قسم|استراحه|شاليه|منتجع|unit)(?:[\\s:=\\-#().\\/،,]|(?:ال)?(?:رقم|وحده|قسم)(?!\\p{L}))*" +
    "([12](?!\\d|\\s*\\/\\s*\\d|\\.\\d|-\\d{1,2}-\\d|\\s*(?:ليالي|ايام|الف|" + Object.keys(MONTHS).concat(Object.keys(HIJRI)).join("|") + "))|(?:الاول[هىي]?|اول|واحده?|one|الثاني[هة]?|ثاني|اثنين|ثنين|اتنين|two)(?!\\p{L}))", "gu");
  const digits = (s) => s.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
  const clean = (s) => digits(String(s)).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u0640\u064b-\u0652*_~]/g, "").replace(/\u00a0/g, " ").replace(/[\u06cc\u0649](?=[\p{L}])/gu, "ي").replace(/\u06a9/g, "ك");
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
  function distance(a, b) {
    let p = Array.from({ length: b.length + 1 }, (x, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = c;
    }
    return p[b.length];
  }
  // «13 فبرير» و«13 فبرائر»: أقرب اسم شهر إذا كان الفرق بسيطًا وما يحتمل غيره
  function fixMonths(s) {
    return s.replace(/(\d{1,2}\s*[-\/]?\s*(?:من\s*)?(?:شهر\s*)?)(\p{L}{4,8})/gu, (x, a, w) => {
      if (MONTHS[w] || HIJRI[w]) return x;
      const near = SPELL.map((k) => [distance(w, k), k]).sort((p, q) => p[0] - q[0]);
      const ok = near[0][0] <= (near[0][1].length >= 6 ? 2 : 1) && w[0] === near[0][1][0] &&
        !(near[1][0] === near[0][0] && MONTHS[near[1][1]] !== MONTHS[near[0][1]]);
      return ok ? a + near[0][1] : x;
    });
  }
  /* field: النص قيمة خانة تاريخ. النتيجة فيها weak إذا كانت من اسم اليوم أو «بكرة» فقط، فيغلبها أي تاريخ صريح */
  function dates(text, today, field) {
    const s = fixMonths(norm(clean(text)).replace(/\\/g, "/").replace(UNIT, (x) => " ".repeat(x.length))), out = [];
    let weak = false;
    const add = (i, v) => { if (v) out.push([i, v]); };
    const dm = (d, m) => (m > 12 && d <= 12 ? soon(d, m, today) : soon(m, d, today)); // 2/13 تعني 13 فبراير
    let rest = s.replace(/(\d{4})\s*[-\/.]\s*(\d{1,2})\s*[-\/.]\s*(\d{1,2})/g, (x, y, m, d, i) => {
      add(i, +y < 1700 ? fromHijri(+d, +m, +y, today) : iso(+y, +m, +d)); return " ".repeat(x.length);
    });
    rest = rest.replace(/(\d{1,2})\s*[-\/.]\s*(\d{1,2})\s*[-\/.]\s*(\d{4}|\d{2})(?!\d)/g, (x, d, m, y, i) => {
      y = +y < 100 ? 2000 + +y : +y;
      if (+m > 12 && +d <= 12) { const k = d; d = m; m = k; }
      add(i, y < 1700 ? fromHijri(+d, +m, y, today) : iso(y, +m, +d)); return " ".repeat(x.length);
    });
    const named = (map, fn) => {
      const keys = Object.keys(map).sort((a, b) => b.length - a.length).join("|");
      // «من 13 إلى 15 فبراير» و«13 و 14 فبراير»: اليوم الأول هو الدخول
      rest = rest.replace(new RegExp("(^|[^\\d\\/])(\\d{1,2})\\s*(الى|الي|حتى|حتي|لين|-|و)\\s*(\\d{1,2})\\s*(?:من\\s*)?(?:شهر\\s*)?(" + keys + ")(?:\\s*(1[34]\\d{2}|20\\d{2})(?!\\d))?", "g"), (x, p, d, sep, e, m, y, i) => {
        if (+d >= +e) return x;
        const from = fn(+d, map[m], y ? +y : 0);
        if (!from) return x;
        add(i, from); add(i + 1, plus(from, +e - +d + (sep === "و" ? 1 : 0))); return " ".repeat(x.length);
      });
      rest = rest.replace(new RegExp("(\\d{1,2})\\s*[-\\/]?\\s*(?:من\\s*)?(?:شهر\\s*)?(" + keys + ")(?:\\s*[-\\/,،]?\\s*(1[34]\\d{2}|20\\d{2})(?!\\d))?", "g"), (x, d, m, y, i) => {
        add(i, fn(+d, map[m], y ? +y : 0)); return " ".repeat(x.length);
      });
    };
    const greg = (d, m, y) => y >= 2000 ? iso(y, m, d) : soon(m, d, today);
    named(MONTHS, greg);
    named(HIJRI, (d, m, y) => fromHijri(d, m, y, today));
    rest = rest.replace(/(\d{1,2})\s*(?:من\s*)?شهر\s*(\d{1,2})(?!\d)/g, (x, d, m, i) => { add(i, +m <= 12 ? soon(+m, +d, today) : ""); return " ".repeat(x.length); });
    rest = rest.replace(new RegExp("(" + Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|") + ")\\s*(\\d{1,2})(?!\\d)(?!\\s*(?:ليال|ليله|ايام|يوم|الف|ريال|ص|م|:))(?:[\\s,،]*(20\\d{2})(?!\\d))?", "g"), (x, m, d, y, i) => {
      add(i, greg(+d, MONTHS[m], y ? +y : 0)); return " ".repeat(x.length);
    });
    rest = rest.replace(/(^|[^\d])(\d{1,2})\s*[-\/]\s*(\d{1,2})(?!\d)/g, (x, p, d, m, i) => { add(i, dm(+d, +m)); return " ".repeat(x.length); });
    if (field && !out.length) rest = rest.replace(/(^|[^\d.])(\d{1,2})\.(\d{1,2})(?![\d.])/g, (x, p, d, m, i) => { add(i, dm(+d, +m)); return " ".repeat(x.length); });
    if (!out.length) {
      weak = true;
      if (/بعد (بكره|بكرا|غد)/.test(rest)) add(0, plus(today, 2));
      else if (/بكره|بكرا|(^|\s)غدا/.test(rest)) add(0, plus(today, 1));
      else {
        const p = today.split("-").map(Number), now = new Date(p[0], p[1] - 1, p[2]).getDay();
        Object.keys(DAYS).some((k) => {
          if (!rest.includes(k)) return false;
          // «السبت 13» بدون شهر: أقرب يوم 13 يصادف السبت
          const n = field && rest.match(/(^|[^\d:])(\d{1,2})(?![\d:])(?!\s*(?:ليال|ليله|ايام|يوم|ص|م(?!\p{L})))/u);
          if (n && !/ساعه/.test(rest)) {
            for (let i = (DAYS[k] - now + 7) % 7; i < 370; i += 7) { const v = plus(today, i); if (+v.slice(8) === +n[2]) { add(0, v); weak = false; break; } }
          } else add(0, plus(today, (DAYS[k] - now + 7) % 7));
          return true;
        });
        if (!out.length && /(^|\s)اليوم/.test(rest)) add(0, today);
      }
    }
    const list = out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    list.weak = weak;
    return list;
  }
  const GULF = /^(?:(?:965|968|973|974)\d{8}|9715\d{8})$/; // الكويت وعمان والبحرين وقطر والإمارات
  function phone(v) {
    let d = v.replace(/\D/g, "").replace(/^00/, "");
    if (/^9665\d{8}$/.test(d)) d = "0" + d.slice(3);
    if (/^96605\d{8}$/.test(d)) d = d.slice(3);
    if (/^5\d{8}$/.test(d)) d = "0" + d;
    return /^05\d{8}$/.test(d) || GULF.test(d) ? d : "";
  }
  /* ---- المبالغ ---- كل رقم يأخذ معناه من الكلمات التي قبله، أينما كانت في السطر */
  const HUNDREDS = { "ميه": 100, "مئه": 100, "مائه": 100, "ميتين": 200, "مئتين": 200, "ثلاثم": 300, "اربعم": 400, "خمسم": 500, "ستم": 600, "سبعم": 700, "ثمانم": 800, "ثمنم": 800, "تسعم": 900 };
  const ONES = { "ثلاث": 3, "اربع": 4, "خمس": 5, "ست": 6, "سبع": 7, "ثمان": 8, "تسع": 9, "عشر": 10 };
  const H = "(?:ثلاث|اربع|خمس|ست|سبع|ثمان|ثمن|تسع)(?:ميه|مئه|مائه)|ميتين|مئتين|ميه|مئه|مائه";
  const hundred = (w) => HUNDREDS[w] || HUNDREDS[Object.keys(HUNDREDS).find((k) => k.endsWith("م") && w.startsWith(k))] || 0;
  function wordsToNumber(s) { // ألف وخمسمية، ألفين، ثلاثة آلاف ونص
    return s.replace(/(\d+(?:\.\d+)?)\s*(?:الف|الاف)/g, (x, n) => String(Number(n) * 1000))
      .replace(new RegExp("(^|[\\s:])ب?(?:(ثلاث|اربع|خمس|ست|سبع|ثمان|تسع|عشر)[هي]?\\s+الاف|(الفين)|(الف))(?:\\s+و\\s*(" + H + "|نص))?(?=\\s|$)", "g"),
      (x, a, n, two, one, rest) => a + ((n ? ONES[n] : two ? 2 : 1) * 1000 + (rest === "نص" ? 500 : rest ? hundred(rest) : 0)))
      .replace(new RegExp("(^|[\\s:])ب?(" + H + ")(?=\\s*ريال)", "g"), (x, a, h) => a + hundred(h));
  }
  // الأولوية بالترتيب: «مبلغ العربون» عربون، و«المبلغ المدفوع» مدفوع
  const MONEY = [
    ["", /متبقي|باقي/], ["deposit", /عربون/], ["security_deposit", /تامين/],
    ["paid", /مدفوع|(^|\s)و?(دفع|حول)|تحويل|محول|واصل/],
    ["total", /مبلغ|اجمالي|مجموع|قيمه|سعر|ايجار|حساب|تكلفه|(^|\s)ب\s*$/]
  ];
  const kindOf = (s) => (MONEY.find((m) => m[1].test(s)) || [null])[0];
  const CUR = /^\s*(?:ريال|ر\s?\.?\s?س|ر(?![\p{L}])|sar|sr|\ufdfc|\u20c1)/u;
  function money(text) {
    const r = {};
    let carry = "";
    clean(text).split(/\r?\n/).forEach((line) => {
      let s = wordsToNumber(norm(line))
        .replace(/^\s*\[[^\]]*\d[^\]]*\]\s*[^:]*:\s*/, "")
        .replace(/\d{1,4}\s*[-\/]\s*\d{1,2}(?:\s*[-\/]\s*\d{1,4})?|\d{1,2}\.\d{1,2}\.\d{2,4}/g, " ")
        .replace(/كنف\s*(?:رقم\s*)?\d/g, " ")
        .replace(/\+?\d[\d ]{7,}\d/g, " ");
      const re = /(\d+(?:[,،٬.]\d{3})+(?!\d)|\d+(?:\.\d+)?)\s*(الف|الاف)?/g;
      let m, from = 0, last = null, any = false;
      while ((m = re.exec(s))) {
        const v = Number(/[,،٬.]\d{3}$/.test(m[1]) ? m[1].replace(/[,،٬.]/g, "") : m[1]) * (m[2] ? 1000 : 1);
        if ((v < 50 && v !== 0) || v >= 1000000) continue; // أيام وساعات وأعداد، أو رقم حساب
        any = true;
        const before = s.slice(from, m.index), after = s.slice(m.index + m[0].length);
        let kind = kindOf(before);
        if (kind === null && carry && !before.replace(/[^\p{L}]/gu, "")) kind = kindOf(carry);
        if (kind === null && last === "paid" && /(^|\s)من\s*$/.test(before)) kind = "total";
        if (kind === null) {
          const next = after.replace(CUR, "").match(/^\s*(\p{L}+)/u);
          const k = next ? kindOf(next[1]) : null;
          const alone = !s.replace(m[0], "").replace(/[^\p{L}\d]/gu, "");
          const year = (v >= 1440 && v <= 1460) || (v >= 2024 && v <= 2040);
          if (k && k !== "total") kind = k;
          else if (CUR.test(after) || (alone && v >= 200 && !year)) kind = "total";
        }
        if (kind && r[kind] === undefined && !(kind === "total" && v === 0)) r[kind] = v;
        last = kind; from = m.index + m[0].length;
      }
      if (s.trim()) carry = any ? "" : s;
    });
    return r;
  }
  function unitOf(v) { // لو ذُكرت الوحدتان معًا لا نختار نيابة عنه
    const found = new Set();
    norm(v).replace(UNIT, (x, n) => { found.add(/^(1|الاول|اول|واحد|one)/.test(n) ? 1 : 2); return x; });
    return found.size === 1 ? [...found][0] : found.size ? -1 : 0;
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
    let waiting = "", rank = -1, otherId = "";
    // التاريخ الصريح يغلب اسم اليوم، و«تاريخ الدخول» يغلب «تاريخ الحجز»
    const setCheckin = (d, k) => {
      if (!d.length) return;
      if (d.weak) k = 0;
      if (k <= rank) return;
      if (d[1] || rank >= 0 && r.fromRange) { if (d[1]) r.checkout = d[1]; else delete r.checkout; r.fromRange = !!d[1]; }
      rank = k; r.checkin = d[0];
    };
    const set = (f, v, label) => {
      v = v.trim();
      if (f === "phone") { v = phone(v) || phone((v.match(/\+?\d[\d -]{7,}\d/) || [""])[0]); }
      else if (f === "national_id") { v = (v.match(/\d{10,}/) || [v.replace(/\D/g, "")])[0]; if (v.length !== 10) { if (v.length >= 8 && v.length <= 15) otherId = otherId || v; v = ""; } }
      else if (["total", "deposit", "paid", "security_deposit"].includes(f)) return; // تتولاها money
      else if (f === "unit") { const m = norm(v).match(/^\D*([12])(?!\d)/); const u = unitOf(v); if (u < 0) return; v = u || (m ? +m[1] : /ثاني|اثنين/.test(norm(v)) ? 2 : /اول|واحد/.test(norm(v)) ? 1 : 0); }
      else if (f === "nights") { v = nightsOfText(v, true); }
      else if (f === "checkin" || f === "checkout") {
        const d = dates(v, today, true);
        if (f === "checkin") {
          if (!r.nights) { const n = nightsOfText(v); if (n) r.nights = n; }
          setCheckin(d, /دخول/.test(label) ? 3 : 2);
          return;
        }
        if (d.weak) return; // «الخروج الأحد» بدون تاريخ: نعتمد عدد الليالي
        v = d[0] || "";
        if (v && r.fromRange) { r.checkout = v; r.fromRange = false; }
      }
      if (v !== "" && v !== 0 && (r[f] === undefined || r[f] === "")) r[f] = v;
    };
    const INNER = /([\s،,\-|])((?:رقم )?(?:الجوال|الهوي[هة])|الاسم|تاريخ (?:الدخول|الخروج)|الخروج|عدد الليالي|(?:[إا]جمالي )?المبلغ|ال[إا]جمالي|العربون|السعر|الوحد[هة])(?=[\s:\/=])/g;
    clean(text).replace(/((?:كنف|knf)[^\S\n]*(?:رقم)?[^\S\n]*[:=\-]*)[^\S\n]*\r?\n\s*([12])[^\S\n]*(?=\r?\n|$)/gi, "$1 $2").replace(INNER, (x, a, l, i, all) => /(رقم|اسم|مبلغ|قيم[هة]|سعر|[إا]جمالي)\s*$/.test(all.slice(0, i + 1)) ? x : "\n" + l).split(/\r?\n/).forEach((line) => {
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
        if (v) { set(hit[0], v, hit[1]); waiting = ""; if (hit[0] !== "unit" && hit[0] !== "notes" && !r.unit) { const u = unitOf(v); if (u > 0) r.unit = u; } }
        else waiting = hit;
      } else if (waiting) { set(waiting[0], t, waiting[1]); waiting = ""; }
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
      if (!r.unit) { const u = unitOf(s); if (u > 0) r.unit = u; }
      if (!r.nights) { const k = nightsOfText(s); if (k) r.nights = k; }
      const d = dates(s, today);
      setCheckin(d, 1);
      if (!r.guest_name && !d.length && /^[\p{L} .']+$/u.test(s.trim())) {
        const w = s.trim().split(/\s+/);
        if (w.length >= 2 && w.length <= 5 && !/(^|\s)(ال)?(سلام|مرحبا|اهلا|حجز|احجز|ابغى|ابغا|ابي|اريد|كنف|شكرا|ليله|ليلتين|صباح|مساء|بيانات|عميل|تاكيد|ريال|سمحت|الله|يعطيك|متاح|ممكن)(\s|$)/.test(norm(s))) r.guest_name = s.trim();
      }
    });
    Object.assign(r, money(text));
    if (r.checkin && r.checkout) {
      const a = r.checkin.split("-"), b = r.checkout.split("-");
      const k = Math.round((new Date(b[0], b[1] - 1, b[2]) - new Date(a[0], a[1] - 1, a[2])) / 86400000);
      if (k > 0 && k <= 60) r.nights = k;
    }
    // هوية الخليج ليست 10 أرقام: نقبلها إذا الجوال أو الجنسية غير سعودي
    if (!r.national_id && otherId && (GULF.test(r.phone || "") || (r.nationality && !/سعودي/.test(r.nationality)))) r.national_id = otherId;
    delete r.checkout; delete r.fromRange;
    if (r.nights > 60) delete r.nights;
    return r;
  }
  return { parse };
})();
if (typeof module !== "undefined") module.exports = KnfParse;
