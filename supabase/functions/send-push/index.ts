// يرسل إشعارات التطبيق (Web Push). تستدعيه قاعدة البيانات فقط بمفتاح محفوظ فيها.
// مفتاح الإشعارات يُنشأ هنا أول مرة ويُحفظ في جدول مقفل، ولا يظهر لأحد.
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = "https://yzn751.github.io/KNF/";
const HOSTS = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
const te = new TextEncoder();

export const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
function join(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
}
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
// تشفير المحتوى حسب RFC 8291: لا يقرؤه إلا جهاز المستلم
export async function encrypt(text: string, p256dh: string, auth: string, pair?: CryptoKeyPair, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const ec = { name: "ECDH", namedCurve: "P-256" };
  const eph = pair || await crypto.subtle.generateKey(ec, true, ["deriveBits"]) as CryptoKeyPair;
  const mine = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const theirs = unb64u(p256dh);
  const pub = await crypto.subtle.importKey("raw", theirs, ec, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, eph.privateKey, 256));
  const ikm = await hkdf(unb64u(auth), shared, join(te.encode("WebPush: info\0"), theirs, mine), 32);
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, join(te.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}
export async function vapidHeader(endpoint: string, vapid: { public: string; private: JsonWebKey }) {
  const head = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE })));
  const key = await crypto.subtle.importKey("jwk", vapid.private, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(head + "." + claims));
  return "vapid t=" + head + "." + claims + "." + b64u(sig) + ", k=" + vapid.public;
}
async function newVapid() {
  const p = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey("jwk", p.privateKey);
  return { public: b64u(await crypto.subtle.exportKey("raw", p.publicKey)), private: { kty, crv, x, y, d } };
}
async function rpc(name: string, body: unknown) {
  const res = await fetch(URL_ + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(name + " " + res.status);
  return text ? JSON.parse(text) : null;
}
function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply(405, { message: "not allowed" });
  const key = req.headers.get("x-push-key") || "";
  if (key.length < 40 || key.length > 200) return reply(401, { message: "unauthorized" });
  try {
    let work = await rpc("push_claim", { p_key: key });
    if (!work) return reply(401, { message: "unauthorized" });
    if (!work.vapid) {
      await rpc("push_set_vapid", { p_key: key, p_vapid: await newVapid() });
      work = await rpc("push_claim", { p_key: key });
    }
    let sent = 0, failed = 0;
    const tasks: Promise<void>[] = [];
    for (const job of work.jobs) {
      for (const s of work.subs) {
        if (job.endpoint ? job.endpoint !== s.endpoint : (job.skip_user === s.user_id || !s.kinds.includes(job.kind))) continue;
        if (!HOSTS.test(s.endpoint)) continue;
        tasks.push((async () => {
          try {
            const body = await encrypt(JSON.stringify({ title: job.title, body: job.body, id: job.booking_id, tag: job.kind + "-" + job.id }), s.p256dh, s.auth);
            const res = await fetch(s.endpoint, {
              method: "POST",
              headers: { Authorization: await vapidHeader(s.endpoint, work.vapid), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "43200", Urgency: "high" },
              body, signal: AbortSignal.timeout(15000), redirect: "error",
            });
            await res.body?.cancel();
            if (res.ok) sent++;
            else {
              failed++;
              console.error("push " + res.status + " " + new URL(s.endpoint).host);
              if (res.status === 404 || res.status === 410) await rpc("push_drop", { p_endpoint: s.endpoint }); // الجهاز ألغى الإشعارات
            }
          } catch (e) { failed++; console.error("push " + (e as Error).name); }
        })());
      }
    }
    await Promise.all(tasks);
    return reply(200, { jobs: work.jobs.length, sent, failed });
  } catch (e) {
    console.error(String(e));
    return reply(500, { message: "error" });
  }
});
