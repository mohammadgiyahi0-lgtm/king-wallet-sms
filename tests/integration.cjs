// تست یکپارچه‌ی سرور روی «دیتابیس شبیه‌سازی‌شده در حافظه» (Postgres واقعی نیست!)
// کد واقعی index.ts را اجرا می‌کند و جریان‌های اصلی را از طریق همان router می‌سنجد.
// اجرا:  npm i typescript   سپس   node tests/integration.cjs
const fs = require("fs"), path = require("path"), ts = require("typescript");
const SRV = path.join(__dirname, "../supabase/functions/king-sms-server");
const co = { compilerOptions: { module: "CommonJS", target: "ES2022" } };
const load = (f) => { const m = { exports: {} }; new Function("require", "exports", "module", "Deno", ts.transpileModule(fs.readFileSync(path.join(SRV, f), "utf8"), co).outputText)(req, m.exports, m, DenoStub); return m.exports; };

// ---------------- DB شبیه‌ساز ----------------
const T = { shop_channels: [], shops: [{ id: "shop-1", name: "default", is_active: true, created_at: "2026-01-01" }], allowed_users: [{ telegram_id: 1, role: "owner", shop_id: null, feed_muted: false }, { telegram_id: 2, role: "shop_admin", shop_id: null, feed_muted: true }, { telegram_id: 3, role: "viewer", shop_id: null, feed_muted: false }],
  staff: [{ user_id: "u-owner", role: "owner", shop_id: null }, { user_id: "u-op", role: "operator", shop_id: null }, { user_id: "u-sa", role: "shop_admin", shop_id: null }],
  settings: [], allowed_senders: [], devices: [], pairing_codes: [], orders: [], sms_messages: [], card_balances: [], audit_log: [], sender_candidates: [], order_events: [], staff_mfa: [], panel_admins: [] };
const USERS = { "owner-jwt": { id: "u-owner", email: "owner@x.ir" }, "op-jwt": { id: "u-op", email: "op@x.ir" }, "sa-jwt": { id: "u-sa", email: "sa@x.ir" } };
const iso = () => new Date().toISOString();
const UNIQ = { devices: [["token_hash"]], sms_messages: [["idempotency_key"]], pairing_codes: [["code_hash"]], allowed_senders: [["sender"]], shops: [["name"]], panel_admins: [["phone"]] };
const PK = { settings: ["key"], card_balances: ["shop_id", "card_last4"], sender_candidates: ["sender"], staff_mfa: ["user_id"] };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
class Q {
  constructor(t) { this.t = t; this.op = "select"; this.f = []; this.sel = true; this.mode = null; this.ord = null; this.lim = null; this.head = false; this.opts = {}; }
  select(c, o = {}) { this.sel = true; this.head = !!o.head; this.count = o.count; return this; }
  insert(r) { this.op = "insert"; this.p = r; this.sel = false; return this; }
  update(p) { this.op = "update"; this.p = p; this.sel = false; return this; }
  upsert(r) { this.op = "upsert"; this.p = r; this.sel = false; return this; }
  delete() { this.op = "delete"; this.sel = false; return this; }
  eq(c, v) { this.f.push((r) => r[c] === v); return this; } neq(c, v) { this.f.push((r) => r[c] !== v); return this; }
  gt(c, v) { this.f.push((r) => r[c] != null && cmp(r[c], v) > 0); return this; } gte(c, v) { this.f.push((r) => r[c] != null && cmp(r[c], v) >= 0); return this; }
  lt(c, v) { this.f.push((r) => r[c] != null && cmp(r[c], v) < 0); return this; } lte(c, v) { this.f.push((r) => r[c] != null && cmp(r[c], v) <= 0); return this; }
  is(c, v) { this.f.push((r) => (r[c] ?? null) === v); return this; } in(c, a) { this.f.push((r) => a.includes(r[c])); return this; }
  or(s) { const ps = s.split(",").map((x) => x.split(".")); this.f.push((r) => ps.some(([c, o, v]) => (o === "is" ? (r[c] ?? null) === null : String(r[c]) === v))); return this; }
  order(c, o = {}) { this.ord = [c, o.ascending !== false]; return this; } range(a, b) { this.rng = [a, b]; return this; } limit(n) { this.lim = n; return this; }
  single() { this.mode = "single"; return this; } maybeSingle() { this.mode = "maybe"; return this; }
  then(res, rej) { try { res(this.run()); } catch (e) { rej ? rej(e) : res({ data: null, error: { message: String(e) } }); } }
  run() {
    const rows = T[this.t], m = (r) => this.f.every((f) => f(r)); let data = null, error = null;
    if (this.op === "insert") {
      const r = { id: crypto.randomUUID(), created_at: iso(), ...this.p };
      for (const k of (UNIQ[this.t] ?? [])) if (rows.some((x) => k.every((c) => x[c] === r[c]))) return { data: null, error: { code: "23505", message: "duplicate" } };
      if (this.t === "orders") {
        if (r.ref && rows.some((x) => x.shop_id === r.shop_id && x.ref === r.ref)) return { data: null, error: { code: "23505", message: "dup ref" } };
        r.status ??= "pending";
      }
      if (this.t === "allowed_senders" && rows.length >= (T.settings.find((x) => x.key === "max_senders")?.value ?? 50)) return { data: null, error: { message: "max_senders_reached" } };
      if (this.t === "devices") Object.assign(r, { is_active: true, revoked_at: null, queue_size: 0, offline_notified: false, registered_at: iso() }, this.p);
      if (this.t === "sms_messages") { r.status ??= "received"; r.server_received_at = iso(); }
      if (this.t === "pairing_codes") r.used_at ??= null;
      if (this.t === "shops") r.is_active ??= true;
      if (this.t === "panel_admins") { r.is_active ??= true; r.failed_count ??= 0; r.locked_until ??= null; r.last_login_at ??= null; }
      r.short_id = r.id.slice(0, 8); rows.push(r); data = [r];
    } else if (this.op === "update") {
      const tg = rows.filter(m); tg.forEach((x) => Object.assign(x, this.p)); data = tg.map((x) => ({ ...x }));
    } else if (this.op === "upsert") {
      const k = PK[this.t]; const ex = rows.find((x) => k.every((c) => x[c] === this.p[c])); if (ex) Object.assign(ex, this.p); else rows.push({ ...(this.t === "sender_candidates" ? { dismissed: false } : {}), ...this.p }); data = [this.p];
    } else if (this.op === "delete") { T[this.t] = rows.filter((x) => !m(x)); data = []; }
    else {
      data = rows.filter(m).map((x) => ({ ...x }));
      if (this.ord) data.sort((a, b) => (cmp(a[this.ord[0]], b[this.ord[0]]) * (this.ord[1] ? 1 : -1)));
      if (this.rng) data = data.slice(this.rng[0], this.rng[1] + 1);
      if (this.lim != null) data = data.slice(0, this.lim);
      if (this.head) return { data: null, count: data.length, error: null };
    }
    if (!this.sel && this.op !== "select") { data = null; }
    if (this.mode && data) { if (this.mode === "single" && !data.length) return { data: null, error: { code: "PGRST116", message: "no rows" } }; data = data[0] ?? null; }
    return { data, error };
  }
}
const db = {
  from: (t) => new Q(t),
  rpc: async (fn, a) => {
    if (fn === "rate_hit") { RL[a.p_key] = (RL[a.p_key] ?? 0) + 1; return { data: RL[a.p_key] > a.p_max, error: null }; }
    if (fn === "purge_old_data") { PURGE.push(a); return { data: { sms: 0, audit: 0 }, error: null }; }
    if (fn !== "confirm_order") return { data: null, error: { message: "unknown" } };
    if (T.orders.some((o) => o.confirmed_sms_id === a.p_sms)) return { data: null, error: { message: "unique" } };
    const o = T.orders.find((x) => x.id === a.p_order && x.status === "pending"); if (!o) return { data: false, error: null };
    Object.assign(o, { status: "confirmed", confirmed_at: iso(), confirmed_sms_id: a.p_sms }); return { data: true, error: null }; },
  auth: { signInWithPassword: async ({ email, password }) => { const u = Object.values(USERS).find((x) => x.email === email); return u && password === "good-pass" ? { data: { user: { id: u.id } }, error: null } : { data: { user: null }, error: { message: "invalid" } }; },
    getUser: async (t) => (USERS[t] ? { data: { user: USERS[t] } } : { data: { user: null } }),
    admin: { listUsers: async () => ({ data: { users: Object.values(USERS) } }), createUser: async ({ email }) => ({ data: { user: { id: "u-" + email } }, error: null }), deleteUser: async () => ({}) } },
};
const notes = [], RL = {}, PURGE = [];
const ENV = { SUPABASE_URL: "http://x", SUPABASE_SERVICE_ROLE_KEY: "k", BOT_TOKEN: "t", TELEGRAM_WEBHOOK_SECRET: "tg", CRON_SECRET: "cron", ORDERS_API_KEY: "okey",
  SUPABASE_ANON_KEY: "anon", DATA_KEY: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64") };
let handler; const DenoStub = { env: { get: (k) => ENV[k] }, serve: (h) => { handler = h; }, test() {} };
const HND = { cmds: {}, cbs: [] };
const docs = []; class InputFile { constructor(d, n) { this.d = d; this.n = n; } }
class Bot { constructor() { this.api = { sendMessage: async (id, text, other) => notes.push({ id, text, other }), sendDocument: async (id, file, other) => docs.push({ id, name: file.n, content: Buffer.from(file.d).toString("utf8"), other }) }; } command(n, f) { HND.cmds[n] = f; } callbackQuery(re, f) { HND.cbs.push([re, f]); } use() {} catch() {} init() { return Promise.resolve(); } }
const mods = { "npm:@supabase/supabase-js@2.45.4": { createClient: () => db }, "npm:grammy@1.30.0": { Bot, InputFile, webhookCallback: () => async () => new Response("ok") } };
const MODS = {}; // ماژول‌های محلی (همان فایل‌هایی که Deno import می‌کند)
function req(n) { if (mods[n]) return mods[n]; if (n.startsWith("./") && n.endsWith(".ts")) return (MODS[n] ??= load(n.slice(2))); throw new Error("unexpected import " + n); }
load("index.ts"); const WH = req("./webhook.ts"), TOTP = req("./totp.ts");

// ---------------- ابزار تست ----------------
const BASE = "https://x/functions/v1/king-sms-server"; let pass = 0, fail = 0;
const call = async (method, p, { body, token, headers = {} } = {}) => { const r = await handler(new Request(BASE + p, { method, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })); let j = null, t = ""; try { t = await r.text(); j = JSON.parse(t); } catch {} return { s: r.status, j, t, h: r.headers }; };
const ok = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) { pass++; console.log("PASS ", name); } else { fail++; console.log("FAIL ", name, "— got", g, "want", w); } };
const STEP = {}; // توکن Step-up هر کاربر (رمز: good-pass)
const resetRl = () => { for (const k of Object.keys(RL)) if (k.startsWith("stepup:")) delete RL[k]; };
const stepToken = async (jwt, extra = {}) => { const r = await call("POST", "/admin/stepup", { token: jwt, body: { password: "good-pass", ...extra } }); return r.j?.token; };
const admin = async (m, p, b, t = "owner-jwt", noStep = false) => call(m, "/admin" + p, { body: b, token: t, headers: noStep ? {} : { "x-stepup": (STEP[t] ??= await stepToken(t)) ?? "" } });
const order = (amount, extra = {}) => call("POST", "/orders", { body: { shop_id: "shop-1", amount, ref: "r-" + Math.random(), ...extra }, headers: { "x-api-key": "okey" } });
const sms = (tok, body, extra = {}) => call("POST", "/sms", { token: tok, body: { sender: "BANKNAME", body: body + " #" + Math.floor(Math.random() * 1e6), received_at: iso(), ...extra } });
const setSetting = (key, value) => T.settings.push({ key, value }) && 0;

(async () => {
  // --- مدیریت: فرستنده، نقش‌ها
  ok("admin/me owner", (await admin("GET", "/me")).j.role, "owner");
  ok("بدون JWT → 401", (await call("GET", "/admin/me")).s, 401);
  ok("افزودن فرستنده", (await admin("POST", "/senders", { sender: "bankname" })).j.ok, true);
  await admin("POST", "/settings", { key: "max_senders", value: 5 });
  for (const s of ["B2", "B3", "B4", "B5"]) await admin("POST", "/senders", { sender: s });
  ok("سقف فرستنده (max_senders=5): ششمی رد می‌شود", (await admin("POST", "/senders", { sender: "B6" })).j.error, "max_senders_reached");
  await admin("POST", "/settings", { key: "max_senders", value: 50 });
  ok("با سقف ۵۰ ششمی پذیرفته می‌شود", (await admin("POST", "/senders", { sender: "B6", label: "بانک تست" })).j.ok, true);
  ok("اپراتور نمی‌تواند فرستنده اضافه کند", (await admin("POST", "/senders", { sender: "X" }, "op-jwt")).s, 403);

  // --- جفت‌سازی
  const code = (await admin("POST", "/newcode", {})).j.code;
  const pr = await call("POST", "/pair", { body: { code, name: "gooshi", platform: "android" } });
  const TOK = pr.j.token; ok("جفت‌سازی موفق", !!TOK, true);
  ok("کد یک‌بارمصرف دوباره رد می‌شود", (await call("POST", "/pair", { body: { code, name: "x", platform: "android" } })).s, 403);
  const code2 = (await admin("POST", "/newcode", {})).j.code;
  const TOK2 = (await call("POST", "/pair", { body: { code: code2, name: "modem", platform: "windows" } })).j.token;

  // --- احراز هویت دستگاه
  ok("sms بدون توکن → 401", (await call("POST", "/sms", { body: {} })).s, 401);
  ok("فرستنده غیرمجاز → 403", (await call("POST", "/sms", { token: TOK, body: { sender: "FRIEND", body: "سلام" } })).s, 403);
  ok("config", (await call("GET", "/config", { token: TOK })).j.allowed_senders.length, 6);

  // --- تطبیق (بدون کنترل مانده)
  setSetting("require_balance_check", false);
  await order(1234000);
  ok("تطبیق صحیح → confirmed", (await sms(TOK, "واریز 1,234,000 ریال")).j.status, "confirmed");
  ok("بدون سفارش → unmatched", (await sms(TOK, "واریز 777,000 ریال")).j.match_result, "unmatched");
  await order(555000); await order(555000);
  ok("چند سفارش هم‌مبلغ → ambiguous", (await sms(TOK, "واریز 555,000 ریال")).j.match_result, "ambiguous_orders");
  await order(666000, { card_last4: "1111" });
  ok("کارت نامنطبق", (await sms(TOK, "واریز 666,000 ریال کارت ****2222")).j.match_result, "card_mismatch");
  const oc = (await order(888000)).j.order.id; await call("POST", "/orders/cancel", { body: { order_id: oc }, headers: { "x-api-key": "okey" } });
  ok("سفارش لغوشده", (await sms(TOK, "واریز 888,000 ریال")).j.match_result, "order_cancelled");
  ok("برداشت → recorded", (await sms(TOK, "برداشت 100,000 ریال")).j.status, "recorded");

  // --- تکراری‌ها
  const body = "واریز 321,000 ریال یکتا", t = iso();
  const a = await call("POST", "/sms", { token: TOK, body: { sender: "BANKNAME", body, received_at: t, client_id: "c1" } });
  const b = await call("POST", "/sms", { token: TOK, body: { sender: "BANKNAME", body, received_at: t, client_id: "c1" } });
  ok("Retry → duplicate با همان شناسه", [b.j.duplicate, b.j.server_id === a.j.server_id], [true, true]);
  const c = await call("POST", "/sms", { token: TOK2, body: { sender: "BANKNAME", body, received_at: t, modem_id: "COM5" } });
  ok("پیامک یکسان از دستگاه دوم → duplicate", c.j.status, "duplicate");
  ok("منبع مودم ثبت می‌شود", T.sms_messages.some((x) => x.source_ref === "COM5"), true);

  // --- کنترل مانده: اولین پیامک → بررسی دستی، بعدی با مانده سازگار → تأیید
  T.settings.length = 0;
  await order(100000); await order(200000);
  ok("اولین پیامک کارت (مانده قبلی ندارد) → بررسی دستی", (await sms(TOK, "واریز 100,000 ریال کارت ****9999 مانده 1,000,000")).j.match_result, "balance_check_failed");
  ok("پیامک بعدی با مانده سازگار → تأیید", (await sms(TOK, "واریز 200,000 ریال کارت ****9999 مانده 1,200,000")).j.status, "confirmed");

  // --- تأیید دستی و رقابت
  const rev = T.sms_messages.find((x) => x.match_result === "balance_check_failed");
  const man = await order(100000);
  ok("اپراتور نمی‌تواند تأیید دستی کند", (await admin("POST", "/review", { sms_id: rev.id, action: "confirm", order_id: man.j.order.id }, "op-jwt")).s, 403);
  ok("تأیید دستی مدیر", (await admin("POST", "/review", { sms_id: rev.id, action: "confirm", order_id: man.j.order.id })).j.ok, true);
  ok("تأیید دوباره همان پیامک → 409", (await admin("POST", "/review", { sms_id: rev.id, action: "confirm", order_id: man.j.order.id })).s, 409);
  ok("متن خام رمزگشایی می‌شود", (await admin("POST", "/raw", { sms_id: rev.id })).j.body.startsWith("واریز 100,000"), true);
  ok("زنجیره رویدادها ثبت شده", (await admin("GET", "/events?sms_id=" + rev.id)).j.items.length >= 2, true);
  ok("پارسر تست با قوانین", (await admin("POST", "/parser-test", { text: "خرید 5,000 ریال", rules: { debit: "خرید" } })).j.parsed.direction, "debit");
  ok("قوانین نامعتبر رد می‌شود", (await admin("POST", "/settings", { key: "sender_patterns", value: { BANKNAME: { amount: "(" } } })).s, 400);
  ok("ذخیره قوانین معتبر", (await admin("POST", "/settings", { key: "sender_patterns", value: { bankname: { credit: "واریز" } } })).j.ok, true);
  ok("کلید قوانین بزرگ‌حرف می‌شود", Object.keys(T.settings.find((x) => x.key === "sender_patterns").value), ["BANKNAME"]);

  // --- چرخش توکن و لغو
  const nt = (await call("POST", "/rotate", { token: TOK2, body: {} })).j.token;
  ok("توکن قدیمی بعد از چرخش باطل", (await call("GET", "/config", { token: TOK2 })).s, 401);
  ok("توکن جدید کار می‌کند", (await call("GET", "/config", { token: nt })).s, 200);
  const dev = T.devices.find((d) => d.name === "gooshi");
  await admin("POST", "/device", { id: dev.id, action: "rename", name: "گوشی ۱" });
  ok("تغییر نام", T.devices.find((d) => d.id === dev.id).name, "گوشی ۱");
  await admin("POST", "/device", { id: dev.id, action: "revoke" });
  ok("بعد از لغو، توکن فوراً رد می‌شود", (await sms(TOK, "واریز 1,000 ریال")).s, 401);
  ok("دستگاه لغوشده فعال نمی‌شود", (await admin("POST", "/device", { id: dev.id, action: "enable" })).s, 409);

  // --- cron و محدودیت نرخ
  T.devices.find((d) => d.name === "modem").last_seen_at = new Date(Date.now() - 10 * 60e3).toISOString(); notes.length = 0;
  await admin("POST", "/settings", { key: "daily_report_hour", value: -1 }); // تست مستقل از ساعت واقعی (وگرنه بعد از ۲۲ تهران کران قبلی گزارش را می‌فرستد)
  ok("cron بدون secret → 401", (await call("POST", "/cron")).s, 401);
  await call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
  ok("هشدار آفلاین‌شدن ارسال شد", notes.some((n) => n.text.includes("آفلاین")), true);
  let last = 0; for (let i = 0; i < 12; i++) last = (await call("POST", "/pair", { body: { code: "ZZZZZZZZ", name: "x", platform: "android" } })).s;
  ok("محدودیت نرخ جفت‌سازی (429)", last, 429); delete RL["pair:unknown"]; // شمارنده‌ی حافظه‌ای تست نباید جفت‌سازی‌های بعدی را مسدود کند
  ok("گزارش تأییدها", (await admin("GET", "/reports/confirmations")).j.items.length >= 3, true);
  ok("نمای کلی", typeof (await admin("GET", "/overview")).j.today_total, "number");

  // --- نسخه کلاینت و صفحه‌بندی
  ok("min_client_version نامعتبر رد می‌شود", (await admin("POST", "/settings", { key: "min_client_version", value: "abc" })).s, 400);
  ok("تنظیم min_client_version", (await admin("POST", "/settings", { key: "min_client_version", value: "2.0.0" })).j.ok, true);
  ok("کلاینت قدیمی → update_required", (await call("POST", "/heartbeat", { token: nt, body: { app_version: "1.0.0", queue_size: 0 } })).j.update_required, true);
  ok("کلاینت جدید → بدون هشدار", (await call("POST", "/heartbeat", { token: nt, body: { app_version: "2.1.0", queue_size: 0 } })).j.update_required, false);
  ok("config هم update_required را می‌دهد", (await call("GET", "/config", { token: nt })).j.update_required, false);
  const dl = (await admin("GET", "/devices")).j.items; ok("لیست دستگاه‌ها: outdated", typeof dl[0].outdated, "boolean");
  const pg = (await admin("GET", "/sms?limit=2")).j, pg2 = (await admin("GET", "/sms?limit=2&offset=2")).j;
  ok("صفحه‌بندی: has_more و اندازه", [pg.items.length, pg.has_more], [2, true]);
  ok("صفحه دوم متفاوت است", pg2.items[0].id !== pg.items[0].id, true);

  // ===== فید پیام‌های بانک به ربات =====
  const cb = async (data, role = "owner") => { for (const [re, fn] of HND.cbs) { const m = data.match(re); if (m) { const ctx = { role, shopId: null, from: { id: 1 }, match: m, answers: [], replies: [], answerCallbackQuery: async (o) => { ctx.answers.push(o?.text ?? ""); }, reply: async (t, o) => { ctx.replies.push({ t, o }); }, editMessageReplyMarkup: async () => {} }; await fn(ctx); return ctx; } } };
  const shortOf = (r) => T.sms_messages.find((x) => x.id === r.j.server_id).short_id;
  const lastMsg = () => notes.filter((n) => n.id === 1).at(-1);
  await admin("POST", "/settings", { key: "sender_patterns", value: {} }); // قانون فقط-واریز تست قبلی را پاک کن
  setSetting("require_balance_check", false);
  notes.length = 0; await order(310000);
  const f1 = await sms(nt, "واریز 310,000 ریال کارت ****5555");
  ok("هر پیام به مدیر فوروارد می‌شود (متن کامل)", notes.some((n) => n.id === 1 && n.text.includes("<pre>واریز 310,000 ریال")), true);
  ok("کاربری که /mute کرده فید نمی‌گیرد", notes.some((n) => n.id === 2), false);
  ok("ناظر (viewer): فید خلاصه می‌گیرد، بدون متن خام و بدون دکمه", [notes.some((n) => n.id === 3), notes.some((n) => n.id === 3 && (n.text.includes("<pre>") || n.text.includes("310,000 ریال کارت") || n.other?.reply_markup))], [true, false]);
  ok("خلاصه‌ی ناظر شامل فرستنده، وضعیت و شناسه", notes.filter((n) => n.id === 3).some((n) => n.text.includes("BANKNAME") && n.text.includes("تأیید") && /<code>/.test(n.text)), true);
  notes.length = 0; await sms(nt, "برداشت 55,000 ریال از کارت 6037-9912-3456-7788");
  ok("برداشت هم فوروارد می‌شود، شماره کارت ماسک", [lastMsg().text.includes("برداشت 55,000"), lastMsg().text.includes("6037-9912-3456-7788"), lastMsg().text.includes("••••-••••-••••-7788")], [true, false, true]);
  notes.length = 0; await sms(nt, "رمز یکبار مصرف شما 556677 می‌باشد");
  ok("پیام رمز یکبارمصرف: متن ارسال نمی‌شود", [lastMsg().text.includes("556677"), lastMsg().text.includes("🔒")], [false, true]);
  await admin("POST", "/settings", { key: "forward_otp", value: true });
  notes.length = 0; await sms(nt, "رمز یکبار مصرف شما 889900 می‌باشد");
  ok("با forward_otp=true متن ارسال می‌شود", lastMsg().text.includes("889900"), true);
  await admin("POST", "/settings", { key: "forward_otp", value: false });
  ok("تنظیم forward_all نامعتبر → 400", (await admin("POST", "/settings", { key: "forward_all", value: "yes" })).s, 400);
  notes.length = 0; await admin("POST", "/settings", { key: "forward_all", value: false });
  await sms(nt, "برداشت 1,000 ریال"); ok("با forward_all=false پیام عادی فوروارد نمی‌شود", notes.length, 0);
  await sms(nt, "واریز 91,000 ریال"); ok("ولی نیازمند بررسی همچنان اعلام می‌شود", notes.some((n) => n.id === 1 && n.text.includes("نیازمند بررسی")), true);
  await admin("POST", "/settings", { key: "forward_all", value: true });
  notes.length = 0; await sms(nt, "واریز 777,111 ریال");
  const rv = lastMsg(); const cbd = rv.other.reply_markup.inline_keyboard[0].map((b) => b.callback_data);
  ok("نیازمند بررسی: دکمه‌های تأیید/رد", [cbd[0].startsWith("pk:"), cbd[1].startsWith("rj:")], [true, true]);

  // ===== دکمه‌های شیشه‌ای ربات =====
  const rvSms = T.sms_messages.filter((x) => x.match_result === "unmatched").at(-1);
  const wrong = (await order(222000)).j.order.short_id;
  const right = (await order(rvSms.parsed_amount)).j.order.short_id;
  ok("viewer نمی‌تواند با دکمه تأیید کند", (await cb(`pk:${rvSms.short_id}`, "viewer")).answers[0].includes("مجاز نیست"), true);
  const pk = await cb(`pk:${rvSms.short_id}`); const btns = pk.replies[0].o.reply_markup.inline_keyboard.map((r) => r[0]);
  ok("فهرست سفارش‌ها: سفارش هم‌مبلغ اول و علامت‌دار", [btns[0].text.startsWith("✅"), btns[0].callback_data.endsWith(right)], [true, true]);
  ok("مبلغ ناهمخوان با دکمه تأیید نمی‌شود", (await cb(`cf:${rvSms.short_id}:${wrong}`)).answers[0].includes("برابر نیست"), true);
  ok("تأیید با دکمه موفق", (await cb(`cf:${rvSms.short_id}:${right}`)).answers[0], "تأیید شد");
  ok("وضعیت پیامک و سفارش confirmed", [T.sms_messages.find((x) => x.id === rvSms.id).status, T.orders.find((x) => x.short_id === right).status], ["confirmed", "confirmed"]);
  ok("تأیید دوباره → قبلاً نهایی شده", (await cb(`cf:${rvSms.short_id}:${right}`)).answers[0].includes("قبلاً"), true);
  const rjSms = T.sms_messages.filter((x) => x.status === "needs_review").at(-1);
  ok("رد با دکمه", [(await cb(`rj:${rjSms.short_id}`)).answers[0], T.sms_messages.find((x) => x.id === rjSms.id).status], ["رد شد", "rejected"]);

  // ===== /mute و /unmute =====
  await HND.cmds.mute({ from: { id: 1 }, reply: async () => {} });
  notes.length = 0; await sms(nt, "برداشت 2,000 ریال"); ok("بعد از /mute فید نمی‌آید", notes.some((n) => n.id === 1), false);
  await HND.cmds.unmute({ from: { id: 1 }, reply: async () => {} });
  notes.length = 0; await sms(nt, "برداشت 3,000 ریال"); ok("بعد از /unmute فید برمی‌گردد", notes.some((n) => n.id === 1), true);

  // ===== کشف فرستنده‌ها و «انتخاب همه» =====
  const sg = await call("POST", "/senders/suggest", { token: nt, body: { items: [{ sender: "bank2", count: 12 }, { sender: "ShopX", count: 3 }, { sender: "30001234", count: 5 }, { sender: "09121234567", count: 40 }, { sender: "A", count: 1 }] } });
  ok("پیشنهاد فرستنده: شماره موبایل افراد و نام تک‌حرفی پذیرفته نمی‌شود", sg.j.accepted, 3);
  const cd = (await admin("GET", "/senders/candidates")).j.items.map((x) => x.sender).sort();
  ok("کاندیداها", cd, ["30001234", "BANK2", "SHOPX"]);
  await admin("POST", "/settings", { key: "max_senders", value: T.allowed_senders.length + 1 });
  const bl = (await admin("POST", "/senders/bulk", { senders: cd.map((s) => ({ sender: s, label: "بانک " + s })) })).j;
  ok("افزودن گروهی با سقف: ۱ افزوده، رسیدن به سقف", [bl.added, bl.limit_reached], [1, true]);
  await admin("POST", "/settings", { key: "max_senders", value: 50 });
  const bl2 = (await admin("POST", "/senders/bulk", { senders: cd.map((s) => ({ sender: s })) })).j;
  ok("افزودن گروهی (انتخاب همه) با سقف ۵۰", bl2.added + 1, 3);
  ok("بعد از افزودن، کاندیدا باقی نمی‌ماند", (await admin("GET", "/senders/candidates")).j.items.length, 0);
  ok("برچسب بانک ذخیره شد", (await admin("GET", "/senders")).j.items.find((x) => x.sender === "B6").label, "بانک تست");
  await admin("POST", "/senders", { sender: "B6", label: "بانک ملت" });
  ok("ویرایش برچسب بانک", T.allowed_senders.find((x) => x.sender === "B6").label, "بانک ملت");
  ok("اپراتور نمی‌تواند افزودن گروهی کند", (await admin("POST", "/senders/bulk", { senders: [{ sender: "ZZZ" }] }, "op-jwt")).s, 403);
  ok("sender جدید از دستگاه پذیرفته می‌شود", (await call("POST", "/sms", { token: nt, body: { sender: "shopx", body: "تخفیف ویژه " + Math.random(), received_at: iso() } })).s, 200);

  // ===== سقف تأیید خودکار =====
  await admin("POST", "/settings", { key: "auto_confirm_max_amount", value: 100000 });
  await order(500000);
  ok("مبلغ بالاتر از سقف → بررسی دستی", (await sms(nt, "واریز 500,000 ریال")).j.match_result, "amount_over_limit");
  await admin("POST", "/settings", { key: "auto_confirm_max_amount", value: 0 });
  ok("مقدار نامعتبر سقف → 400", (await admin("POST", "/settings", { key: "auto_confirm_max_amount", value: -5 })).s, 400);

  // ===== QR جفت‌سازی و گزارش روزانه =====
  const nc = (await admin("POST", "/newcode", {})).j;
  ok("pair_uri برای QR", [nc.pair_uri.startsWith("kingsms://pair?server="), nc.pair_uri.endsWith("&code=" + nc.code)], [true, true]);
  await admin("POST", "/settings", { key: "daily_report_hour", value: 0 });
  notes.length = 0; await call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
  ok("گزارش روزانه ارسال شد", notes.some((n) => n.id === 1 && n.text.includes("گزارش روزانه")), true);
  notes.length = 0; await call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
  ok("گزارش روزانه فقط یک‌بار در روز", notes.some((n) => n.text.includes("گزارش روزانه")), false);
  ok("daily_report_hour نامعتبر → 400", (await admin("POST", "/settings", { key: "daily_report_hour", value: 30 })).s, 400);

  // =====================================================================
  // ===== قابلیت‌های نسخه ۱.۴: Step-up/MFA، فروشگاه‌ها، وب‌هوک، واریز اضافه، پاک‌سازی، هشدارها =====
  // =====================================================================
  const KEYHDR = { "x-api-key": "okey" };
  let ipn = 0; // هر فراخوانی IP متفاوت (محدودیت ۳۰۰ درخواست در دقیقه‌ی حافظه‌ای نباید تست را مختل کند)
  const A = (m, p, o = {}) => call(m, p, { ...o, headers: { "x-forwarded-for": "9.9." + Math.floor(ipn / 250) + "." + (ipn++ % 250), ...(o.headers ?? {}) } });
  const cron = () => call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
  const fetchLog = []; let fetchMode = 200;
  globalThis.fetch = async (url, init) => { fetchLog.push({ url, init }); if (fetchMode === "throw") throw new Error("boom"); return new Response("ok", { status: fetchMode }); };
  const codeFor = (secret, delta) => TOTP.hotp(TOTP.base32Decode(secret), Math.floor(Date.now() / 30000) + delta);
  const noStep = (m, p, b, t = "owner-jwt") => admin(m, p, b, t, true);

  // ---------- Step-up (تأیید مجدد هویت) ----------
  resetRl();
  const st0 = await noStep("POST", "/settings", { key: "order_ttl_minutes", value: 31 });
  ok("Step-up: عملیات حساس بدون توکن → 403 stepup_required", [st0.s, st0.j.error], [403, "stepup_required"]);
  ok("Step-up: خواندن آزاد است", (await noStep("GET", "/settings")).s, 200);
  ok("Step-up: تأیید/رد دستی هم می‌خواهد", (await noStep("POST", "/review", { sms_id: "x", action: "reject" })).j.error, "stepup_required");
  ok("Step-up: لغو دستگاه می‌خواهد، تغییر نام نه", [(await noStep("POST", "/device", { id: "x", action: "revoke" })).j.error, (await noStep("POST", "/device", { id: "nope", action: "rename", name: "a" })).s], ["stepup_required", 404]);
  ok("Step-up: رمز اشتباه → 403", (await A("POST", "/admin/stepup", { token: "owner-jwt", body: { password: "bad" } })).j.error, "bad_credentials");
  const tk = (await A("POST", "/admin/stepup", { token: "owner-jwt", body: { password: "good-pass" } })).j;
  ok("Step-up: رمز درست → توکن ۱۰ دقیقه‌ای", [!!tk.token, tk.expires_in], [true, 600]);
  const withTok = (t, jwt = "owner-jwt") => A("POST", "/admin/settings", { token: jwt, body: { key: "order_ttl_minutes", value: 30 }, headers: { "x-stepup": t } });
  ok("Step-up: با توکن انجام می‌شود", (await withTok(tk.token)).j.ok, true);
  const opTk = await stepToken("op-jwt");
  ok("Step-up: توکن کاربر دیگر پذیرفته نمی‌شود", (await withTok(opTk)).j.error, "stepup_required");
  ok("Step-up: توکن دستکاری‌شده رد می‌شود", (await withTok(tk.token.slice(0, -3) + "abc")).j.error, "stepup_required");
  ok("Step-up: اپراتور همچنان 403 می‌گیرد", (await withTok(opTk, "op-jwt")).s, 403);
  ok("Step-up: ثبت در ممیزی (موفق/ناموفق)", [T.audit_log.some((a) => a.type === "stepup_ok"), T.audit_log.some((a) => a.type === "stepup_failed")], [true, true]);
  await admin("POST", "/settings", { key: "require_stepup", value: false });
  ok("Step-up: با require_stepup=false بدون توکن هم کار می‌کند", (await noStep("POST", "/settings", { key: "order_ttl_minutes", value: 30 })).j.ok, true);
  await noStep("POST", "/settings", { key: "require_stepup", value: true });
  ok("Step-up: دوباره فعال شد", (await noStep("POST", "/settings", { key: "order_ttl_minutes", value: 30 })).j.error, "stepup_required");
  resetRl(); let rlS = 0; for (let i = 0; i < 10; i++) rlS = (await A("POST", "/admin/stepup", { token: "owner-jwt", body: { password: "bad" } })).s;
  ok("Step-up: محدودیت نرخ تلاش (429)", rlS, 429);

  // ---------- MFA (TOTP) ----------
  resetRl();
  ok("MFA: فعال‌سازی بدون رمز → 403", (await A("POST", "/admin/mfa/setup", { token: "owner-jwt", body: {} })).s, 403);
  const su = (await A("POST", "/admin/mfa/setup", { token: "owner-jwt", body: { password: "good-pass" } })).j;
  ok("MFA: secret و آدرس otpauth", [/^[A-Z2-7]{32}$/.test(su.secret), su.uri.startsWith("otpauth://totp/KING%20SMS:owner%40x.ir")], [true, true]);
  ok("MFA: secret رمزنگاری‌شده ذخیره می‌شود و هنوز فعال نیست", [T.staff_mfa[0].secret_enc.includes(su.secret), T.staff_mfa[0].enabled], [false, false]);
  ok("MFA: enable با کد غلط → 403", (await A("POST", "/admin/mfa/enable", { token: "owner-jwt", body: { code: "000000" } })).s, 403);
  ok("MFA: enable با کد درست", (await A("POST", "/admin/mfa/enable", { token: "owner-jwt", body: { code: await codeFor(su.secret, -1) } })).j.ok, true);
  ok("MFA: وضعیت فعال", (await A("GET", "/admin/mfa", { token: "owner-jwt" })).j.enabled, true);
  ok("MFA: Step-up بدون کد رد می‌شود", (await A("POST", "/admin/stepup", { token: "owner-jwt", body: { password: "good-pass" } })).j.error, "bad_code");
  const c0 = await codeFor(su.secret, 0);
  const mt = (await A("POST", "/admin/stepup", { token: "owner-jwt", body: { password: "good-pass", code: c0 } })).j;
  ok("MFA: Step-up با رمز و کد", [!!mt.token, mt.mfa], [true, true]);
  ok("MFA: استفاده‌ی مجدد از همان کد (replay) رد می‌شود", (await A("POST", "/admin/stepup", { token: "owner-jwt", body: { password: "good-pass", code: c0 } })).j.error, "bad_code");
  ok("MFA: secret در ممیزی نیست", JSON.stringify(T.audit_log).includes(su.secret), false);
  resetRl();
  await admin("POST", "/settings", { key: "require_mfa", value: true });
  const saTok = await stepToken("sa-jwt");
  ok("require_mfa: کاربر بدون MFA → mfa_enrollment_required", (await A("POST", "/admin/review", { token: "sa-jwt", body: { sms_id: "x", action: "reject" }, headers: { "x-stepup": saTok } })).j.error, "mfa_enrollment_required");
  ok("require_mfa: غیرفعال‌کردن MFA ممنوع", (await A("POST", "/admin/mfa/disable", { token: "owner-jwt", body: { password: "good-pass", code: await codeFor(su.secret, 1) } })).j.error, "mfa_required_by_policy");
  await admin("POST", "/settings", { key: "require_mfa", value: false });
  ok("MFA: غیرفعال‌سازی با رمز و کد", (await A("POST", "/admin/mfa/disable", { token: "owner-jwt", body: { password: "good-pass", code: await codeFor(su.secret, 1) } })).j.ok, true);
  ok("MFA: بعد از غیرفعال‌سازی Step-up فقط رمز می‌خواهد", !!(await A("POST", "/admin/stepup", { token: "owner-jwt", body: { password: "good-pass" } })).j.token, true);

  // ---------- مدیریت فروشگاه‌ها ----------
  resetRl();
  const cs = (await admin("POST", "/shops", { name: "فروشگاه دوم" })).j;
  ok("فروشگاه: ساخت (بدون وب‌هوک → بدون secret)", [cs.ok, cs.webhook_secret], [true, null]);
  ok("فروشگاه: نام تکراری → name_taken", (await admin("POST", "/shops", { name: "فروشگاه دوم" })).j.error, "name_taken");
  ok("فروشگاه: نام خالی → 400", (await admin("POST", "/shops", { name: "  " })).s, 400);
  ok("فروشگاه: اپراتور و مدیر فروشگاه نمی‌توانند بسازند", [(await admin("POST", "/shops", { name: "x" }, "op-jwt")).s, (await admin("POST", "/shops", { name: "y" }, "sa-jwt")).s], [403, 403]);
  const shop2 = cs.shop.id;
  ok("فروشگاه: آدرس http رد می‌شود", (await admin("POST", "/shops/update", { id: shop2, webhook_url: "http://shop2.example.ir/h" })).j.error, "https_required");
  ok("فروشگاه: آدرس داخلی (SSRF) رد می‌شود", (await admin("POST", "/shops/update", { id: shop2, webhook_url: "https://127.0.0.1/h" })).j.error, "private_host");
  ok("فروشگاه: آدرس متادیتای ابری رد می‌شود", (await admin("POST", "/shops/update", { id: shop2, webhook_url: "https://169.254.169.254/latest" })).j.error, "private_host");
  const up = (await admin("POST", "/shops/update", { id: shop2, webhook_url: "https://shop2.example.ir/hook" })).j;
  ok("فروشگاه: تنظیم وب‌هوک → secret فقط یک‌بار", [up.ok, up.webhook_secret?.startsWith("whsec_")], [true, true]);
  ok("فروشگاه: secret رمزنگاری‌شده ذخیره می‌شود (متن ساده در DB نیست)", [JSON.stringify(T.shops).includes(up.webhook_secret), !!T.shops.find((s) => s.id === shop2).webhook_secret_enc], [false, true]);
  const li = (await admin("GET", "/shops")).j.items.find((s) => s.id === shop2);
  ok("فروشگاه: لیست، secret را برنمی‌گرداند", [li.has_webhook_secret, "webhook_secret_enc" in li, JSON.stringify(li).includes("whsec_")], [true, false, false]);
  ok("فروشگاه: ممیزی secret را ثبت نمی‌کند", JSON.stringify(T.audit_log).includes("whsec_"), false);
  const rot = (await admin("POST", "/shops/update", { id: shop2, rotate_secret: true })).j;
  ok("فروشگاه: چرخش secret → مقدار جدید", [rot.webhook_secret !== up.webhook_secret, rot.webhook_secret?.startsWith("whsec_")], [true, true]);
  ok("فروشگاه: چرخش بدون وب‌هوک → 400", (await admin("POST", "/shops/update", { id: "shop-1", rotate_secret: true })).j.error, "no_webhook");
  ok("فروشگاه: تغییر نام", (await admin("POST", "/shops/update", { id: shop2, name: "فروشگاه ۲" })).j.ok && T.shops.find((s) => s.id === shop2).name, "فروشگاه ۲");
  ok("فروشگاه: ویرایش بدون فیلد → 400", (await admin("POST", "/shops/update", { id: shop2 })).s, 400);
  const dev2tok = (await call("POST", "/pair", { body: { code: (await admin("POST", "/newcode", { shop_id: shop2 })).j.code, name: "s2-phone", platform: "android" } })).j.token;
  await admin("POST", "/shops/update", { id: shop2, is_active: false });
  ok("فروشگاه غیرفعال: ساخت سفارش → 409", (await order(1000, { shop_id: shop2 })).j.error, "shop_inactive");
  ok("فروشگاه غیرفعال: کد جفت‌سازی → 409", (await admin("POST", "/newcode", { shop_id: shop2 })).j.error, "shop_inactive");
  const r423 = await sms(dev2tok, "واریز 1,000 ریال");
  ok("فروشگاه غیرفعال: پیامک → 423 (کلاینت در صف نگه می‌دارد، رد دائمی نیست)", [r423.s, r423.j.error], [423, "shop_inactive"]);
  await admin("POST", "/shops/update", { id: shop2, is_active: true });
  ok("فروشگاه فعال‌شده: پیامک پذیرفته می‌شود", (await sms(dev2tok, "برداشت 1,000 ریال")).s, 200);
  ok("سفارش برای فروشگاه ناموجود → 404", (await order(1000, { shop_id: "nope" })).j.error, "shop_not_found");
  const del1 = await admin("POST", "/shops/delete", { id: shop2, confirm_name: "فروشگاه ۲" });
  ok("حذف فروشگاه دارای دستگاه/پیامک → 409 shop_not_empty", [del1.s, del1.j.error, del1.j.used.devices >= 1], [409, "shop_not_empty", true]);
  ok("حذف با نام تأیید اشتباه → 400", (await admin("POST", "/shops/delete", { id: shop2, confirm_name: "اشتباه" })).j.error, "confirm_mismatch");
  const shop3 = (await admin("POST", "/shops", { name: "موقت" })).j.shop.id;
  T.staff.push({ user_id: "u-scoped", role: "viewer", shop_id: shop3 });
  const del2 = await admin("POST", "/shops/delete", { id: shop3, confirm_name: "موقت" });
  ok("حذف فروشگاهی که کاربر محدودشده دارد ممنوع (وگرنه shop_id=null می‌شود = همه‌ی فروشگاه‌ها)", [del2.j.error, del2.j.used.staff], ["shop_not_empty", 1]);
  T.staff = T.staff.filter((x) => x.user_id !== "u-scoped");
  ok("حذف فروشگاه خالی", [(await admin("POST", "/shops/delete", { id: shop3, confirm_name: "موقت" })).j.ok, T.shops.some((s) => s.id === shop3)], [true, false]);
  const keepShops = T.shops; T.shops = [keepShops[0]];
  ok("آخرین فروشگاه حذف نمی‌شود", (await admin("POST", "/shops/delete", { id: keepShops[0].id, confirm_name: "default" })).j.error, "last_shop");
  T.shops = keepShops;
  ok("ممیزی فروشگاه‌ها", ["shop_created", "shop_updated", "shop_deleted"].every((t) => T.audit_log.some((a) => a.type === t)), true);
  let bc = (role = "owner", match = "") => { const c = { role, shopId: null, from: { id: 1 }, match, out: [], reply: async (t) => { c.out.push(t); } }; return c; };
  let b1 = bc(); await HND.cmds.shops(b1); ok("ربات /shops", b1.out[0].includes("default") && b1.out[0].includes("وب‌هوک ✔"), true);
  b1 = bc("owner", "فروشگاه-تلگرام"); await HND.cmds.newshop(b1); ok("ربات /newshop", T.shops.some((s) => s.name === "فروشگاه-تلگرام"), true);
  b1 = bc("shop_admin", "x"); await HND.cmds.newshop(b1); ok("ربات /newshop برای غیر مدیر کل ممنوع", b1.out[0].includes("⛔"), true);

  // ---------- وب‌هوک و GET وضعیت سفارش ----------
  resetRl(); fetchLog.length = 0; fetchMode = 200;
  const w1 = (await admin("POST", "/shops/update", { id: "shop-1", webhook_url: "https://shop.example.ir/hook" })).j, SEC = w1.webhook_secret;
  T.shops.find((x) => x.id === "shop-1").forward_sms = false; // این بخش فقط رویدادهای سفارش را می‌شمارد (sms.received جدا تست می‌شود)
  await admin("POST", "/settings", { key: "require_balance_check", value: false });
  const o1 = await order(2500000, { ref: "INV-1" }), s1 = await sms(nt, "واریز 2,500,000 ریال");
  ok("وب‌هوک: تأیید خودکار → یک ارسال به آدرس فروشگاه", [s1.j.status, fetchLog.length, fetchLog[0]?.url], ["confirmed", 1, "https://shop.example.ir/hook"]);
  const h = fetchLog[0].init.headers, body1 = fetchLog[0].init.body, pl = JSON.parse(body1);
  ok("وب‌هوک: رویداد و ریدایرکت دستی", [h["x-kingsms-event"], fetchLog[0].init.redirect, fetchLog[0].init.method], ["order.confirmed", "manual", "POST"]);
  ok("وب‌هوک: امضای معتبر با secret فروشگاه", await WH.verifyWebhook(SEC, h["x-kingsms-timestamp"], body1, h["x-kingsms-signature"]), true);
  ok("وب‌هوک: امضا با secret دیگر نامعتبر", await WH.verifyWebhook("whsec_other", h["x-kingsms-timestamp"], body1, h["x-kingsms-signature"]), false);
  ok("وب‌هوک: بدنه (سفارش، ref، مبلغ، پرداخت)", [pl.event, pl.order.ref, pl.order.amount, pl.order.status, pl.order.id === o1.j.order.id, pl.payment.sender, pl.payment.match], ["order.confirmed", "INV-1", 2500000, "confirmed", true, "BANKNAME", "matched"]);
  ok("وب‌هوک: بدنه حاوی متن پیامک نیست و شناسه تحویل با هدر یکی است", [body1.includes("واریز 2,500,000"), String(pl.id) === h["x-kingsms-delivery"]], [false, true]);
  ok("وب‌هوک: در outbox تحویل‌شده ثبت شد", [!!T.order_events.at(-1).delivered_at, T.order_events.at(-1).attempts], [true, 1]);

  fetchLog.length = 0; fetchMode = 500;
  const o2 = await order(2600000, { ref: "INV-2" }); await sms(nt, "واریز 2,600,000 ریال");
  const ev2 = T.order_events.at(-1);
  ok("وب‌هوک: خطای 500 → در صف با تلاش بعدی", [!ev2.delivered_at, ev2.attempts, ev2.last_status, new Date(ev2.next_attempt_at) > new Date()], [true, 1, 500, true]);
  ok("وب‌هوک: شکست ارسال روی تأیید پرداخت اثری ندارد", T.orders.find((o) => o.id === o2.j.order.id).status, "confirmed");
  await cron();
  ok("وب‌هوک: قبل از موعد دوباره ارسال نمی‌شود", fetchLog.length, 1);
  ev2.next_attempt_at = iso(); fetchMode = 200; await cron();
  ok("وب‌هوک: بعد از موعد با cron دوباره ارسال و تحویل می‌شود", [fetchLog.length, !!ev2.delivered_at, ev2.attempts], [2, true, 2]);
  ok("وب‌هوک: تلاش دوم همان بدنه و شناسه‌ی تحویل را دارد", [fetchLog[1].init.body === fetchLog[0].init.body, fetchLog[1].init.headers["x-kingsms-delivery"] === fetchLog[0].init.headers["x-kingsms-delivery"]], [true, true]);

  fetchMode = 500; await order(2700000, { ref: "INV-3" }); await sms(nt, "واریز 2,700,000 ریال");
  const ev3 = T.order_events.at(-1); ev3.attempts = 7; ev3.next_attempt_at = iso(); notes.length = 0;
  await cron();
  ok("وب‌هوک: پس از ۸ تلاش ناموفق → failed_at + هشدار تلگرام", [!!ev3.failed_at, notes.some((n) => n.id === 1 && n.text.includes("وب‌هوک"))], [true, true]);
  fetchLog.length = 0; ev3.next_attempt_at = iso(); await cron();
  ok("وب‌هوک: ناموفق نهایی دیگر ارسال نمی‌شود", fetchLog.length, 0);

  fetchMode = "throw";
  const o4 = (await order(1100000, { ref: "INV-4" })).j.order; await call("POST", "/orders/cancel", { body: { order_id: o4.id }, headers: KEYHDR });
  const ev4 = T.order_events.at(-1);
  ok("وب‌هوک: لغو → order.cancelled، خطای شبکه ثبت می‌شود", [ev4.event, ev4.last_error], ["order.cancelled", "network_error"]);
  fetchMode = 200; ev4.next_attempt_at = iso(); await cron();
  ok("وب‌هوک: تلاش مجدد پس از خطای شبکه موفق است", !!ev4.delivered_at, true);

  const o5 = (await order(1200000, { ref: "INV-5", ttl_minutes: 1 })).j.order;
  T.orders.find((o) => o.id === o5.id).expires_at = new Date(Date.now() - 1000).toISOString();
  const gsExp = await call("GET", "/orders/status?order_id=" + o5.id, { headers: KEYHDR });
  ok("GET وضعیت: سفارش منقضی‌شده‌ی هنوز pending، «expired» گزارش می‌شود", gsExp.j.order.status, "expired");
  await cron();
  const ev5 = T.order_events.find((e) => e.order_id === o5.id);
  ok("وب‌هوک: انقضا → order.expired و تحویل", [ev5?.event, !!ev5?.delivered_at, T.orders.find((o) => o.id === o5.id).status], ["order.expired", true, "expired"]);

  const o6 = (await order(3300000, { ref: "INV-6" })).j.order, s6 = await sms(nt, "واریز 3,300,001 ریال");
  ok("تأیید دستی: پیامک بی‌سفارش → unmatched", s6.j.match_result, "unmatched");
  await admin("POST", "/review", { sms_id: s6.j.server_id, action: "confirm", order_id: o6.id });
  const ev6 = T.order_events.at(-1);
  ok("وب‌هوک: تأیید دستی داشبورد هم رویداد می‌فرستد", [ev6.event, ev6.order_id === o6.id, ev6.payload.payment.match, !!ev6.delivered_at], ["order.confirmed", true, "manual", true]);

  ok("GET وضعیت: بدون کلید → 401", (await call("GET", "/orders/status?order_id=" + o1.j.order.id)).s, 401);
  const gs = await call("GET", "/orders/status?order_id=" + o1.j.order.id, { headers: KEYHDR });
  ok("GET وضعیت: سفارش تأییدشده + اطلاعات پرداخت", [gs.j.order.status, gs.j.order.amount, gs.j.payment.sms_short_id.length, gs.j.payment.match], ["confirmed", 2500000, 8, "matched"]);
  ok("GET وضعیت: با shop_id و ref", (await call("GET", "/orders/status?shop_id=shop-1&ref=INV-1", { headers: KEYHDR })).j.order.id, o1.j.order.id);
  ok("GET وضعیت: ناشناخته → 404، ناقص → 400", [(await call("GET", "/orders/status?order_id=none", { headers: KEYHDR })).s, (await call("GET", "/orders/status", { headers: KEYHDR })).s], [404, 400]);
  ok("GET وضعیت: لغوشده", (await call("GET", "/orders/status?order_id=" + o4.id, { headers: KEYHDR })).j.order.status, "cancelled");

  fetchLog.length = 0;
  const tw = (await admin("POST", "/shops/test-webhook", { id: "shop-1" })).j;
  ok("تست وب‌هوک: ping امضاشده فرستاده می‌شود", [tw.delivered, fetchLog.at(-1).init.headers["x-kingsms-event"], await WH.verifyWebhook(SEC, fetchLog.at(-1).init.headers["x-kingsms-timestamp"], fetchLog.at(-1).init.body, fetchLog.at(-1).init.headers["x-kingsms-signature"])], [true, "ping", true]);
  fetchMode = 503; const tw2 = (await admin("POST", "/shops/test-webhook", { id: "shop-1" })).j;
  ok("تست وب‌هوک: پاسخ 503 گزارش می‌شود", [tw2.delivered, tw2.status], [false, 503]);
  fetchMode = 200;
  ok("تست وب‌هوک: مدیر فروشگاهِ محدود به فروشگاه دیگر → 403", (() => { T.staff.find((x) => x.user_id === "u-sa").shop_id = shop2; return admin("POST", "/shops/test-webhook", { id: "shop-1" }, "sa-jwt"); })().then((r) => r.s) instanceof Promise, true);
  ok("تست وب‌هوک (ادامه): نتیجه 403", (await admin("POST", "/shops/test-webhook", { id: "shop-1" }, "sa-jwt")).s, 403);
  T.staff.find((x) => x.user_id === "u-sa").shop_id = null;

  fetchMode = 500; await order(3400000, { ref: "INV-7" }); await sms(nt, "واریز 3,400,000 ریال");
  const ev7 = T.order_events.at(-1); fetchLog.length = 0;
  await admin("POST", "/shops/update", { id: "shop-1", webhook_url: "" });
  ok("حذف وب‌هوک: آدرس و secret پاک می‌شوند", [T.shops[0].webhook_url, T.shops[0].webhook_secret_enc], [null, null]);
  ev7.next_attempt_at = iso(); await cron();
  ok("حذف وب‌هوک: رویدادهای معلق دیگر ارسال نمی‌شوند", [fetchLog.length, ev7.last_error, !!ev7.delivered_at], [0, "webhook_removed", true]);
  const evCount = T.order_events.length; await order(3500000, { ref: "INV-8" }); await sms(nt, "واریز 3,500,000 ریال");
  ok("بدون وب‌هوک رویدادی ساخته نمی‌شود (فقط GET)", T.order_events.length, evCount);
  fetchMode = 200;

  // ---------- واریز اضافه و گزارش استثناها ----------
  const oo = (await order(1000000, { ref: "OV-1", card_last4: "4242" })).j.order;
  const ov = await sms(nt, "واریز 1,200,000 ریال کارت ****4242");
  ok("واریز اضافه: needs_review / overpaid با شناسه‌ی سفارش", [ov.j.status, ov.j.match_result, T.sms_messages.find((x) => x.id === ov.j.server_id).order_id], ["needs_review", "overpaid", oo.id]);
  ok("واریز اضافه: هرگز خودکار تأیید نمی‌شود", T.orders.find((o) => o.id === oo.id).status, "pending");
  ok("واریز اضافه: پیام ربات علت را فارسی می‌گوید", notes.some((n) => n.text.includes("واریز بیشتر از مبلغ سفارش")), true);
  ok("واریز اضافه: بدون کارت در پیامک → unmatched", (await sms(nt, "واریز 1,300,000 ریال")).j.match_result, "unmatched");
  ok("واریز اضافه: کارت دیگر → unmatched", (await sms(nt, "واریز 1,200,500 ریال کارت ****9999")).j.match_result, "unmatched");
  const ex = (await admin("GET", "/reports/exceptions")).j;
  ok("گزارش استثناها: چهار دسته", Object.keys(ex.counts).sort(), ["card_mismatch", "order_cancelled", "order_expired", "overpaid"]);
  const ovRow = ex.items.overpaid.find((x) => x.id === ov.j.server_id);
  ok("گزارش استثناها: واریز اضافه با مقدار اضافه و سفارش", [ovRow?.surplus, ovRow?.order?.ref, ovRow?.order?.amount], [200000, "OV-1", 1000000]);
  ok("گزارش استثناها: لغوشده و کارت نامنطبق دسته‌های قبلی را می‌شمارند", [ex.counts.order_cancelled >= 1, ex.counts.card_mismatch >= 1, ex.counts.overpaid >= 1], [true, true, true]);
  ok("گزارش استثناها: مدیر می‌تواند دستی تأیید کند", [(await admin("POST", "/review", { sms_id: ov.j.server_id, action: "confirm", order_id: oo.id })).j.ok, T.orders.find((o) => o.id === oo.id).status], [true, "confirmed"]);

  // ---------- پاک‌سازی خودکار ----------
  resetRl();
  ok("پاک‌سازی: cron روزانه اجرا کرده", PURGE.length >= 1, true);
  ok("پاک‌سازی: پارامترهای پیش‌فرض", [PURGE[0].p_sms_days, PURGE[0].p_audit_days, PURGE[0].p_candidates_days, PURGE[0].p_orders_days, PURGE[0].p_events_days], [180, 365, 60, 0, 30]);
  ok("پاک‌سازی: رخداد data_purged در ممیزی", T.audit_log.some((a) => a.type === "data_purged"), true);
  const n0 = PURGE.length; await cron();
  ok("پاک‌سازی: در یک روز فقط یک‌بار", PURGE.length, n0);
  ok("پاک‌سازی: کمتر از ۷ روز رد می‌شود", [(await admin("POST", "/settings", { key: "retention_sms_days", value: 3 })).s, (await admin("POST", "/settings", { key: "retention_sms_days", value: "90" })).s, (await admin("POST", "/settings", { key: "retention_audit_days", value: 5000 })).s], [400, 400, 400]);
  ok("پاک‌سازی: ۰ (خاموش) و ۹۰ پذیرفته می‌شود", [(await admin("POST", "/settings", { key: "retention_orders_days", value: 0 })).j.ok, (await admin("POST", "/settings", { key: "retention_sms_days", value: 90 })).j.ok], [true, true]);
  delete RL["purge:" + new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" })]; await cron();
  ok("پاک‌سازی: تنظیم جدید اعمال می‌شود", [PURGE.at(-1).p_sms_days, PURGE.at(-1).p_orders_days], [90, 0]);

  // ---------- هشدار نرخ خطا ----------
  const rbTok = (await call("POST", "/pair", { body: { code: (await admin("POST", "/newcode", {})).j.code, name: "ratebox", platform: "windows" } })).j.token;
  const rb = T.devices.find((d) => d.name === "ratebox");
  for (let i = 0; i < 8; i++) T.sms_messages.push({ id: "rb" + i, short_id: "rb00000" + i, shop_id: "shop-1", device_id: rb.id, status: i < 6 ? "error" : "confirmed", created_at: iso() });
  notes.length = 0; await cron();
  ok("هشدار نرخ خطا: دستگاه پرخطا اعلام می‌شود", notes.some((n) => n.id === 1 && n.text.includes("نرخ خطای بالا") && n.text.includes("ratebox") && n.text.includes("6 از 8")), true);
  notes.length = 0; await cron();
  ok("هشدار نرخ خطا: تکرار در بازه‌ی خنک‌سازی ارسال نمی‌شود", notes.some((n) => n.text.includes("نرخ خطای بالا")), false);
  ok("هشدار نرخ خطا: گزارش دستگاه‌ها همان تعریف را دارد", (await admin("GET", "/reports/devices")).j.items.find((d) => d.name === "ratebox").error_rate, 0.75);
  delete RL["errrate:" + rb.id];
  ok("هشدار نرخ خطا: آستانه نامعتبر → 400", [(await admin("POST", "/settings", { key: "error_rate_alert_threshold", value: 1.5 })).s, (await admin("POST", "/settings", { key: "error_rate_window_minutes", value: 1 })).s], [400, 400]);
  await admin("POST", "/settings", { key: "error_rate_alert_threshold", value: 0 }); notes.length = 0; await cron();
  ok("هشدار نرخ خطا: آستانه ۰ = خاموش", notes.some((n) => n.text.includes("نرخ خطای بالا")), false);
  await admin("POST", "/settings", { key: "error_rate_alert_threshold", value: 0.3 });

  // ---------- آستانه‌ی آفلاین اندروید و اطلاعات مودم ----------
  const apTok = (await call("POST", "/pair", { body: { code: (await admin("POST", "/newcode", {})).j.code, name: "andy", platform: "android" } })).j.token;
  const ap = T.devices.find((d) => d.name === "andy");
  await call("POST", "/heartbeat", { token: apTok, body: { app_version: "2.1.0", queue_size: 0, heartbeat_interval_sec: 900, sms_source: "phone" } });
  ok("heartbeat: فاصله‌ی ارسال ذخیره می‌شود", ap.heartbeat_interval_sec, 900);
  await call("POST", "/heartbeat", { token: apTok, body: { app_version: "2.1.0", queue_size: 0 } });
  ok("heartbeat: اگر فاصله اعلام نشد، مقدار قبلی حفظ می‌شود", ap.heartbeat_interval_sec, 900);
  ap.last_seen_at = new Date(Date.now() - 20 * 60e3).toISOString(); ap.offline_notified = false; notes.length = 0; await cron();
  ok("اندروید با همگام‌سازی ۱۵دقیقه‌ای پس از ۲۰ دقیقه آفلاین کاذب نمی‌شود", notes.some((n) => n.text.includes("andy")), false);
  ok("اندروید پس از ۲۰ دقیقه در لیست دستگاه‌ها هنوز آنلاین است", (await admin("GET", "/devices")).j.items.find((d) => d.name === "andy").online, true);
  ap.last_seen_at = new Date(Date.now() - 40 * 60e3).toISOString(); notes.length = 0; await cron();
  ok("اندروید پس از ۴۰ دقیقه آفلاین اعلام می‌شود", notes.some((n) => n.text.includes("andy") && n.text.includes("آفلاین")), true);
  ok("ویندوز همچنان پس از ۵ دقیقه آفلاین می‌شود", (() => { const m = T.devices.find((d) => d.name === "ratebox"); m.last_seen_at = new Date(Date.now() - 6 * 60e3).toISOString(); m.offline_notified = false; return true; })() && (await cron(), notes.some((n) => n.text.includes("ratebox") && n.text.includes("آفلاین"))), true);

  await call("POST", "/heartbeat", { token: nt, body: { queue_size: 0, modems: [
    { port: "COM5", name: "Huawei E3372", manufacturer: "HUAWEI", model: "E3372", signal: -71, status: "ok", default: true, last_rx: "2026-11-27T20:00:00Z", evil: "x".repeat(5000) },
    { port: "COM7", model: "y".repeat(300), signal: "abc", last_rx: "garbage" }] } });
  const mi = T.devices.find((d) => d.name === "modem").modem_info;
  ok("اطلاعات مودم‌ها: پاکسازی، کوتاه‌سازی و ذخیره", [mi.length, mi[0].model, mi[0].default, mi[0].signal, "evil" in mi[0], mi[1].model.length, mi[1].signal, mi[1].last_rx], [2, "E3372", true, -71, false, 60, null, null]);
  await call("POST", "/heartbeat", { token: nt, body: { queue_size: 0 } });
  ok("اطلاعات مودم‌ها: heartbeat بدون modems آن را پاک نمی‌کند", T.devices.find((d) => d.name === "modem").modem_info.length, 2);

  // ===== v1.5: GET /report (توکن دستگاه)، فیلدهای به‌روزرسانی، صفحه‌بندی دستگاه‌ها، بازه‌ی گزارش‌ها، صف و خطاها =====
  resetRl();
  const rp0 = await call("GET", "/report?range=today");
  ok("/report: بدون توکن → 401", rp0.s, 401);
  ok("/report: range نامعتبر → 400", (await call("GET", "/report?range=1y", { token: nt })).s, 400);
  const rp = (await call("GET", "/report?range=today", { token: nt })).j, rp2 = (await call("GET", "/report?range=today", { token: dev2tok })).j;
  ok("/report: ساختار پاسخ", [rp.ok, rp.shop_name, rp.range, Object.keys(rp.totals), Object.keys(rp.daily[0]), Object.keys(rp.device)],
    [true, "default", "today", ["received", "confirmed", "needs_review", "rejected", "duplicate", "error", "confirmed_amount"], ["date", "received", "confirmed", "needs_review"], ["queue_size", "last_seen_at"]]);
  const shop1Sms = T.sms_messages.filter((x) => x.shop_id === "shop-1" && x.created_at >= rp.from).length, shop2Sms = T.sms_messages.filter((x) => x.shop_id === shop2 && x.created_at >= rp.from).length;
  ok("/report: محدود به فروشگاه خود دستگاه", [rp.totals.received, rp2.shop_name, rp2.totals.received], [shop1Sms, "فروشگاه ۲", shop2Sms]);
  ok("/report: جمع‌ها با پیامک‌های ثبت‌شده می‌خواند", [rp.totals.confirmed === T.sms_messages.filter((x) => x.shop_id === "shop-1" && x.status === "confirmed" && x.created_at >= rp.from).length, rp.totals.confirmed_amount > 0, rp.daily.length, rp.daily[0].received], [true, true, 1, shop1Sms]);
  const rp7 = (await call("GET", "/report?range=7d", { token: nt })).j, rp30 = (await call("GET", "/report?range=30d", { token: nt })).j, rpy = (await call("GET", "/report?range=yesterday", { token: nt })).j;
  ok("/report: ۷روز و ۳۰روز و دیروز", [rp7.daily.length, rp30.daily.length, rpy.daily.length, rpy.totals.received, rp7.totals.received], [7, 30, 1, 0, shop1Sms]);
  ok("/report: روزها پشت‌سرهم و تا امروز", [rp7.daily.at(-1).date, rp7.daily.every((d, i) => i === 0 || d.date > rp7.daily[i - 1].date)], [new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" }), true]);
  const rpTxt = JSON.stringify([rp, rp2, rp7]);
  ok("/report: بدون متن پیامک، کارت، توکن و هش", [rpTxt.includes(nt), rpTxt.includes(dev2tok), /token|body|card|hash|sender|BANKNAME|9999|4242/i.test(rpTxt)], [false, false, false]);
  const unq = T.devices.find((d) => d.name === "modem"); unq.queue_size = 7;
  ok("/report: صف دستگاه", (await call("GET", "/report?range=today", { token: nt })).j.device.queue_size, 7); unq.queue_size = 0;
  ok("/report: دستگاه لغوشده → 401", (await call("GET", "/report?range=today", { token: TOK })).s, 401);

  // فیلدهای به‌روزرسانی در heartbeat
  const hb = async (tok, v) => (await call("POST", "/heartbeat", { token: tok, body: { app_version: v, queue_size: 0 } })).j;
  const h0 = await hb(nt, "2.1.0");
  ok("heartbeat: بدون تنظیم نسخه → update_available=false و url خالی", [h0.latest_version, h0.update_url, h0.update_available, h0.update_sha256], ["", "", false, ""]);
  ok("تنظیمات به‌روزرسانی: آدرس http رد می‌شود", (await admin("POST", "/settings", { key: "windows_update_url", value: "http://x.ir/a.exe" })).s, 400);
  ok("تنظیمات به‌روزرسانی: sha256 و نسخه‌ی نامعتبر رد می‌شود", [(await admin("POST", "/settings", { key: "windows_update_sha256", value: "abc" })).s, (await admin("POST", "/settings", { key: "latest_windows_version", value: "v2" })).s, (await admin("POST", "/settings", { key: "android_update_url", value: 5 })).s], [400, 400, 400]);
  ok("تنظیمات به‌روزرسانی: بدون Step-up ممنوع", (await noStep("POST", "/settings", { key: "latest_windows_version", value: "2.5.0" })).j.error, "stepup_required");
  ok("تنظیمات به‌روزرسانی: اپراتور 403", (await admin("POST", "/settings", { key: "latest_windows_version", value: "2.5.0" }, "op-jwt")).s, 403);
  const SH = "AB".repeat(32);
  const okS = [];
  for (const [k, v] of [["latest_windows_version", "2.5.0"], ["windows_update_url", "https://dl.example.ir/king-2.5.0.exe"], ["windows_update_sha256", SH], ["latest_android_version", "1.9.0"], ["android_update_url", "https://dl.example.ir/king.apk"]]) okS.push((await admin("POST", "/settings", { key: k, value: v })).j.ok);
  ok("تنظیمات به‌روزرسانی: مقادیر معتبر ذخیره می‌شود", okS, [true, true, true, true, true]);
  const hw = await hb(nt, "2.1.0");
  ok("heartbeat ویندوز: نسخه/آدرس/sha256(حروف کوچک) و update_available", [hw.latest_version, hw.update_url, hw.update_sha256, hw.update_available], ["2.5.0", "https://dl.example.ir/king-2.5.0.exe", SH.toLowerCase(), true]);
  ok("heartbeat ویندوز: نسخه‌ی به‌روز → update_available=false", (await hb(nt, "2.5.0")).update_available, false);
  const ha = await hb(apTok, "1.2.0");
  ok("heartbeat اندروید: کلیدهای اندروید و بدون sha256", [ha.latest_version, ha.update_url, ha.update_available, "update_sha256" in ha], ["1.9.0", "https://dl.example.ir/king.apk", true, false]);
  T.settings.find((x) => x.key === "windows_update_url").value = "http://evil.example/a.exe";
  ok("heartbeat: آدرس غیر https (حتی اگر در DB باشد) هرگز برنمی‌گردد", (await hb(nt, "2.1.0")).update_url, "");
  T.settings.find((x) => x.key === "windows_update_url").value = "https://dl.example.ir/king-2.5.0.exe";
  ok("تنظیمات به‌روزرسانی: خالی کردن مجاز است", (await admin("POST", "/settings", { key: "windows_update_sha256", value: "" })).j.ok && (await hb(nt, "2.1.0")).update_sha256, "");

  // صفحه‌بندی دستگاه‌ها
  const dAll = (await admin("GET", "/devices")).j, dP1 = (await admin("GET", "/devices?limit=2")).j, dP2 = (await admin("GET", "/devices?limit=2&offset=2")).j;
  ok("دستگاه‌ها: بدون پارامتر همه + total", [dAll.items.length === dAll.total, dAll.total >= 5, dAll.has_more], [true, true, false]);
  ok("دستگاه‌ها: صفحه‌ی اول limit=2", [dP1.items.length, dP1.total === dAll.total, dP1.has_more, dP1.offset], [2, true, true, 0]);
  ok("دستگاه‌ها: صفحه‌ی دوم متفاوت و ترتیب ثابت", [dP2.items.length, dP2.offset, dP2.items.every((x) => !dP1.items.some((y) => y.id === x.id)), dP2.items[0].id === dAll.items[2].id], [2, 2, true, true]);
  const dLast = (await admin("GET", "/devices?limit=2&offset=" + (dAll.total - 1))).j;
  ok("دستگاه‌ها: صفحه‌ی آخر has_more=false", [dLast.items.length, dLast.has_more], [1, false]);
  T.staff.find((x) => x.user_id === "u-sa").shop_id = shop2;
  const dSa = (await admin("GET", "/devices?limit=50", undefined, "sa-jwt")).j;
  ok("دستگاه‌ها: total و فهرست محدود به فروشگاه کاربر", [dSa.total, dSa.items.every((x) => x.shop_id === shop2), dSa.items.length], [T.devices.filter((x) => x.shop_id === shop2).length, true, T.devices.filter((x) => x.shop_id === shop2).length]);
  const qSa = (await admin("GET", "/queue", undefined, "sa-jwt")).j, eSa = (await admin("GET", "/errors", undefined, "sa-jwt")).j;
  ok("صف/خطاها: محدود به فروشگاه کاربر", [qSa.items.every((x) => x.shop_id === shop2), eSa.items.every((x) => x.shop_id === shop2), eSa.devices.every((x) => x.name === "s2-phone")], [true, true, true]);
  T.staff.find((x) => x.user_id === "u-sa").shop_id = null;

  // بازه‌ی تاریخ گزارش‌ها
  const nowMs = Date.now(), fut = new Date(nowMs + 864e5).toISOString(), past = new Date(nowMs - 30 * 864e5).toISOString();
  const rdA = (await admin("GET", "/reports/devices?from=" + encodeURIComponent(past) + "&to=" + encodeURIComponent(fut))).j;
  const rdB = (await admin("GET", "/reports/devices?from=" + encodeURIComponent(past) + "&to=" + encodeURIComponent(past))).j;
  const rdC = (await admin("GET", "/reports/devices?from=" + encodeURIComponent(past))).j;
  ok("گزارش دستگاه‌ها: from+to شامل همه‌ی پیامک‌ها", rdA.items.reduce((n, d) => n + d.sms_count, 0) > 10, true);
  ok("گزارش دستگاه‌ها: to قبل از پیامک‌ها → صفر", [rdB.items.reduce((n, d) => n + d.sms_count, 0), rdB.to], [0, new Date(past).toISOString()]);
  ok("گزارش دستگاه‌ها: to اختیاری است", rdC.items.reduce((n, d) => n + d.sms_count, 0), rdA.items.reduce((n, d) => n + d.sms_count, 0));
  ok("گزارش دستگاه‌ها: from نامعتبر → 400، «+» به‌شکل فاصله ترمیم می‌شود", [(await admin("GET", "/reports/devices?from=garbage")).s, (await admin("GET", "/reports/devices?from=2026-01-01T00:00:00 03:30")).s], [400, 200]);
  ok("گزارش تأییدها: from/to", [(await admin("GET", "/reports/confirmations?from=" + encodeURIComponent(past))).j.items.length > 0, (await admin("GET", "/reports/confirmations?from=" + encodeURIComponent(fut))).j.items.length, (await admin("GET", "/reports/confirmations?to=" + encodeURIComponent(past))).j.items.length], [true, 0, 0]);
  ok("گزارش استثناها: to نامعتبر → 400", (await admin("GET", "/reports/exceptions?to=bad")).s, 400);
  for (let i = 0; i < 12; i++) T.sms_messages.push({ id: "cap" + i, short_id: "cap0000" + i, shop_id: "shop-1", device_id: "cap-dev", status: "confirmed", created_at: iso(), received_at: iso(), server_received_at: iso() });
  T.devices.push({ id: "cap-dev", short_id: "capdev00", shop_id: "shop-1", name: "capdev", platform: "windows", is_active: true, last_seen_at: iso(), queue_size: 0 });
  ok("گزارش دستگاه‌ها: داده‌ی بازه به دستگاه نسبت داده می‌شود", (await admin("GET", "/reports/devices?from=" + encodeURIComponent(past))).j.items.find((d) => d.name === "capdev").sms_count, 12);
  T.devices = T.devices.filter((d) => d.id !== "cap-dev"); T.sms_messages = T.sms_messages.filter((x) => !x.id.startsWith("cap"));

  // صف ارسال و خطاها
  const qq = (await admin("GET", "/queue")).j, rbq = qq.items.find((d) => d.name === "ratebox");
  ok("صف ارسال: پیامک‌های error گیرکرده و قدیمی‌ترین", [rbq.stuck_error, rbq.oldest_stuck_at !== null, typeof rbq.oldest_stuck_age_sec, qq.totals.stuck_error >= 6, qq.items.length === T.devices.length], [6, true, "number", true, true]);
  ok("صف ارسال: صف هر دستگاه و آخرین ارتباط", ["queue_size" in qq.items[0], "last_seen_at" in qq.items[0], "online" in qq.items[0]], [true, true, true]);
  T.sms_messages.push({ id: "rcv1", short_id: "rcv00001", shop_id: "shop-1", device_id: rb.id, status: "received", created_at: iso(), received_at: iso() });
  ok("صف ارسال: «received» تازه (در حال پردازش) گیرکرده نیست", (await admin("GET", "/queue")).j.items.find((d) => d.name === "ratebox").stuck_received, 0);
  T.sms_messages.find((x) => x.id === "rcv1").created_at = new Date(Date.now() - 10 * 60e3).toISOString();
  ok("صف ارسال: «received» بیش از ۲ دقیقه گیرکرده است", (await admin("GET", "/queue")).j.items.find((d) => d.name === "ratebox").stuck_received, 1);
  const er = (await admin("GET", "/errors")).j;
  ok("خطاها: پیامک‌های error و نتیجه‌های مشکل‌دار با نام دستگاه", [er.items.filter((x) => x.status === "error").length >= 6, er.items.some((x) => x.match_result === "card_mismatch"), er.items.some((x) => x.device === "ratebox")], [true, true, true]);
  ok("خطاها: فیلتر kind=error و result", [(await admin("GET", "/errors?kind=error")).j.items.every((x) => x.status === "error"), (await admin("GET", "/errors?result=card_mismatch")).j.items.every((x) => x.match_result === "card_mismatch"), (await admin("GET", "/errors?result=matched")).j.items.length], [true, true, 0]);
  const ep = (await admin("GET", "/errors?limit=2")).j;
  ok("خطاها: صفحه‌بندی", [ep.items.length, ep.has_more, (await admin("GET", "/errors?limit=2&offset=2")).j.items[0].id !== ep.items[0].id], [2, true, true]);
  T.devices.find((d) => d.name === "ratebox").last_error = "COM3 failed";
  ok("خطاها: دستگاه‌های دارای last_error", (await admin("GET", "/errors")).j.devices.some((d) => d.name === "ratebox" && d.last_error === "COM3 failed"), true);
  ok("خطاها: from نامعتبر → 400", (await admin("GET", "/errors?from=zzz")).s, 400);
  T.sms_messages = T.sms_messages.filter((x) => x.id !== "rcv1");
  // ---- کلید API جدا برای هر فروشگاه
  const s2 = (await admin("POST", "/shops", { name: "فروشگاه دوم" })).j.shop.id;
  ok("کلید فروشگاه: بدون تأیید مجدد هویت → stepup_required", (await noStep("POST", "/shops/api-key", { id: "shop-1", action: "rotate" })).j.error, "stepup_required");
  ok("کلید فروشگاه: نقش غیرمدیر → 403", (await admin("POST", "/shops/api-key", { id: "shop-1", action: "rotate" }, "op-jwt")).s, 403);
  ok("کلید فروشگاه: action نامعتبر → 400، فروشگاه ناشناخته → 404", [(await admin("POST", "/shops/api-key", { id: "shop-1", action: "x" })).s, (await admin("POST", "/shops/api-key", { id: "nope", action: "rotate" })).s], [400, 404]);
  const k1 = (await admin("POST", "/shops/api-key", { id: "shop-1", action: "rotate" })).j.api_key;
  ok("کلید فروشگاه: فرمت sk_ و ذخیره‌ی فقط هش", [k1.startsWith("sk_"), JSON.stringify(T.shops).includes(k1)], [true, false]);
  const shopRow = (await admin("GET", "/shops")).j.items.find((x) => x.id === "shop-1");
  ok("کلید فروشگاه: فهرست فقط پیشوند را نشان می‌دهد (نه هش/کلید)", [shopRow.has_api_key, shopRow.api_key_prefix, "api_key_hash" in shopRow, JSON.stringify(shopRow).includes(k1)], [true, k1.slice(0, 10), false, false]);
  const SK = { "x-api-key": k1 };
  const oa = await call("POST", "/orders", { body: { amount: 123000, ref: "sk-1" }, headers: SK });
  ok("کلید فروشگاه: ساخت سفارش بدون shop_id در همان فروشگاه", [oa.s, T.orders.find((o) => o.id === oa.j.order.id).shop_id], [200, "shop-1"]);
  ok("کلید فروشگاه: shop_id فروشگاه دیگر → 403 و سفارشی ساخته نمی‌شود",
    [(await call("POST", "/orders", { body: { shop_id: s2, amount: 5000, ref: "x2" }, headers: SK })).j.error, T.orders.some((o) => o.ref === "x2")], ["forbidden_shop", false]);
  const ob = (await call("POST", "/orders", { body: { shop_id: s2, amount: 777000, ref: "b-1" }, headers: { "x-api-key": "okey" } })).j.order;
  ok("کلید فروشگاه: وضعیت سفارش فروشگاه دیگر → 404 (حتی با order_id)", (await call("GET", "/orders/status?order_id=" + ob.id, { headers: SK })).s, 404);
  ok("کلید فروشگاه: وضعیت سفارش خودش و ref (shop_id پارامتر نادیده گرفته می‌شود)",
    [(await call("GET", "/orders/status?order_id=" + oa.j.order.id, { headers: SK })).s, (await call("GET", "/orders/status?shop_id=" + s2 + "&ref=sk-1", { headers: SK })).j?.order?.id], [200, oa.j.order.id]);
  ok("کلید فروشگاه: لغو سفارش فروشگاه دیگر اثر ندارد", [(await call("POST", "/orders/cancel", { body: { order_id: ob.id }, headers: SK })).j.ok, T.orders.find((o) => o.id === ob.id).status], [false, "pending"]);
  ok("کلید فروشگاه: لغو سفارش خودش", (await call("POST", "/orders/cancel", { body: { order_id: oa.j.order.id }, headers: SK })).j.ok, true);
  ok("کلید فروشگاه: کلید sk_ نامعتبر → 401 (و کلید سراسری به‌جای آن پذیرفته نمی‌شود)", [(await call("GET", "/orders/status?order_id=" + oa.j.order.id, { headers: { "x-api-key": "sk_bogus" } })).s, (await call("GET", "/orders/status?order_id=" + oa.j.order.id, { headers: { "x-api-key": "" } })).s], [401, 401]);
  await admin("POST", "/settings", { key: "allow_global_orders_key", value: false });
  ok("کلید سراسری خاموش: okey → 401 ولی کلید فروشگاه کار می‌کند", [(await call("GET", "/orders/status?order_id=" + ob.id, { headers: { "x-api-key": "okey" } })).s, (await call("GET", "/orders/status?order_id=" + oa.j.order.id, { headers: SK })).s], [401, 200]);
  await admin("POST", "/settings", { key: "allow_global_orders_key", value: true });
  ok("کلید سراسری روشن: okey دوباره کار می‌کند", (await call("GET", "/orders/status?order_id=" + ob.id, { headers: { "x-api-key": "okey" } })).s, 200);
  const k2 = (await admin("POST", "/shops/api-key", { id: "shop-1", action: "rotate" })).j.api_key;
  ok("چرخش کلید: کلید قبلی فوراً باطل و کلید جدید معتبر", [k2 !== k1, (await call("GET", "/orders/status?order_id=" + oa.j.order.id, { headers: SK })).s, (await call("GET", "/orders/status?order_id=" + oa.j.order.id, { headers: { "x-api-key": k2 } })).s], [true, 401, 200]);
  ok("ابطال کلید: کلید دیگر کار نمی‌کند و فهرست has_api_key=false", [(await admin("POST", "/shops/api-key", { id: "shop-1", action: "revoke" })).j.ok,
    (await call("GET", "/orders/status?order_id=" + oa.j.order.id, { headers: { "x-api-key": k2 } })).s, (await admin("GET", "/shops")).j.items.find((x) => x.id === "shop-1").has_api_key], [true, 401, false]);
  ok("کلید فروشگاه: ممیزی بدون ذخیره‌ی خود کلید", [T.audit_log.some((a) => a.type === "shop_api_key_rotated"), T.audit_log.some((a) => a.type === "shop_api_key_revoked"), JSON.stringify(T.audit_log).includes(k1) || JSON.stringify(T.audit_log).includes(k2)], [true, true, false]);
  ok("تنظیم allow_global_orders_key: مقدار غیر بولی → 400", (await admin("POST", "/settings", { key: "allow_global_orders_key", value: "no" })).s, 400);
  // ---- مبلغ یکتا برای سفارش‌ها
  const GK = { "x-api-key": "okey" }, uo = (amount, extra = {}) => call("POST", "/orders", { body: { shop_id: s2, amount, ...extra }, headers: GK });
  const rowOf = (id) => T.orders.find((o) => o.id === id);
  const o0 = await uo(4000000, { ref: "u-off-1" }), o0b = await uo(4000000, { ref: "u-off-2" });
  ok("مبلغ یکتا خاموش (پیش‌فرض): رفتار قدیمی، هر دو همان مبلغ", [o0.j.order.amount, o0b.j.order.amount, o0.j.order.adjustment], [4000000, 4000000, 0]);
  ok("مبلغ یکتا: تنظیمات نامعتبر → 400", [(await admin("POST", "/settings", { key: "unique_amount_mode", value: "x" })).s, (await admin("POST", "/settings", { key: "unique_amount_step", value: 0 })).s, (await admin("POST", "/settings", { key: "unique_amount_step", value: 1001 })).s, (await admin("POST", "/settings", { key: "unique_amount_max_steps", value: 100 })).s], [400, 400, 400, 400]);
  ok("مبلغ یکتا: فقط مدیر کل تنظیم می‌کند", (await admin("POST", "/settings", { key: "unique_amount_mode", value: "conflict" }, "op-jwt")).s, 403);
  await admin("POST", "/settings", { key: "unique_amount_mode", value: "conflict" });
  const c1 = await uo(5000000, { ref: "u-c-1" }), c2 = await uo(5000000, { ref: "u-c-2" }), c3 = await uo(5000000, { ref: "u-c-3" });
  ok("conflict: اولی مبلغ اصلی، بعدی‌ها پله‌ی آزاد", [c1.j.order.amount, c2.j.order.amount, c3.j.order.amount], [5000000, 5000010, 5000020]);
  ok("conflict: base_amount و adjustment در پاسخ و دیتابیس", [c3.j.order.base_amount, c3.j.order.adjustment, rowOf(c3.j.order.id).base_amount, rowOf(c3.j.order.id).expected_amount], [5000000, 20, 5000000, 5000020]);
  ok("ref تکراری: ایدمپوتنت، همان مبلغ و سفارش جدید ساخته نمی‌شود", [(await uo(5000000, { ref: "u-c-2" })).j.order.id === c2.j.order.id, (await uo(5000000, { ref: "u-c-2" })).j.duplicate, T.orders.filter((o) => o.shop_id === s2 && String(o.ref).startsWith("u-c-")).length], [true, true, 3]);
  await call("POST", "/orders/cancel", { body: { order_id: c1.j.order.id }, headers: GK });
  ok("conflict: بعد از لغو، مبلغ اصلی دوباره آزاد است", (await uo(5000000, { ref: "u-c-4" })).j.order.amount, 5000000);
  rowOf(c2.j.order.id).expires_at = new Date(Date.now() - 1000).toISOString();
  ok("conflict: سفارش منقضی (هنوز pending) پله را اشغال نمی‌کند", (await uo(5000000, { ref: "u-c-5" })).j.order.amount, 5000010);
  ok("unique_amount:false: انصراف تک‌درخواست", (await uo(5000000, { ref: "u-c-6", unique_amount: false })).j.order.amount, 5000000);
  ok("مبلغ یکتا: فروشگاه دیگر مستقل است", (await call("POST", "/orders", { body: { shop_id: "shop-1", amount: 5000000, ref: "u-other" }, headers: GK })).j.order.amount, 5000000);
  await admin("POST", "/settings", { key: "unique_amount_mode", value: "always" });
  const a1 = await uo(6000000, { ref: "u-a-1" }), a2 = await uo(6000000, { ref: "u-a-2" });
  ok("always: هرگز مبلغ اصلی نیست", [a1.j.order.amount, a2.j.order.amount], [6000010, 6000020]);
  await admin("POST", "/settings", { key: "unique_amount_step", value: 100 });
  await admin("POST", "/settings", { key: "unique_amount_max_steps", value: 2 });
  const e1 = await uo(7000000, { ref: "u-e-1" }), e2 = await uo(7000000, { ref: "u-e-2" }), e3 = await uo(7000000, { ref: "u-e-3" });
  ok("always: پله و سقف سفارشی؛ پر شدن → 409 no_free_amount و سفارشی ساخته نمی‌شود", [e1.j.order.amount, e2.j.order.amount, e3.s, e3.j.error, T.orders.some((o) => o.ref === "u-e-3")], [7000100, 7000200, 409, "no_free_amount", false]);
  await admin("POST", "/settings", { key: "unique_amount_step", value: 10 });
  await admin("POST", "/settings", { key: "unique_amount_max_steps", value: 20 });
  const par = await Promise.all(Array.from({ length: 8 }, (_, i) => uo(8000000, { ref: "u-par-" + i })));
  const parAmts = par.map((r) => r.j.order?.amount);
  ok("هم‌زمانی: ۸ سفارش هم‌مبلغ → ۸ مبلغ متفاوت و همه موفق", [par.every((r) => r.s === 200), new Set(parAmts).size, parAmts.every((a) => a > 8000000 && a <= 8000200)], [true, 8, true]);
  const livePar = T.orders.filter((o) => o.shop_id === s2 && String(o.ref).startsWith("u-par-") && o.status === "pending");
  ok("هم‌زمانی: در دیتابیس هم یکتا (بدون ردیف یتیم)", [livePar.length, new Set(livePar.map((o) => o.expected_amount)).size], [8, 8]);
  // تطبیق پیامک با مبلغ یکتا: فقط سفارش صاحب آن مبلغ تأیید می‌شود
  setSetting("require_balance_check", false);
  const us = (amount, extra = {}) => call("POST", "/orders", { body: { shop_id: "shop-1", amount, ...extra }, headers: GK });
  const mA = await us(9100000, { ref: "u-m-1" }), mB = await us(9100000, { ref: "u-m-2" });
  const smsR = await sms(nt, "واریز " + mB.j.order.amount.toLocaleString("en-US") + " ریال");
  ok("تطبیق: پیامک به مبلغ یکتای سفارش دوم → فقط همان تأیید (نه ambiguous)", [mB.j.order.amount, smsR.j.status, rowOf(mB.j.order.id).status, rowOf(mA.j.order.id).status], [9100020, "confirmed", "confirmed", "pending"]);
  ok("داشبورد: POST /admin/orders هم مبلغ یکتا می‌دهد", (await admin("POST", "/orders", { shop_id: s2, amount: 9000000, ref: "u-adm-1" })).j.order.amount, 9000010);
  ok("داشبورد: GET /admin/orders شامل base_amount", (await admin("GET", "/orders")).j.items.some((o) => o.ref === "u-adm-1" && Number(o.base_amount) === 9000000), true);
  await admin("POST", "/settings", { key: "unique_amount_mode", value: "off" });
  // ---- محدودیت نرخ پایدار
  ok("محدودیت نرخ: درخواست‌های ادمین/سفارش/دستگاه در DB (rate_hit) شمارش می‌شوند", [RL["adm:unknown"] > 0, RL["ord:unknown"] > 0, RL["dev:unknown"] > 0], [true, true, true]);
  // ---- عمر توکن دستگاه
  const mdev = T.devices.find((d) => d.name === "modem"), days = (n) => new Date(Date.now() - n * 86400e3).toISOString();
  ok("عمر توکن: تنظیم نامعتبر → 400", [(await admin("POST", "/settings", { key: "device_token_max_age_days", value: 3 })).s, (await admin("POST", "/settings", { key: "device_token_max_age_days", value: "30" })).s], [400, 400]);
  ok("عمر توکن: خاموش (پیش‌فرض) حتی با توکن قدیمی کار می‌کند", (mdev.token_issued_at = days(900), (await call("GET", "/config", { token: nt })).j.token_rotate_due), false);
  await admin("POST", "/settings", { key: "device_token_max_age_days", value: 30 });
  mdev.token_issued_at = days(10);
  ok("عمر توکن: جوان → rotate_due=false", (await call("GET", "/config", { token: nt })).j.token_rotate_due, false);
  mdev.token_issued_at = days(25);
  ok("عمر توکن: از ۸۰٪ گذشته → rotate_due در config و heartbeat", [(await call("GET", "/config", { token: nt })).j.token_rotate_due, (await call("POST", "/heartbeat", { token: nt, body: {} })).j.token_rotate_due], [true, true]);
  mdev.token_issued_at = days(32);
  ok("عمر توکن: منقضی (در مهلت) → همه‌چیز 401 token_expired جز /rotate", [(await call("GET", "/config", { token: nt })).j.error, (await sms(nt, "واریز 1,000 ریال")).j.error], ["token_expired", "token_expired"]);
  const rotE = await call("POST", "/rotate", { token: nt, body: {} });
  ok("عمر توکن: در مهلت، /rotate توکن تازه می‌دهد و عمر از نو شروع می‌شود", [rotE.s, !!rotE.j.token, Date.now() - Date.parse(mdev.token_issued_at) < 60e3], [200, true, true]);
  const nt2 = rotE.j.token;
  ok("عمر توکن: توکن جدید کار می‌کند، قدیمی 401", [(await call("GET", "/config", { token: nt2 })).j.token_rotate_due, (await call("GET", "/config", { token: nt })).s], [false, 401]);
  mdev.token_issued_at = days(40);
  ok("عمر توکن: بعد از مهلت، حتی /rotate رد می‌شود (جفت‌سازی دوباره)", [(await call("POST", "/rotate", { token: nt2, body: {} })).j.error, (await call("GET", "/config", { token: nt2 })).s], ["token_expired", 401]);
  await admin("POST", "/settings", { key: "device_token_max_age_days", value: 0 });
  ok("عمر توکن: خاموش‌کردن دوباره دسترسی را برمی‌گرداند", (await call("GET", "/config", { token: nt2 })).s, 200);
  // ---- خروجی CSV سرور
  const xc = await admin("GET", "/export?kind=sms");
  const lines = xc.t.trim().split("\r\n");
  ok("CSV سرور: BOM، سرستون، همه‌ی پیامک‌ها (بیش از یک صفحه‌ی داشبورد)", [xc.s, /^\ufeff?id,short_id/.test(xc.t), lines.length - 1, xc.h.get("content-type").startsWith("text/csv"), /attachment; filename="king-sms-sms-\d{4}-\d\d-\d\d\.csv"/.test(xc.h.get("content-disposition"))], [200, true, T.sms_messages.length, true, true]);
  ok("CSV سرور: متن خام پیامک و ستون body در خروجی نیست", [lines[0].includes("body"), xc.t.includes("واریز 1,234,000")], [false, false]);
  ok("CSV سرور: x-rows و x-truncated", [xc.h.get("x-rows"), xc.h.get("x-truncated")], [String(T.sms_messages.length), "0"]);
  ok("CSV سرور: سفارش‌ها شامل base_amount", (await admin("GET", "/export?kind=orders")).t.split("\r\n")[0].includes("base_amount"), true);
  ok("CSV سرور: فیلتر وضعیت", (await admin("GET", "/export?kind=sms&status=confirmed")).t.trim().split("\r\n").length - 1, T.sms_messages.filter((x) => x.status === "confirmed").length);
  ok("CSV سرور: kind نامعتبر و تاریخ نامعتبر → 400", [(await admin("GET", "/export?kind=audit")).s, (await admin("GET", "/export?kind=sms&from=zzz")).s], [400, 400]);
  ok("CSV سرور: غیرمدیر → 403، بدون ورود → 401", [(await admin("GET", "/export?kind=sms", undefined, "op-jwt")).s, (await call("GET", "/admin/export?kind=sms")).s], [403, 401]);
  const injId = T.sms_messages[0].id; T.sms_messages[0].sender = "=HYPERLINK(1)";
  { const sa = T.staff.find((x) => x.user_id === "u-sa"), keep = sa.shop_id; sa.shop_id = "shop-1";
    const e1 = await admin("GET", "/export?kind=sms&shop_id=" + shop2, undefined, "sa-jwt"), e2 = await admin("GET", "/export?kind=orders", undefined, "sa-jwt");
    const dataRows = (t) => t.trim().split("\r\n").slice(1).filter(Boolean);
    ok("CSV سرور: مدیر فروشگاه فقط فروشگاه خودش را می‌گیرد (حتی با shop_id دیگر در کوئری)", [e1.s, dataRows(e1.t).length, dataRows(e1.t).length === T.sms_messages.filter((x) => x.shop_id === "shop-1").length, dataRows(e2.t).every((r) => r.includes("shop-1")), dataRows(e2.t).some((r) => r.includes(shop2))], [200, T.sms_messages.filter((x) => x.shop_id === "shop-1").length, true, true, false]);
    sa.shop_id = keep; }
  ok("CSV سرور: جلوگیری از تزریق فرمول", (await admin("GET", "/export?kind=sms")).t.includes("'=HYPERLINK(1)"), true); T.sms_messages[0].sender = "BANKNAME";
  ok("CSV سرور: ممیزی خروجی بدون محتوا", T.audit_log.filter((a) => a.type === "export_csv").length >= 3 && !JSON.stringify(T.audit_log.filter((a) => a.type === "export_csv")).includes("BANKNAME"), true);
  // ---- کد فعال‌سازی اختصاصی ربات (قفل)
  const bk1 = (await admin("POST", "/shops/api-key", { id: "shop-1", action: "rotate" })).j.api_key, bk2 = (await admin("POST", "/shops/api-key", { id: s2, action: "rotate" })).j.api_key;
  await admin("POST", "/shops/update", { id: "shop-1", webhook_url: "https://shop.example.ir/hook" }); fetchMode = 200;
  const B1 = { "x-api-key": bk1 }, B2 = { "x-api-key": bk2 }, AC = "/orders/activation-codes";
  const pairWith = (code, name = "dev-x") => (Object.keys(RL).filter((k) => k.startsWith("pair:")).forEach((k) => delete RL[k]), call("POST", "/pair", { body: { code, name, platform: "android" } }));
  const ac1 = await call("POST", AC, { body: { label: "cust-1001" }, headers: B1 });
  ok("فعال‌سازی: ربات کد می‌سازد (قالب KS-، انقضا، نام ربات)", [ac1.s, /^KS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(ac1.j.code), ac1.j.code_id.length, Date.parse(ac1.j.expires_at) > Date.now() + 71 * 3600e3], [200, true, 12, true]);
  ok("فعال‌سازی: فقط هش کد ذخیره می‌شود", JSON.stringify(T.pairing_codes).includes(ac1.j.code.replace(/-/g, "")), false);
  ok("فعال‌سازی: بدون کلید → 401؛ ورودی نامعتبر → 400", [(await call("POST", AC, { body: {} })).s, (await call("POST", AC, { body: { label: "a\nb" }, headers: B1 })).s, (await call("POST", AC, { body: { ttl_hours: 0 }, headers: B1 })).s, (await call("POST", AC, { body: { ttl_hours: 721 }, headers: B1 })).s], [401, 400, 400, 400]);
  ok("قفل: کد جفت‌سازی قدیمی/حدسی و بی‌قالب پذیرفته نمی‌شود", [(await pairWith("ABCD2345")).s, (await pairWith("KS-AAAA-BBBB-CCCC")).s, (await pairWith("")).s], [403, 403, 403]);
  const vr1 = await call("POST", AC + "/verify", { body: { code: ac1.j.code.toLowerCase().replace(/-/g, " ") }, headers: B1 });
  ok("راستی‌آزمایی: ربات سازنده → belongs و unused (حتی با حروف کوچک/فاصله)", [vr1.j.belongs_to_this_bot, vr1.j.valid, vr1.j.state, vr1.j.label], [true, true, "unused", "cust-1001"]);
  const vr2 = await call("POST", AC + "/verify", { body: { code: ac1.j.code }, headers: B2 });
  ok("راستی‌آزمایی: ربات دیگر → belongs=false مثل «ناشناخته» (نشت اطلاعات ندارد)", [vr2.j.belongs_to_this_bot, vr2.j.valid, vr2.j.state, "label" in vr2.j], [false, false, "unknown", false]);
  ok("راستی‌آزمایی: کد ساختگی → unknown", (await call("POST", AC + "/verify", { body: { code: "KS-AAAA-BBBB-CCCC" }, headers: B1 })).j.state, "unknown");
  const hookN0 = T.order_events.length; T.shops.find((x) => x.id === "shop-1").forward_sms = true;
  const pr1 = await pairWith(ac1.j.code, "cust-phone");
  ok("فعال‌سازی: دستگاه با کد ربات فعال می‌شود و هویت ربات برمی‌گردد", [pr1.s, !!pr1.j.token, "bot" in pr1.j, T.devices.find((d) => d.id === pr1.j.device_id).shop_id], [200, true, true, "shop-1"]);
  ok("فعال‌سازی: کد یک‌بارمصرف (دوباره → 403)", (await pairWith(ac1.j.code)).s, 403);
  ok("فعال‌سازی: رویداد device.activated در صف وب‌هوک (بدون راز)", [T.order_events.slice(hookN0).some((e) => e.event === "device.activated" && e.order_id === null && e.payload.device.name === "cust-phone" && e.payload.activation.label === "cust-1001"), JSON.stringify(T.order_events.slice(hookN0)).includes(ac1.j.code)], [true, false]);
  const vr3 = await call("POST", AC + "/verify", { body: { code: ac1.j.code }, headers: B1 });
  ok("راستی‌آزمایی: بعد از مصرف → used و دستگاه نمایش داده می‌شود", [vr3.j.state, vr3.j.valid, vr3.j.device?.name, vr3.j.device?.active], ["used", false, "cust-phone", true]);
  ok("دستگاه فعال‌شده کار می‌کند", (await call("GET", "/config", { token: pr1.j.token })).s, 200);
  const ac2 = await call("POST", AC, { body: { label: "cust-1002", ttl_hours: 1 }, headers: B1 });
  const rvk = await call("POST", AC + "/revoke", { body: { code: ac2.j.code }, headers: B1 });
  ok("ابطال: کد مصرف‌نشده باطل می‌شود و دیگر فعال نمی‌کند", [rvk.j.state, (await pairWith(ac2.j.code)).s, (await call("POST", AC + "/verify", { body: { code: ac2.j.code }, headers: B1 })).j.state], ["revoked", 403, "revoked"]);
  ok("ابطال: ربات دیگر نمی‌تواند کد را باطل کند (404)", (await call("POST", AC + "/revoke", { body: { code: ac1.j.code }, headers: B2 })).s, 404);
  const rv2 = await call("POST", AC + "/revoke", { body: { code: ac1.j.code, revoke_device: true }, headers: B1 });
  ok("ابطال با قطع دستگاه: توکن دستگاه فوراً 401 می‌شود و رویداد device.revoked می‌رود", [rv2.j.device_revoked, (await call("GET", "/config", { token: pr1.j.token })).s, T.order_events.some((e) => e.event === "device.revoked")], [true, 401, true]);
  const exp = await call("POST", AC, { body: { ttl_hours: 1 }, headers: B1 }); T.pairing_codes.find((r) => r.code_hash.startsWith(exp.j.code_id)).expires_at = iso(-1000);
  ok("انقضا: کد منقضی رد می‌شود و وضعیتش expired است", [(await pairWith(exp.j.code)).s, (await call("POST", AC + "/verify", { body: { code: exp.j.code }, headers: B1 })).j.state], [403, "expired"]);
  const lst = await call("GET", AC, { headers: B1 });
  ok("فهرست: فقط کدهای همین ربات و بدون خود کد/هش", [lst.j.items.length >= 4, lst.j.items.every((x) => !("code" in x) && !("code_hash" in x)), JSON.stringify(lst.j).includes("code_hash")], [true, true, false]);
  const ac3 = await call("POST", AC, { body: { label: "other" }, headers: B2 });
  ok("جداسازی: کد ربات دوم فقط روی فروشگاه دوم فعال می‌شود", [(await pairWith(ac3.j.code, "p2")).s, T.devices.at(-1).shop_id], [200, s2]);
  const adm1 = await admin("POST", "/newcode", { shop_id: "shop-1" });
  ok("مدیر: کد جفت‌سازی داشبورد هم در قالب KS- است و کار می‌کند", [/^KS-/.test(adm1.j.code), (await pairWith(adm1.j.code, "by-owner")).s], [true, 200]);
  await admin("POST", "/settings", { key: "require_bot_activation", value: false });
  const legacy = await admin("POST", "/newcode", { shop_id: "shop-1" });
  ok("حالت بدون قفل (اختیاری): کد قدیمی ۸ نویسه‌ای دوباره پذیرفته می‌شود", [legacy.j.code.length, (await pairWith(legacy.j.code, "legacy")).s], [8, 200]);
  await admin("POST", "/settings", { key: "require_bot_activation", value: true });
  ok("قفل دوباره روشن: کد قدیمی رد می‌شود", (await pairWith((await admin("POST", "/newcode", { shop_id: "shop-1" })).j.code.slice(0, 8).replace("KS-", "ZZ"))).s, 403);
  ok("نام کاربری ربات: ذخیره و در پاسخ جفت‌سازی", await (async () => {
    await admin("POST", "/shops/update", { id: "shop-1", bot_username: "@Kingvppnbot" });
    const c = await call("POST", AC, { body: {}, headers: B1 });
    return [c.j.bot, (await pairWith(c.j.code, "bn")).j.bot.username];
  })(), ["Kingvppnbot", "Kingvppnbot"]);
  ok("نام کاربری ربات نامعتبر → 400", (await admin("POST", "/shops/update", { id: "shop-1", bot_username: "bad name" })).s, 400);
  ok("قفل: تنظیم require_bot_activation فقط بولی", (await admin("POST", "/settings", { key: "require_bot_activation", value: "yes" })).s, 400);
  // ---- ارسال پیامک‌های بانکی به ربات
  await call("POST", "/orders/cancel", { body: { order_id: "x" }, headers: B1 });
  const evN = T.order_events.length; fetchLog.length = 0; fetchMode = 200;
  const fo = await order(7770000, { ref: "fw-1" }); const fs1 = await sms(nt2, "واریز 7,770,000 ریال");
  const smsEv = T.order_events.slice(evN).find((e) => e.event === "sms.received");
  ok("sms.received: برای پیامک بانکی با نتیجه‌ی تطبیق و بدون متن خام", [!!smsEv, smsEv?.payload.sms.amount, smsEv?.payload.sms.status, smsEv?.payload.sms.order_id, smsEv?.payload.sms.direction, "body" in (smsEv?.payload.sms ?? {})], [true, 7770000, "confirmed", fo.j.order.id, "credit", false]);
  ok("sms.received: امضاشده و با هدر رویداد به آدرس ربات می‌رسد", [fetchLog.some((f) => f.init.headers["x-kingsms-event"] === "sms.received" && f.init.headers["x-kingsms-signature"].startsWith("sha256=")), fetchLog.filter((f) => f.init.headers["x-kingsms-event"] === "order.confirmed").length], [true, 1]);
  T.shops.find((x) => x.id === "shop-1").forward_body = true;
  await sms(nt2, "واریز 7,771,000 ریال");
  ok("sms.received: با forward_body متن خام هم می‌آید (اختیاری)", T.order_events.filter((e) => e.event === "sms.received").at(-1).payload.sms.body.includes("7,771,000"), true);
  T.shops.find((x) => x.id === "shop-1").forward_body = false; T.shops.find((x) => x.id === "shop-1").forward_sms = false;
  const evM = T.order_events.length; await sms(nt2, "واریز 7,772,000 ریال");
  ok("sms.received: با forward_sms=false ارسال نمی‌شود", T.order_events.slice(evM).some((e) => e.event === "sms.received"), false);
  ok("فروشگاه: forward_sms/forward_body فقط بولی", [(await admin("POST", "/shops/update", { id: "shop-1", forward_sms: "x" })).s, (await admin("POST", "/shops/update", { id: "shop-1", forward_sms: true })).s], [400, 200]);
  ok("نسخه‌ی سرور", (await call("GET", "/config", { token: nt2 })).j.server_version, "2.3.0");

  // ===== نگهبان سلامت گوشی =====
  const sh1 = T.shops.find((x) => x.id === "shop-1"); const dv = () => T.devices.find((d) => d.id === (T.devices.find((x) => x.shop_id === "shop-1" && x.is_active)?.id));
  const hbH = (h) => call("POST", "/heartbeat", { token: nt2, body: { queue_size: 0, health: h } });
  const evH = T.order_events.length; notes.length = 0;
  await hbH({ battery: 80, charging: false, net: true, sms_perm: true, battery_opt: false });
  ok("سلامت: دستگاه سالم → ok و بدون رویداد", [T.devices.find((d) => d.health_status === "ok") ? 1 : 0, T.order_events.slice(evH).some((e) => e.event === "device.health")], [1, false]);
  await hbH({ battery: 80, net: true, sms_perm: false });
  const hev = T.order_events.slice(evH).filter((e) => e.event === "device.health");
  ok("سلامت: قطع دسترسی پیامک → رویداد device.health با علت و اعلان", [hev.length, hev[0]?.payload.health.status, hev[0]?.payload.health.issues, notes.some((n) => n.text.includes("نمی‌تواند پیامک بگیرد"))], [1, "bad", ["no_sms_perm"], true]);
  await hbH({ battery: 80, net: false, sms_perm: false });
  ok("سلامت: تکرار وضعیت bad اعلان/رویداد دوباره نمی‌سازد", T.order_events.slice(evH).filter((e) => e.event === "device.health").length, 1);
  await hbH({ battery: 80, net: true, sms_perm: true });
  ok("سلامت: بازگشت → رویداد recovered (status ok)", T.order_events.slice(evH).filter((e) => e.event === "device.health").at(-1).payload.health.status, "ok");
  ok("سلامت: ورودی مخرب پاک‌سازی می‌شود", (await hbH({ battery: "x", net: "yes", sms_perm: 1, evil: "<script>" })).s, 200);
  // offline/online
  const dd = T.devices.find((d) => d.health_status && d.shop_id === "shop-1" && d.is_active);
  const evO = T.order_events.length; dd.last_seen_at = new Date(Date.now() - 3 * 3600e3).toISOString(); dd.offline_notified = false; dd.platform = "android";
  sh1.forward_sms = false;
  await call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
  ok("آفلاین: رویداد device.offline برای ربات", T.order_events.slice(evO).filter((e) => e.event === "device.offline").length, 1);
  await call("GET", "/config", { token: nt2 });
  ok("آفلاین → با اولین درخواست رویداد device.online", T.order_events.slice(evO).filter((e) => e.event === "device.online").length, 1);

  // ===== اعلان صاحب ربات برای فوروارد پیامک =====
  const shF = T.shops.find((x) => x.id === "shop-1"); shF.forward_sms = true; shF.bot_username = "KingSalesBot"; resetRl();
  notes.length = 0; fetchMode = 200; await sms(nt2, "واریز 7,780,000 ریال");
  ok("اعلان فوروارد: صاحب می‌فهمد پیامک به ربات رفت", notes.some((n) => n.id === 1 && n.text.includes("به ربات <b>@KingSalesBot</b> فوروارد شد")), true);
  shF.forward_sms = false; notes.length = 0; await sms(nt2, "واریز 7,781,000 ریال");
  ok("اعلان فوروارد: با forward_sms خاموش خط ربات نیست", notes.some((n) => n.text.includes("فوروارد شد")), false);
  shF.forward_sms = true; resetRl(); notes.length = 0; fetchMode = 500;
  await sms(nt2, "واریز 7,782,000 ریال"); await sms(nt2, "واریز 7,783,000 ریال");
  ok("اعلان شکست: پیامک به ربات نرسید، فقط یک هشدار در ۱۰ دقیقه", notes.filter((n) => n.id === 1 && n.text.includes("نرسید")).length, 1);
  fetchMode = 200; for (const e of T.order_events) if (!e.delivered_at && !e.failed_at) e.next_attempt_at = iso();
  notes.length = 0; await call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
  ok("اعلان بازگشت: ارتباط ربات برقرار شد", notes.filter((n) => n.id === 1 && n.text.includes("برقرار شد")).length, 1);
  shF.forward_sms = false;

  // ===== ۱) تشخیص پیامک بانکی جعلی =====
  resetRl(); setSetting("require_balance_check", false); notes.length = 0;
  const tf1 = (await order(4440000)).j.order, tf2 = (await order(4450000)).j.order;
  const tfk = await sms(nt2, `واریز ${tf1.amount.toLocaleString("en-US")} ریال کارت 6037****1234 https://evil-bank.xyz/login`);
  ok("پیامک جعلی: لینک مشکوک → تأیید خودکار نمی‌شود و به بررسی دستی می‌رود", [tfk.j.status, tfk.j.match_result, T.orders.find((o) => o.id === tf1.id).status], ["needs_review", "suspicious", "pending"]);
  ok("پیامک جعلی: هشدار 🚨 با علت برای صاحب فروشگاه", notes.some((n) => n.id === 1 && n.text.includes("پیامک مشکوک") && n.text.includes("لینک")), true);
  ok("پیامک جعلی: audit با علت ثبت می‌شود", T.audit_log.some((a) => a.type === "sms_suspicious" && a.detail.reasons[0] === "contains_link"), true);
  const trk = await sms(nt2, `واریز ${tf2.amount.toLocaleString("en-US")} ریال کارت 6037****1234 رمز دوم کارت را وارد کنید`);
  ok("پیامک جعلی: درخواست رمز هم مشکوک", trk.j.match_result, "suspicious");
  const tfok = await sms(nt2, `واریز ${tf2.amount.toLocaleString("en-US")} ریال کارت 6037****1234`);
  ok("پیامک سالم همان مبلغ بعد از آن عادی تأیید می‌شود", tfok.j.match_result, "matched");
  T.settings.push({ key: "fake_sms_trusted_domains", value: ["mybank.ir"] }); const tf3 = (await order(4460000)).j.order;
  ok("دامنه‌ی مورد اعتماد: لینک مجاز → مشکوک نیست", (await sms(nt2, `واریز ${tf3.amount.toLocaleString("en-US")} ریال کارت 6037****1234 https://my.mybank.ir/x`)).j.match_result, "matched");
  T.settings.push({ key: "fake_sms_guard", value: false }); const tf4 = (await order(4470000)).j.order;
  ok("محافظ خاموش → پیامک لینک‌دار هم عادی بررسی می‌شود", (await sms(nt2, `واریز ${tf4.amount.toLocaleString("en-US")} ریال کارت 6037****1234 https://evil.xyz/z`)).j.match_result, "matched");
  T.settings = T.settings.filter((x) => !["fake_sms_guard", "fake_sms_trusted_domains"].includes(x.key));
  ok("تنظیم fake_sms_guard با اعتبارسنجی", [(await admin("POST", "/settings", { key: "fake_sms_guard", value: "yes" })).s, (await admin("POST", "/settings", { key: "fake_sms_trusted_domains", value: ["bad domain!"] })).s, (await admin("POST", "/settings", { key: "fake_sms_trusted_domains", value: ["bmi.ir"] })).s], [400, 400, 200]);

  // ===== ۲) حالت اضطراری فروش =====
  resetRl(); const shS = T.shops.find((x) => x.id === "shop-1"); shS.sales_mode = "auto"; shS.sales_paused = false; shS.webhook_url = shS.webhook_url ?? "https://bot.example.com/hook";
  const actD = T.devices.filter((d) => d.shop_id === "shop-1" && d.is_active); const keepSeen = actD.map((d) => d.last_seen_at); const keepHs = actD.map((d) => d.health_status);
  actD.forEach((d) => { d.last_seen_at = iso(); d.health_status = "ok"; d.offline_notified = false; });
  const evS = T.order_events.length; notes.length = 0;
  ok("فروش: با گوشی سالم باز است", [(await call("GET", "/orders/sales-status?shop_id=shop-1", { headers: { "x-api-key": "okey" } })).j.sales_open, (await order(5510000)).s], [true, 200]);
  actD.forEach((d) => { d.health_status = "bad"; });
  const st1 = await call("GET", "/orders/sales-status?shop_id=shop-1", { headers: { "x-api-key": "okey" } });
  ok("فروش: همه‌ی گوشی‌ها ناسالم → متوقف + دلیل", [st1.j.sales_open, st1.j.reason, T.orders.length > 0], [false, "no_healthy_device", true]);
  const blk = await order(5520000);
  ok("فروش: ساخت سفارش در توقف → 503 sales_paused", [blk.s, blk.j.error, !!blk.j.message_fa], [503, "sales_paused", true]);
  ok("فروش: رویداد sales.paused به ربات و اعلان صاحب فروشگاه (یک‌بار)", [T.order_events.slice(evS).filter((e) => e.event === "sales.paused").length, notes.filter((n) => n.id === 1 && n.text.includes("فروش")).length], [1, 1]);
  await call("GET", "/orders/sales-status?shop_id=shop-1", { headers: { "x-api-key": "okey" } });
  ok("فروش: چک دوباره رویداد تکراری نمی‌سازد", T.order_events.slice(evS).filter((e) => e.event === "sales.paused").length, 1);
  actD[0].health_status = "ok";
  ok("فروش: با برگشت یک گوشی سالم دوباره باز می‌شود (sales.resumed)", [(await order(5530000)).s, T.order_events.slice(evS).filter((e) => e.event === "sales.resumed").length], [200, 1]);
  actD.forEach((d) => { d.last_seen_at = new Date(Date.now() - 3 * 3600e3).toISOString(); });
  await call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
  ok("فروش: cron هم گوشی آفلاین را تشخیص و فروش را می‌بندد", T.shops.find((x) => x.id === "shop-1").sales_paused, true);
  shS.sales_mode = "open"; await call("GET", "/orders/sales-status?shop_id=shop-1", { headers: { "x-api-key": "okey" } });
  ok("فروش: حالت «همیشه باز» حتی با گوشی آفلاین", (await order(5540000)).s, 200);
  const upd = await admin("POST", "/shops/update", { id: "shop-1", sales_mode: "paused" });
  ok("فروش: مدیر دستی متوقف می‌کند (manual) و مقدار نامعتبر رد می‌شود", [upd.s, shS.sales_paused, shS.sales_pause_reason, (await admin("POST", "/shops/update", { id: "shop-1", sales_mode: "x" })).s], [200, true, "manual", 400]);
  await admin("POST", "/shops/update", { id: "shop-1", sales_mode: "auto" }); actD.forEach((d, i) => { d.last_seen_at = keepSeen[i]; d.health_status = keepHs[i] ?? "unknown"; }); shS.sales_paused = false; shS.sales_mode = "auto";

  // ===== ۳) گزارش روزانه/هفتگی =====
  resetRl(); notes.length = 0;
  const dg = await admin("POST", "/digest/send", { kind: "daily" });
  const dtxt = notes.filter((n) => n.id === 1 && n.text.includes("گزارش روزانه")).map((n) => n.text);
  ok("گزارش: ارسال فوری روزانه به تلگرام فروشگاه", [dg.s, dg.j.sent >= 1, dtxt.length >= 1, dtxt[0]?.includes("فروش تأییدشده"), dtxt[0]?.includes("پیامک مشکوک")], [200, true, true, true, true]);
  notes.length = 0; await admin("POST", "/digest/send", { kind: "weekly" });
  ok("گزارش: هفتگی با بهترین روز/میانگین", notes.some((n) => n.id === 1 && n.text.includes("گزارش هفتگی") && n.text.includes("میانگین روزانه")), true);
  ok("گزارش: ناظر/اپراتور اجازه ندارد", (await call("POST", "/admin/digest/send", { token: "op-jwt", body: {} })).s, 403);
  ok("تنظیم weekly_report با اعتبارسنجی", [(await admin("POST", "/settings", { key: "weekly_report", value: "x" })).s, (await admin("POST", "/settings", { key: "weekly_report", value: false })).s], [400, 200]);

  // ===== ۴) لینک/QR فعال‌سازی در API ربات =====
  resetRl(); const qa = await call("POST", "/orders/activation-codes", { body: { shop_id: "shop-1", label: "qr" }, headers: { "x-api-key": "okey" } });
  const qu = new URL(qa.j.pair_uri.replace("kingsms://", "https://x/"));
  ok("QR فعال‌سازی: pair_uri شامل آدرس https سرور و همان کد است", [qa.s, qa.j.pair_uri.startsWith("kingsms://pair?server="), qu.searchParams.get("code") === qa.j.code, qu.searchParams.get("server").startsWith("http"), qu.searchParams.get("server").includes("@")], [200, true, true, true, false]);
  const qp2 = await call("POST", "/pair", { body: { code: qu.searchParams.get("code").replace(/-/g, ""), name: "qr-phone", platform: "android" } });
  ok("QR فعال‌سازی: کد داخل لینک بدون خط‌تیره هم فعال می‌کند", [qp2.s, !!qp2.j.token], [200, true]);

  // ===== ۵) پشتیبان‌گیری و بازگردانی =====
  resetRl(); T.settings.push({ key: "last_daily_report", value: "x" });
  const bkr = await admin("GET", "/backup");
  const bj = JSON.stringify(bkr.j);
  ok("پشتیبان: دانلود بدون هیچ راز، توکن، هش یا وب‌هوک", [bkr.s, bkr.j.format, bj.includes("api_key"), bj.includes("webhook"), bj.includes("token_hash"), bj.includes("code_hash"), "last_daily_report" in bkr.j.settings, bkr.j.shops.length >= 1], [200, "king-sms-backup", false, false, false, false, false, true]);
  ok("پشتیبان: فقط مالک کل (اپراتور/مدیر فروشگاه رد می‌شود)", [(await admin("GET", "/backup", undefined, "op-jwt")).s, (await admin("GET", "/backup", undefined, "sa-jwt")).s], [403, 403]);
  ok("پشتیبان: بدون Step-up رد می‌شود", (await admin("GET", "/backup", undefined, "owner-jwt", true)).j.error, "stepup_required");
  const mod = JSON.parse(JSON.stringify(bkr.j));
  mod.settings.order_ttl_minutes = 45; mod.settings.evil_secret = "x"; mod.settings.order_ttl_minutes_bad = 1; mod.settings.fake_sms_guard = "notbool";
  mod.shops.push({ name: "فروشگاه بازگردانی", bot_username: "RestoredBot", sales_mode: "paused" }); mod.allowed_senders.push({ sender: "NEWBANK1", label: "جدید" });
  const prev = await admin("POST", "/restore", { backup: mod, mode: "preview" }), ttlBefore = T.settings.find((x) => x.key === "order_ttl_minutes")?.value;
  ok("بازگردانی: پیش‌نمایش چیزی نمی‌نویسد و طرح را نشان می‌دهد", [prev.s, prev.j.preview, prev.j.plan.shops_new, prev.j.plan.settings_skipped.includes("fake_sms_guard"), prev.j.plan.settings_skipped.includes("evil_secret"), T.shops.some((x) => x.name === "فروشگاه بازگردانی"), T.settings.find((x) => x.key === "order_ttl_minutes")?.value === ttlBefore], [200, true, ["فروشگاه بازگردانی"], true, true, false, true]);
  const app = await admin("POST", "/restore", { backup: mod, mode: "apply" });
  const nsh = T.shops.find((x) => x.name === "فروشگاه بازگردانی");
  ok("بازگردانی: اعمال تنظیمات معتبر، فروشگاه جدید (بدون وب‌هوک/کلید) و فرستنده", [app.s, T.settings.find((x) => x.key === "order_ttl_minutes").value, nsh?.bot_username, nsh?.sales_mode, nsh?.webhook_url ?? null, nsh?.api_key_hash ?? null, T.allowed_senders.some((x) => x.sender === "NEWBANK1")], [200, 45, "RestoredBot", "paused", null, null, true]);
  ok("بازگردانی: تنظیم نامعتبر/راز اعمال نمی‌شود و audit ثبت می‌شود", [T.settings.some((x) => x.key === "evil_secret"), T.settings.find((x) => x.key === "fake_sms_guard")?.value === "notbool", T.audit_log.some((a) => a.type === "restore_applied")], [false, false, true]);
  ok("بازگردانی: فایل نامعتبر 400", [(await admin("POST", "/restore", { backup: { format: "x" }, mode: "apply" })).j.error, (await admin("POST", "/restore", { backup: null })).s], ["not_a_backup", 400]);
  T.settings = T.settings.filter((x) => x.key !== "order_ttl_minutes" || true);

  // ===== پنل مدیریت: ورود با شماره + کد مدیر =====
  const PA = req("./panel_auth.ts"); const clrRl = () => { for (const k of Object.keys(RL)) if (k.startsWith("plogin") || k.startsWith("stepup:")) delete RL[k]; };
  const CODE0 = "AD-TEST-ABCD-2345";
  T.panel_admins.push({ id: "pa-1", phone: "09146584153", name: "مالک", role: "owner", shop_id: null, code_hash: await PA.hashCode(CODE0), must_change: true, is_active: true, failed_count: 0, locked_until: null, created_at: iso() });
  const plog = (phone, code) => { for (const k of Object.keys(RL)) if (k.startsWith("plogin:ip")) delete RL[k]; return call("POST", "/admin/panel/login", { body: { phone, code } }); };
  const pq1 = await plog("09146584153", "AD-WRONG-WRONG-2222"), pq2 = await plog("09999999999", "AD-WRONG-WRONG-2222"), pq3 = await plog("abc", "x");
  ok("پنل: کد غلط، شماره ناشناس و شماره نامعتبر پاسخ یکسان دارند", [pq1.s, pq1.j.error, pq2.s, pq2.j.error, pq3.s, pq3.j.error], [403, "bad_credentials", 403, "bad_credentials", 403, "bad_credentials"]);
  clrRl(); for (let i = 0; i < 3; i++) await plog("09146584153", "AD-WRONG-WRONG-2222");
  const plk = [];
  for (let i = 0; i < 2; i++) plk.push((await plog("09146584153", "AD-WRONG-WRONG-2222")).s);
  const plkc = await plog("09146584153", CODE0);
  ok("پنل: پنج شکست → قفل ۱۵ دقیقه‌ای (حتی با کد درست)", [plk, plkc.s, plkc.j.error], [[403, 423], 423, "locked"]);
  T.panel_admins[0].locked_until = null; T.panel_admins[0].failed_count = 0; clrRl();
  const pokL = await plog("۰۹۱۴۶۵۸۴۱۵۳", "ad test abcd 2345");
  ok("پنل: ورود با ارقام فارسی و کد بدون حساسیت به حروف/خط‌تیره", [pokL.s, !!pokL.j.token, pokL.j.must_change, pokL.j.role], [200, true, true, "owner"]);
  const PT = pokL.j.token;
  ok("پنل: /admin/me نقش و نشان‌ی پنل را می‌دهد (بدون افشای شماره کامل)", [(await call("GET", "/admin/me", { token: PT })).j.panel, (await call("GET", "/admin/me", { token: PT })).j.email.includes("09146584153")], [true, false]);
  ok("پنل: تا تغییر کد اولیه، بقیه‌ی مسیرها قفل است", [(await call("GET", "/admin/overview", { token: PT })).j.error, (await call("GET", "/admin/overview", { token: PT })).s], ["must_change_code", 403]);
  ok("پنل: نشست جعلی/دستکاری‌شده رد می‌شود", [(await call("GET", "/admin/me", { token: PT.slice(0, -2) + "00" })).s, (await call("GET", "/admin/me", { token: "ps1.x.1.y.z" })).s], [401, 401]);
  clrRl();
  ok("تغییر کد: کد قبلی غلط → 403", (await call("POST", "/admin/panel/change-code", { token: PT, body: { old_code: "nope", new_code: "My-Strong-Code-77" } })).s, 403);
  ok("تغییر کد: کد ضعیف → 400", [(await call("POST", "/admin/panel/change-code", { token: PT, body: { old_code: CODE0, new_code: "aaaaaaaaaaaa" } })).j.error, (await call("POST", "/admin/panel/change-code", { token: PT, body: { old_code: CODE0, new_code: "short" } })).s], ["weak_code", 400]);
  const pcc = await call("POST", "/admin/panel/change-code", { token: PT, body: { old_code: CODE0, new_code: "My-Strong-Code-77" } });
  ok("تغییر کد: موفق، نشست جدید می‌دهد و نشست قبلی باطل می‌شود", [pcc.s, !!pcc.j.token, (await call("GET", "/admin/me", { token: PT })).s, (await call("GET", "/admin/me", { token: pcc.j.token })).j.must_change], [200, true, 401, false]);
  ok("تغییر کد: کد قدیمی دیگر کار نمی‌کند و جدید کار می‌کند", [(await plog("09146584153", CODE0)).s, (await plog("09146584153", "My-Strong-Code-77")).s], [403, 200]);
  const OT = pcc.j.token; const OCODE = "My-Strong-Code-77";
  const pstep = async (tok, code) => { clrRl(); return (await call("POST", "/admin/stepup", { token: tok, body: { password: code } })).j.token; };
  const padm = async (tok, code, m, p, b) => call(m, "/admin" + p, { body: b, token: tok, headers: { "x-stepup": (await pstep(tok, code)) ?? "" } });
  ok("پنل: عملیات حساس بدون Step-up رد می‌شود (و با کد مدیر مجاز)", [(await call("POST", "/admin/panel-admins", { token: OT, body: { phone: "09120000001", role: "viewer" } })).j.error, (await pstep(OT, OCODE)) ? "ok" : "no", await pstep(OT, "bad-bad-bad-bad")], ["stepup_required", "ok", undefined]);
  ok("پنل: MFA برای مدیر پنل پشتیبانی نمی‌شود", (await call("POST", "/admin/mfa/setup", { token: OT, body: { password: OCODE } })).s, 409);
  clrRl();
  // --- مدیریت مدیران
  const pcr = await padm(OT, OCODE, "POST", "/panel-admins", { phone: "09926878033", name: "دوم", role: "owner" });
  ok("مدیران: ساخت مدیر جدید → کد یک‌بار برمی‌گردد و ذخیره‌ی متن ساده نیست", [pcr.s, /^AD-/.test(pcr.j.code), JSON.stringify(T.panel_admins).includes(pcr.j.code), T.panel_admins.at(-1).code_hash.startsWith("pbkdf2$")], [200, true, false, true]);
  ok("مدیران: شماره تکراری 409، نامعتبر 400، نقش نامعتبر 400", [(await padm(OT, OCODE, "POST", "/panel-admins", { phone: "09926878033", role: "viewer" })).s, (await padm(OT, OCODE, "POST", "/panel-admins", { phone: "123", role: "viewer" })).s, (await padm(OT, OCODE, "POST", "/panel-admins", { phone: "09120000002", role: "god" })).s], [409, 400, 400]);
  const pl2 = await plog("09926878033", pcr.j.code);
  ok("مدیران: مدیر جدید با کد اختصاصی وارد می‌شود و باید کد را عوض کند", [pl2.s, pl2.j.must_change], [200, true]);
  const pvw = await padm(OT, OCODE, "POST", "/panel-admins", { phone: "09120000003", name: "ناظر", role: "viewer" });
  const pvl = await plog("09120000003", pvw.j.code); const pvc = await call("POST", "/admin/panel/change-code", { token: pvl.j.token, body: { old_code: pvw.j.code, new_code: "Viewer-Code-12345" } });
  ok("مدیران: ناظر به لیست مدیران/ساخت مدیر دسترسی ندارد", [(await call("GET", "/admin/panel-admins", { token: pvc.j.token })).s, (await call("POST", "/admin/panel-admins", { token: pvc.j.token, body: { phone: "09120000009", role: "owner" } })).s], [403, 403]);
  const plst = await call("GET", "/admin/panel-admins", { token: OT });
  ok("مدیران: لیست بدون هش/کد", [plst.j.items.length, JSON.stringify(plst.j).includes("pbkdf2"), JSON.stringify(plst.j).includes("code_hash")], [3, false, false]);
  const secondId = plst.j.items.find((x) => x.phone === "09926878033").id, ownerId = plst.j.items.find((x) => x.phone === "09146584153").id;
  ok("مدیران: مالک خودش را نمی‌تواند غیرفعال/پایین‌تر/حذف کند", [(await padm(OT, OCODE, "POST", "/panel-admins/update", { id: ownerId, is_active: false })).j.error, (await padm(OT, OCODE, "POST", "/panel-admins/update", { id: ownerId, role: "viewer" })).j.error, (await padm(OT, OCODE, "POST", "/panel-admins/delete", { id: ownerId })).j.error], ["last_owner", "last_owner", "cannot_delete_self"]);
  const prs = await padm(OT, OCODE, "POST", "/panel-admins/reset", { id: secondId });
  ok("مدیران: ریست کد → نشست‌های قبلی باطل، کد جدید مجبور به تغییر", [(await call("GET", "/admin/me", { token: pl2.j.token })).s, (await plog("09926878033", pcr.j.code)).s, (await plog("09926878033", prs.j.code)).j.must_change], [401, 403, true]);
  await padm(OT, OCODE, "POST", "/panel-admins/update", { id: secondId, is_active: false });
  ok("مدیران: غیرفعال‌کردن → ورود رد می‌شود", (await plog("09926878033", prs.j.code)).s, 403);
  await padm(OT, OCODE, "POST", "/panel-admins/update", { id: secondId, is_active: true, role: "shop_admin", shop_id: "shop-1" });
  ok("مدیران: نقش و فروشگاه تغییر می‌کند", [T.panel_admins.find((x) => x.id === secondId).role, T.panel_admins.find((x) => x.id === secondId).shop_id], ["shop_admin", "shop-1"]);
  ok("مدیران: حذف", [(await padm(OT, OCODE, "POST", "/panel-admins/delete", { id: secondId })).s, T.panel_admins.some((x) => x.id === secondId)], [200, false]);
  ok("ممیزی: ورودها و تغییرات ثبت می‌شوند و شماره ماسک است", [T.audit_log.some((a) => a.type === "panel_login_ok"), JSON.stringify(T.audit_log).includes("09146584153")], [true, false]);

  // سازگاری هش پایتونِ seed با تأییدکننده‌ی سرور (کد از متغیر محیطی؛ در CI نیست → رد می‌شود)
  { const sp = process.env.KS_SEED_CHECK; if (sp) { const [ph, code] = sp.split(" "); const sql = require("fs").readFileSync("supabase/seed_admins.sql", "utf8"); const h = new RegExp(`'${ph}'[^\\n]*'(pbkdf2\\$[^']+)'`).exec(sql)?.[1]; ok("seed: هش پایتون با verifyCode سرور سازگار است", [await PA.verifyCode(code, h), await PA.verifyCode(code + "x", h)], [true, false]); } }

  // ===== پنل: پیامک‌های فوروارد‌شده به ربات + مشتریان =====
  const fwd = await call("GET", "/admin/forwarded", { token: "owner-jwt" });
  ok("فوروارد‌شده‌ها: لیست با وضعیت تحویل و شمارنده (بدون متن خام)", [fwd.s, fwd.j.items.length > 0, !!fwd.j.counts, fwd.j.items.some((x) => "body" in x.sms)], [200, true, true, false]);
  const evF = T.order_events.find((e) => e.event === "sms.received"); evF.delivered_at = null; evF.failed_at = iso(); evF.attempts = 8;
  const fld = await call("GET", "/admin/forwarded?state=failed", { token: "owner-jwt" });
  ok("فوروارد‌شده‌ها: فیلتر ناموفق", [fld.j.items.every((x) => x.state === "failed"), fld.j.items.some((x) => x.id === evF.id)], [true, true]);
  fetchMode = 200; const rtr = await admin("POST", "/forwarded/retry", { id: evF.id });
  ok("فوروارد‌شده‌ها: ارسال دوباره (retry) موفق و تحویل می‌شود", [rtr.s, evF.failed_at, !!evF.delivered_at], [200, null, true]);
  ok("فوروارد‌شده‌ها: retry رویداد تحویل‌شده/ناموجود رد می‌شود", [(await admin("POST", "/forwarded/retry", { id: evF.id })).s, (await admin("POST", "/forwarded/retry", { id: 99999999 })).s, (await call("POST", "/admin/forwarded/retry", { token: "op-jwt", body: { id: evF.id } })).s], [409, 404, 403]);
  T.settings.find((x) => x.key === "auto_confirm_max_amount")?.value;
  for (const [r, a] of [["cust-A", 3100000], ["cust-A", 3200000], ["cust-B", 3300000]]) await order(a, { ref: r + "-" + a });
  T.orders.filter((o) => String(o.ref).startsWith("cust-A")).forEach((o, i) => { o.ref = "cust-A"; if (i === 0) { o.status = "confirmed"; o.confirmed_at = iso(); o.card_last4 = "1234"; } });
  const cus = await call("GET", "/admin/customers?q=cust-a", { token: "owner-jwt" });
  ok("مشتریان: جمع‌بندی سفارش/پرداخت هر ref و جستجو", [cus.j.items.length, cus.j.items[0].ref, cus.j.items[0].orders, cus.j.items[0].confirmed, cus.j.items[0].confirmed_amount > 0, cus.j.items[0].cards], [1, "cust-A", 2, 1, true, ["1234"]]);
  const cuor = await call("GET", "/admin/customers/orders?ref=cust-A", { token: "owner-jwt" });
  ok("مشتریان: سفارش‌های یک مشتری", [cuor.j.items.length, cuor.j.items.every((x) => !("ref" in x))], [2, true]);
  resetRl(); for (const k of Object.keys(RL)) delete RL[k];
  ok("مشتریان: بدون توکن 401 و ref خالی 400", [(await call("GET", "/admin/customers")).s, (await call("GET", "/admin/customers/orders", { token: "owner-jwt" })).s], [401, 400]);

  // ===== رادار پشتیبانی، پیش‌بینی سکوت، هشدار پیامک معطل‌مانده =====
  {
    resetRl(); for (const k of Object.keys(RL)) delete RL[k];
    const cr = () => call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
    const tehHour = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hour12: false })) % 24, quiet = tehHour >= 1 && tehHour < 7;
    const mk = (min) => new Date(Date.now() - min * 60e3).toISOString();
    const dev = { id: "dev-sil", short_id: "dsil0001", shop_id: "shop-1", name: "گوشی-سکوت", platform: "android", is_active: true, last_seen_at: mk(1), heartbeat_interval_sec: 900, health: { battery: 80, charging: false, net: false, sms_perm: true, battery_opt: false, notif_perm: true }, health_status: "bad", silence_notified: false, offline_notified: false };
    T.devices.push(dev);
    for (let i = 0; i < 20; i++) T.sms_messages.push({ id: "sil-" + i, short_id: "sil0000" + i, shop_id: "shop-1", device_id: "dev-sil", sender: "BANKNAME", status: "recorded", match_result: null, order_id: null, received_at: mk(20 + (19 - i) * 2), server_received_at: mk(20 + (19 - i) * 2), created_at: mk(20 + (19 - i) * 2) });
    notes.length = 0; await cr();
    const sil = notes.filter((n) => n.id === 1 && n.text.includes("سکوت مشکوک") && n.text.includes("گوشی-سکوت"));
    ok("سکوت: ریتم ۲ دقیقه‌ای و ۲۰ دقیقه مکث → هشدار با علت (اینترنت) [ساعت خاموشی تهران: بی‌صدا]", quiet ? [sil.length, dev.silence_notified] : [sil.length, dev.silence_notified, sil[0]?.text.includes("اینترنت")], quiet ? [0, false] : [1, true, true]);
    notes.length = 0; await cr();
    ok("سکوت: هشدار تکراری نمی‌آید", notes.filter((n) => n.text.includes("گوشی-سکوت") && n.text.includes("سکوت مشکوک")).length, 0);
    T.sms_messages.push({ id: "sil-new", short_id: "silnew00", shop_id: "shop-1", device_id: "dev-sil", sender: "BANKNAME", status: "recorded", received_at: mk(0), server_received_at: mk(0), created_at: mk(0) }); await cr();
    ok("سکوت: با رسیدن پیامک جدید پرچم پاک می‌شود", dev.silence_notified, false);

    T.sms_messages.push({ id: "stuck-1", short_id: "stuck001", shop_id: "shop-1", device_id: "dev-sil", sender: "BANKNAME", status: "needs_review", match_result: "unmatched", order_id: null, parsed_amount: 7700000, received_at: mk(25), server_received_at: mk(25), created_at: mk(25), review_alerted: false });
    notes.length = 0; await cr();
    const stk = notes.filter((n) => n.id === 1 && n.text.includes("منتظر تعیین‌تکلیف") && n.text.includes("stuck001"));
    ok("پیامک معطل‌مانده ۲۵ دقیقه‌ای → هشدار تلگرام و پرچم", [stk.length, T.sms_messages.find((x) => x.id === "stuck-1").review_alerted], [1, true]);
    notes.length = 0; await cr();
    ok("پیامک معطل‌مانده: فقط یک‌بار هشدار", notes.filter((n) => n.text.includes("stuck001")).length, 0);

    const rd = await call("GET", "/admin/radar", { token: "owner-jwt" });
    const stuckRow = rd.j.items.find((x) => x.id === "stuck-1");
    ok("رادار: ساختار پاسخ و پیامک معطل‌مانده قرمز", [rd.s, Array.isArray(rd.j.items), Array.isArray(rd.j.devices), stuckRow?.level, stuckRow?.code, rd.j.summary.bad >= 1], [200, true, true, "bad", "stuck_review", true]);
    const rdDev = rd.j.devices.find((x) => x.id === "dev-sil");
    ok("رادار: وضعیت دستگاه (ریتم معمول؛ آنلاین و غیرساکت → بدون علت)", [rdDev?.typical_sec, rdDev?.silent, rdDev?.online, rdDev?.cause_fa], [120, false, true, null]);
    dev.last_seen_at = mk(300); T.sms_messages.splice(T.sms_messages.findIndex((x) => x.id === "sil-new"), 1);
    const rd2 = (await call("GET", "/admin/radar", { token: "owner-jwt" })).j.devices.find((x) => x.id === "dev-sil");
    ok("رادار: دستگاه ساکتِ آفلاین/بی‌اینترنت → silent و علت فارسی", [rd2.silent, typeof rd2.cause_fa, rd2.cause_fa.includes("اینترنت")], [true, "string", true]);
    ok("رادار: اپراتور می‌بیند، بدون توکن 401", [(await call("GET", "/admin/radar", { token: "op-jwt" })).s, (await call("GET", "/admin/radar")).s], [200, 401]);
    ok("رادار: بدون متن خام پیامک", JSON.stringify(rd.j).includes("body_enc"), false);
    T.devices.splice(T.devices.indexOf(dev), 1);
  }

  // ===== گوشی پشتیبان (failover)، شب‌پاس، راهنمای هوشمند، نمره‌ی سلامت و مدال =====
  {
    resetRl(); for (const k of Object.keys(RL)) delete RL[k];
    const cr = () => call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
    const hr = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hour12: false })) % 24, night = hr >= 23 || hr < 7, quiet = (hr >= 1 && hr < 7);
    const mk = (min) => new Date(Date.now() - min * 60e3).toISOString();
    const GOOD = { battery: 90, charging: true, net: true, sms_perm: true, battery_opt: false, notif_perm: true };
    T.shops.push({ id: "shop-fo", name: "فروشگاه-فیل", is_active: true, created_at: "2026-01-01" });
    const dp = { id: "dev-p", short_id: "dp000001", shop_id: "shop-fo", name: "اصلی-فیل", platform: "android", is_active: true, last_seen_at: mk(1), heartbeat_interval_sec: 900, health: { ...GOOD, net: false }, health_status: "bad", silence_notified: false, is_backup: false, offline_notified: false };
    const dbk = { id: "dev-b", short_id: "db000001", shop_id: "shop-fo", name: "پشتیبان-فیل", platform: "android", is_active: true, last_seen_at: mk(1), heartbeat_interval_sec: 900, health: GOOD, health_status: "ok", silence_notified: false, is_backup: true, offline_notified: false };
    T.devices.push(dp, dbk);
    for (let i = 0; i < 20; i++) T.sms_messages.push({ id: "fo-" + i, short_id: "fo00000" + i, shop_id: "shop-fo", device_id: "dev-p", sender: "BANKNAME", status: "recorded", received_at: mk(20 + (19 - i) * 2), server_received_at: mk(20 + (19 - i) * 2), created_at: mk(20 + (19 - i) * 2) });
    notes.length = 0; await cr();
    const fo = notes.filter((n) => n.id === 1 && n.text.includes("گوشی پشتیبان وارد عمل شد") && n.text.includes("پشتیبان-فیل"));
    ok("پشتیبان: همه‌ی اصلی‌ها افتاده + پشتیبان سالم → اعلام failover [ساعت خاموشی: بی‌صدا]", quiet ? fo.length : [fo.length, T.settings.find((x) => x.key === "failover_active:shop-fo")?.value], quiet ? 0 : [1, true]);
    ok("پشتیبان: خودش هشدار سکوت نمی‌گیرد", [dbk.silence_notified, notes.some((n) => n.text.includes("سکوت مشکوک") && n.text.includes("پشتیبان-فیل"))], [false, false]);
    notes.length = 0; await cr();
    ok("پشتیبان: اعلام تکراری نمی‌آید", notes.filter((n) => n.text.includes("گوشی پشتیبان وارد عمل شد")).length, 0);
    dp.health = GOOD; dp.health_status = "ok"; T.sms_messages.push({ id: "fo-new", short_id: "fonew000", shop_id: "shop-fo", device_id: "dev-p", sender: "BANKNAME", status: "recorded", received_at: mk(0), server_received_at: mk(0), created_at: mk(0) });
    notes.length = 0; await cr();
    ok("پشتیبان: با برگشت گوشی اصلی پیام «برگشت» می‌آید", quiet ? true : [notes.some((n) => n.text.includes("گوشی اصلی برگشت")), T.settings.find((x) => x.key === "failover_active:shop-fo")?.value], quiet ? true : [true, false]);
    ok("دستگاه: set_backup/unset_backup و ممیزی", [(await admin("POST", "/device", { id: "dev-b", action: "unset_backup" })).s, dbk.is_backup, (await admin("POST", "/device", { id: "dev-b", action: "set_backup" })).s, dbk.is_backup, T.audit_log.some((a) => a.type === "device_set_backup")], [200, false, 200, true, true]);
    ok("دستگاه: اپراتور نمی‌تواند پشتیبان تعیین کند", (await call("POST", "/admin/device", { token: "op-jwt", body: { id: "dev-b", action: "set_backup" } })).s, 403);

    // شب‌پاس
    ok("شب‌پاس: تنظیم با اعتبارسنجی", [(await admin("POST", "/settings", { key: "night_pass", value: true })).s, (await admin("POST", "/settings", { key: "night_pass_min_amount", value: -1 })).s, (await admin("POST", "/settings", { key: "night_pass_min_amount", value: 100000000 })).s], [200, 400, 200]);
    T.sms_messages.push({ id: "np-small", short_id: "npsmall0", shop_id: "shop-1", device_id: "dev-sil", sender: "BANKNAME", status: "needs_review", match_result: "unmatched", parsed_amount: 1000000, received_at: mk(40), server_received_at: mk(40), created_at: mk(40), review_alerted: false },
      { id: "np-big", short_id: "npbig000", shop_id: "shop-1", device_id: "dev-sil", sender: "BANKNAME", status: "needs_review", match_result: "unmatched", parsed_amount: 200000000, received_at: mk(40), server_received_at: mk(40), created_at: mk(40), review_alerted: false });
    notes.length = 0; await cr();
    const bySid = (sid) => notes.some((n) => n.id === 1 && n.text.includes(sid));
    ok("شب‌پاس: شب فقط مبلغ بزرگ هشدار می‌گیرد؛ روز هر دو", night ? [bySid("npbig000"), bySid("npsmall0")] : [bySid("npbig000"), bySid("npsmall0")], night ? [true, false] : [true, true]);
    await admin("POST", "/settings", { key: "night_pass", value: false });

    // راهنمای هوشمند + نمره + نام فروشگاه
    T.orders.push({ id: "ord-near", short_id: "nearx001", shop_id: "shop-1", status: "pending", expected_amount: 7650000, ref: "zz", created_at: iso(), expires_at: new Date(Date.now() + 3600e3).toISOString() });
    const rd = (await call("GET", "/admin/radar", { token: "owner-jwt" })).j;
    const st1 = rd.items.find((x) => x.id === "stuck-1"), okRow = rd.items.find((x) => x.level === "ok");
    ok("راهنمای هوشمند: نزدیک‌ترین سفارش پیشنهاد می‌شود", [st1?.hint?.suggest_order?.short_id, st1?.hint?.suggest_order?.diff, st1?.hint?.reason_fa.includes("nearx001")], ["nearx001", 50000, true]);
    ok("راهنمای هوشمند: ردیف سالم hint ندارد و نام فروشگاه می‌آید", [okRow ? okRow.hint : null, typeof st1?.shop_name], [null, "string"]);
    ok("نمره‌ی سلامت در رادار", [Number.isInteger(rd.score.score), rd.score.score >= 0 && rd.score.score <= 100, typeof rd.score.grade_fa], [true, true, "string"]);
    ok("رادار: دستگاه پشتیبان مشخص است", rd.devices.some((d) => d.id === "dev-b" ? d.is_backup === true : true) && rd.devices.every((d) => typeof d.is_backup === "boolean"), true);
    notes.length = 0; await admin("POST", "/digest/send", { kind: "weekly" });
    ok("گزارش هفتگی: نمره‌ی سلامت دارد", notes.some((n) => n.id === 1 && n.text.includes("گزارش هفتگی") && n.text.includes("نمره‌ی سلامت فروشگاه")), true);
    T.devices.splice(T.devices.indexOf(dp), 1); T.devices.splice(T.devices.indexOf(dbk), 1);
  }

  // ===== کانال‌های خروجی، قالب پیام، سیم‌کارت، تاریخچه‌ی باتری =====
  {
    resetRl(); const Hh = { battery: 60, charging: false, net: true, sms_perm: true, battery_opt: false, notif_perm: true };
    const pc = (await admin("POST", "/newcode", {})).j.code, T3 = (await call("POST", "/pair", { body: { code: pc, name: "گوشی-کانال", platform: "android" } })).j.token;
    setSetting("require_balance_check", false);
    const hb = () => call("POST", "/heartbeat", { token: T3, body: { health: Hh, sims: [{ slot: 2, label: "شخصی" }, { slot: 1, label: "<b>فروشگاه</b>", carrier: "همراه اول" }, { slot: 3 }], queue_size: 0 } });
    ok("heartbeat: سیم‌کارت‌ها پاک‌سازی و ذخیره می‌شود", [(await hb()).s, T.devices.find((d) => d.name === "گوشی-کانال").sims.map((x) => x.slot + ":" + x.label)], [200, ["1:bفروشگاه/b", "2:شخصی"]]);
    await hb(); ok("heartbeat: تاریخچه‌ی باتری؛ نمونه‌ی زیر ۱۰ دقیقه تکرار نمی‌شود", T.devices.find((d) => d.name === "گوشی-کانال").health_hist.length, 1);
    const rdv = (await admin("GET", "/radar")).j.devices.find((d) => d.name === "گوشی-کانال");
    ok("رادار: سیم‌ها و تاریخچه‌ی باتری گوشی", [rdv?.sims.length, rdv?.hist.length, rdv?.hist[0].b], [2, 1, 60]);

    const SL = "https://hooks.slack.com/services/T000/B000/SECRETKEY";
    ok("کانال: http رد می‌شود", (await admin("POST", "/channels", { shop_id: "shop-1", kind: "webhook", name: "x", url: "http://example.com/h" })).j.error, "https_required");
    ok("کانال: Slack با میزبان غیر Slack رد می‌شود", (await admin("POST", "/channels", { shop_id: "shop-1", kind: "slack", name: "x", url: "https://evil.com/services/a" })).j.error, "slack_url_required");
    ok("کانال: آدرس داخلی (SSRF) رد می‌شود", (await admin("POST", "/channels", { shop_id: "shop-1", kind: "webhook", name: "x", url: "https://10.0.0.5/h" })).j.error, "private_host");
    ok("کانال: قالب با جانگهدار ناشناخته رد می‌شود", (await admin("POST", "/channels", { shop_id: "shop-1", kind: "bark", name: "x", url: "https://api.day.app/K", template: "{{hack}}" })).j.error, "unknown_placeholder");
    ok("کانال: اپراتور اجازه ندارد", (await admin("POST", "/channels", { shop_id: "shop-1", kind: "bark", name: "x", url: "https://api.day.app/K" }, "op-jwt")).s, 403);
    const c1 = (await admin("POST", "/channels", { shop_id: "shop-1", kind: "slack", name: "اسلک مدیریت", url: SL, template: "{{status}} {{amount}} {{sender}}{{sim}}", filters: { statuses: ["confirmed"] } })).j;
    const c2 = (await admin("POST", "/channels", { shop_id: "shop-1", kind: "webhook", name: "وب‌هوک حسابداری", url: "https://acc.example.ir/in", template: "{{sender}} :: {{body}}" })).j;
    ok("کانال: ساخت", [c1.ok, c2.ok], [true, true]);
    const lst = (await admin("GET", "/channels")).j;
    ok("کانال: فهرست فقط نام میزبان دارد، نه آدرس/کلید", [lst.items.find((x) => x.name === "اسلک مدیریت").host, JSON.stringify(lst).includes("SECRETKEY"), JSON.stringify(lst).includes("url_enc")], ["hooks.slack.com", false, false]);
    ok("کانال: رمزنگاری در دیتابیس", T.shop_channels.every((x) => !x.url_enc.includes("SECRETKEY") && !x.url_enc.includes("acc.example")), true);

    fetchLog.length = 0; fetchMode = 200; resetRl();
    await order(1500000); const s1 = await sms(T3, "واریز 1,500,000 ریال", { sim_slot: 2 });
    const sl = fetchLog.find((f) => f.url === SL), wh = fetchLog.find((f) => f.url === "https://acc.example.ir/in");
    ok("پخش: پیامک تأییدشده به Slack (فیلتر وضعیت) با قالب و سیم", [s1.j.status, !!sl, JSON.parse(sl?.init.body ?? "{}").text], ["confirmed", true, "✅ تأیید شد 1,500,000 ریال BANKNAME · 📶 سیم 2"]);
    ok("پخش: متن پیامک در Slack نیست و ریدایرکت دستی", [JSON.stringify(sl?.init.body ?? "").includes("واریز"), sl?.init.redirect], [false, "manual"]);
    ok("پخش: وب‌هوک عمومی متن را طبق قالب می‌گیرد", JSON.parse(wh?.init.body ?? "{}").text.startsWith("BANKNAME :: واریز 1,500,000"), true);
    ok("سیم‌کارت: ذخیره در پیامک (نامعتبر → null)", [T.sms_messages.find((m) => m.short_id === s1.j.short_id || m.id === s1.j.id)?.sim_slot ?? T.sms_messages.at(-1).sim_slot, (await sms(T3, "واریز 9,100 ریال", { sim_slot: 7 })).s], [2, 200]);
    ok("سیم‌کارت: مقدار نامعتبر ذخیره نمی‌شود", T.sms_messages.at(-1).sim_slot, null);
    fetchLog.length = 0; await sms(T3, "واریز 777,000 ریال");
    ok("پخش: فیلتر وضعیت — پیامک بی‌سفارش به Slack نمی‌رود", fetchLog.some((f) => f.url === SL), false);
    fetchLog.length = 0; await sms(T3, "رمز یکبار مصرف شما 654321 است کارت 6037-9912-3456-7890");
    const otpBody = JSON.stringify(fetchLog.find((f) => f.url === "https://acc.example.ir/in")?.init.body ?? "");
    ok("پخش: رمز یک‌بارمصرف نه در متن و نه در مبلغ/فراداده‌ی وب‌هوک می‌آید", [otpBody.includes("654321"), otpBody.includes("7890"), otpBody.includes("🔒")], [false, false, true]);
    notes.length = 0; await sms(T3, "رمز یکبار مصرف شما 112233 است"); ok("فید تلگرام: عدد رمز به‌عنوان مبلغ هم نشان داده نمی‌شود", notes.some((n) => n.text.includes("112233") || n.text.includes("112,233")), false);

    { const g = (await admin("POST", "/channels", { shop_id: "shop-1", kind: "webhook", name: "شیت", url: "https://script.google.com/macros/s/AKfy/exec?k=abc" })).j; fetchMode = 302;
      const r302 = await admin("POST", "/channels/test", { id: g.id }); fetchMode = 200; await admin("POST", "/channels/delete", { id: g.id });
      ok("کانال Google Apps Script: پاسخ ۳۰۲ پس از اجرا موفق حساب می‌شود (فقط برای script.google.com)", r302.j.delivered, true);
      const o2 = (await admin("POST", "/channels", { shop_id: "shop-1", kind: "webhook", name: "x", url: "https://acc.example.ir/redir" })).j; fetchMode = 302; const rr = await admin("POST", "/channels/test", { id: o2.id }); fetchMode = 200; await admin("POST", "/channels/delete", { id: o2.id });
      ok("کانال: ۳۰۲ برای میزبان‌های دیگر شکست است", rr.j.delivered, false); }
    const tst = await admin("POST", "/channels/test", { id: c1.id }); ok("کانال: تست اتصال", [tst.j.delivered], [true]);
    await admin("POST", "/channels/update", { id: c1.id, is_active: false }); fetchLog.length = 0; await order(1600000); await sms(T3, "واریز 1,600,000 ریال");
    ok("کانال: غیرفعال‌شده دیگر پیام نمی‌گیرد", fetchLog.some((f) => f.url === SL), false);

    fetchMode = 500; notes.length = 0;
    for (let i = 0; i < 10; i++) await sms(T3, "واریز " + (2000 + i) + " ریال");
    ok("کانال: ۱۰ شکست پیاپی → غیرفعال خودکار + اعلان", [T.shop_channels.find((x) => x.id === c2.id).is_active, notes.some((n) => n.text.includes("غیرفعال شد") && n.text.includes("وب‌هوک حسابداری"))], [false, true]);
    fetchMode = 200;
    ok("کانال: حذف", [(await admin("POST", "/channels/delete", { id: c1.id })).j.ok, T.shop_channels.some((x) => x.id === c1.id)], [true, false]);

    ok("قالب تلگرام: قالب نامعتبر رد می‌شود", (await admin("POST", "/settings", { key: "feed_template", value: "{{x}}" })).j.ok === true, false);
    ok("قالب تلگرام: ذخیره", (await admin("POST", "/settings", { key: "feed_template", value: "💳 {{amount}} از {{sender}}{{sim}}" })).j.ok, true);
    notes.length = 0; await sms(T3, "واریز 3,300 ریال", { sim_slot: 1 });
    ok("قالب تلگرام: فید با قالب مدیر ساخته می‌شود", notes.some((n) => n.text.includes("💳 3,300 ریال از BANKNAME · 📶 سیم 1") && n.text.includes("🆔")), true);
    await admin("POST", "/settings", { key: "feed_template", value: "" });
    notes.length = 0; await sms(T3, "واریز 4,400 ریال");
    ok("قالب تلگرام: خالی = قالب پیش‌فرض", notes.some((n) => n.text.includes("🏦")), true);
  }

  // ===== پیام کامل ربات، جستجو، گفتگوها، آمار مقایسه، خروجی خودکار، پاسخ خودکار =====
  {
    resetRl(); setSetting("require_balance_check", false);
    const pc = (await admin("POST", "/newcode", {})).j.code, T4 = (await call("POST", "/pair", { body: { code: pc, name: "گوشی-کامل", platform: "android" } })).j.token;
    const cr = () => call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
    await admin("POST", "/settings", { key: "bank_names", value: { BANKNAME: "بانک تست" } });
    { const a = await sms(T4, "واریز 4,321,000 ریال"), b = await sms(T4, "رمز یکبار مصرف شما 424242 است");
      ok("پاسخ /sms مبلغ را برای صدای گوشی می‌دهد (برای رمز یک‌بارمصرف نه)", [a.j.amount, b.j.amount], [4321000, null]); }
    const shop1 = T.shops.find((x) => x.id === "shop-1"), keepFwd = shop1.forward_sms; shop1.forward_sms = true;
    const evN = T.order_events.length; notes.length = 0;
    await order(1234000); const s1 = await sms(T4, "واریز 1,234,000 ریال مانده 12,000,000 ریال", { sim_slot: 1 });
    const mg = notes.find((n) => n.id === 1)?.text ?? "", vw = notes.find((n) => n.id === 3)?.text ?? "";
    ok("پیام ربات: برند، بانک، وضعیت، مبلغ، موجودی، تاریخ، ساعت، سفارش، گوشی و سیم", ["👑 کینگ ولت پیامک", "بانک تست", "تأیید خودکار", "واریز ۱٬۲۳۴٬۰۰۰ ریال", "موجودی: ۱۲٬۰۰۰٬۰۰۰ ریال", "📅 ", "⏰ ", "🧾 سفارش", "🏪 default", "📱 گوشی-کامل", "📶 سیم 1", "🆔"].filter((x) => !mg.includes(x)), []);
    ok("پیام ربات: موجودی و متن برای اپراتور/ناظر (نسخه‌ی کوتاه) نیست ولی برند و بانک هست", [vw.includes("موجودی"), vw.includes("<pre>"), vw.includes("کینگ ولت پیامک"), vw.includes("بانک تست")], [false, false, true, true]);
    await admin("POST", "/settings", { key: "feed_show_balance", value: false }); notes.length = 0; await order(1235000); await sms(T4, "واریز 1,235,000 ریال مانده 12,000,000 ریال");
    ok("پیام ربات: با خاموش‌کردن «نمایش موجودی»، موجودی نمی‌آید", notes.find((n) => n.id === 1).text.includes("موجودی"), false);
    await admin("POST", "/settings", { key: "feed_show_balance", value: true });
    await admin("POST", "/settings", { key: "brand_title", value: "" }); notes.length = 0; await order(1236000); await sms(T4, "واریز 1,236,000 ریال");
    ok("پیام ربات: عنوان برند خالی = بدون عنوان", notes.find((n) => n.id === 1).text.includes("امپراتور"), false);
    await admin("POST", "/settings", { key: "brand_title", value: "👑 فروشگاه ویژه" }); notes.length = 0; await order(1237000); await sms(T4, "واریز 1,237,000 ریال");
    ok("پیام ربات: عنوان برند دلخواه", notes.find((n) => n.id === 1).text.startsWith("<b>👑 فروشگاه ویژه</b>"), true);
    await admin("POST", "/settings", { key: "brand_title", value: "👑 کینگ ولت پیامک" });
    ok("تنظیمات: نگاشت بانک نامعتبر رد می‌شود", (await admin("POST", "/settings", { key: "bank_names", value: ["x"] })).j.ok === true, false);

    // --- پاسخ خودکار برای ربات فروشگاه (reply_text در وب‌هوک)
    await order(2345000); await sms(T4, "واریز 2,345,000 ریال"); await sms(T4, "واریز 9,990,000 ریال");
    const evs = T.order_events.slice(evN), rc = evs.filter((e) => e.event === "sms.received").map((e) => e.payload.reply_text);
    ok("پاسخ خودکار: تأییدشده و بی‌سفارش متن مناسب دارند", [rc.some((x) => x?.includes("۲٬۳۴۵٬۰۰۰ ریال") && x.includes("با موفقیت تأیید شد")), rc.some((x) => x?.includes("به سفارشی وصل نشد"))], [true, true]);
    ok("پاسخ خودکار: رویداد order.confirmed هم reply_text دارد", evs.some((e) => e.event === "order.confirmed" && /سفارش/.test(e.payload.reply_text ?? "")), true);
    ok("پاسخ خودکار: قالب سفارشی", [(await admin("POST", "/settings", { key: "reply_templates", value: { confirmed: "سپاس! {amount}" } })).j.ok], [true]);
    await order(3456000); await sms(T4, "واریز 3,456,000 ریال");
    ok("پاسخ خودکار: قالب سفارشی اعمال می‌شود", T.order_events.filter((e) => e.event === "sms.received").at(-1).payload.reply_text, "سپاس! ۳٬۴۵۶٬۰۰۰ ریال");
    ok("پاسخ خودکار: قالب با جانگهدار ناشناخته رد می‌شود", (await admin("POST", "/settings", { key: "reply_templates", value: { confirmed: "{x}" } })).j.ok === true, false);
    await admin("POST", "/settings", { key: "reply_templates", value: {} });
    await sms(T4, "رمز یکبار مصرف شما 777888 است"); ok("پاسخ خودکار: پیام رمز یک‌بارمصرف پاسخ ندارد", T.order_events.filter((e) => e.event === "sms.received").at(-1)?.payload.reply_text ?? null, null);
    shop1.forward_sms = keepFwd;

    // --- جستجو
    await sms(T4, "کارت 6037-9912-3456-7890 واریز 55,731 ریال");
    const q1 = (await admin("POST", "/search", { q: "۱٬۲۳۴٬۰۰۰" })).j;
    ok("جستجو: با ارقام فارسی و جداکننده پیدا می‌کند؛ متن و بانک دارد", [q1.items.length >= 1, q1.items[0]?.text.includes("واریز 1,234,000"), q1.items[0]?.bank, JSON.stringify(q1).includes("body_enc")], [true, true, "بانک تست", false]);
    const q2 = (await admin("POST", "/search", { q: "55731" })).j.items[0];
    ok("جستجو: شماره کارت در نتیجه ماسک است", [q2?.text.includes("7890"), q2?.text.includes("6037-9912")], [true, false]);
    ok("جستجو: پیام رمز یک‌بارمصرف هرگز با جستجو پیدا نمی‌شود", (await admin("POST", "/search", { q: "777888" })).j.items.length, 0);
    ok("جستجو: فیلتر کد پیگیری/فرستنده/وضعیت", [(await admin("POST", "/search", { short_id: s1.j.short_id ?? T.sms_messages.find((m) => m.device_id && m.parsed_amount === 1234000)?.short_id })).j.items.length, (await admin("POST", "/search", { sender: "BANKNAME", status: "confirmed", limit: 2 })).j.items.length, (await admin("POST", "/search", { sender: "NOBANK" })).j.items.length], [1, 2, 0]);
    ok("جستجو: اپراتور اجازه ندارد", (await admin("POST", "/search", { q: "1" }, "op-jwt")).s, 403);
    ok("جستجو: در ممیزی ثبت می‌شود (بدون متن پرسش)", [T.audit_log.some((a) => a.type === "sms_search"), JSON.stringify(T.audit_log.filter((a) => a.type === "sms_search")).includes("55000")], [true, false]);

    // --- گفتگوها و آمار
    const th = (await admin("GET", "/threads?days=30", undefined, "op-jwt")).j; const g = th.items.find((x) => x.sender === "BANKNAME");
    ok("گفتگوها: گروه‌بندی فرستنده با نام بانک (اپراتور هم می‌بیند، بدون متن)", [!!g, g?.bank, g?.count >= 5, JSON.stringify(th).includes("واریز")], [true, "بانک تست", true, false]);
    const cmp = (await admin("GET", "/stats/compare?days=7")).j;
    ok("آمار مقایسه: بانک‌ها، گوشی‌ها و فروشگاه‌ها", [cmp.banks[0]?.label, typeof cmp.banks[0]?.auto_rate, cmp.devices.some((d) => d.label === "گوشی-کامل"), cmp.shops.length >= 1], ["بانک تست", "number", true, true]);

    // --- خروجی CSV خودکار
    docs.length = 0; const ex = (await admin("POST", "/export/run", { shop_id: "shop-1", days: 7 })).j;
    const d1 = docs.find((d) => d.id === 1);
    ok("خروجی: CSV برای مدیران (مالک و ادمین فروشگاه) و نه ناظر", [ex.ok, ex.rows >= 5, docs.map((d) => d.id).sort(), d1?.name.endsWith(".csv")], [true, true, [1, 2], true]);
    ok("خروجی: سرستون فارسی، بانک و موجودی هست؛ متن پیامک و کارت کامل نیست", [d1.content.startsWith("\uFEFFتاریخ (شمسی)"), d1.content.includes("موجودی (ریال)"), d1.content.includes("بانک تست"), d1.content.includes("واریز 1,234,000"), d1.content.includes("6037")], [true, true, true, false, false]);
    ok("خروجی: اپراتور اجازه ندارد", (await admin("POST", "/export/run", { shop_id: "shop-1" }, "op-jwt")).s, 403);
    const th0 = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hour12: false })) % 24;
    await admin("POST", "/settings", { key: "auto_export", value: "daily" }); await admin("POST", "/settings", { key: "auto_export_hour", value: th0 });
    docs.length = 0; await cr(); const n1 = docs.length; docs.length = 0; await cr();
    ok("خروجی خودکار روزانه: در ساعت تنظیم‌شده یک‌بار ارسال می‌شود", [n1 >= 2, docs.length], [true, 0]);
    await admin("POST", "/settings", { key: "auto_export", value: "off" }); docs.length = 0; await cr();
    ok("خروجی خودکار: خاموش = ارسال نمی‌شود", docs.length, 0);
  }

  // ===== امتیاز اعتماد/سقف هوشمند، رسید قابل استعلام، نبض فروش =====
  {
    resetRl(); setSetting("require_balance_check", false);
    const pc = (await admin("POST", "/newcode", {})).j.code, T5 = (await call("POST", "/pair", { body: { code: pc, name: "گوشی-اعتماد", platform: "android" } })).j.token;
    const cr = () => call("POST", "/cron", { headers: { "x-cron-secret": "cron" } });
    const pay = async (amount, extra = {}) => { await order(amount, extra); return (await sms(T5, `واریز ${amount.toLocaleString("en-US")} ریال`)).j; };
    await admin("POST", "/settings", { key: "auto_confirm_max_amount", value: 5000000 });
    ok("سفارش: شناسه‌ی کنترلی مشتری رد می‌شود", (await order(1000, { customer: "a\u0001b" })).j.error, "invalid_customer");
    ok("تنظیمات: smart_trust باید بولی باشد", (await admin("POST", "/settings", { key: "smart_trust", value: "yes" })).j.ok === true, false);

    // خاموش (پیش‌فرض): مشتری جدید با ۳ میلیون بدون محدودیت تأیید می‌شود
    const off = await pay(3000100, { customer: "c-new-off" }); ok("سقف هوشمند خاموش: رفتار قبلی (تأیید)", [off.status, off.match_result], ["confirmed", "matched"]);
    await admin("POST", "/settings", { key: "smart_trust", value: true });
    const n1 = await pay(3000200, { customer: "c-new" }), n2 = await pay(2000300, { customer: "c-new-2" });
    ok("سقف هوشمند: مشتری جدید سقف نصف دارد (۳م ← بررسی، ۲م ← تأیید)", [n1.status, n1.match_result, n2.status], ["needs_review", "trust_limit", "confirmed"]);
    const noCust = await pay(3000400); ok("سقف هوشمند: سفارش بدون customer بی‌اثر است", noCust.status, "confirmed");
    for (let i = 0; i < 10; i++) await pay(1000000 + i * 1000 + 7, { customer: "c-vip" });
    const vip = await pay(8000500, { customer: "c-vip" }), mid = (async () => { for (let i = 0; i < 3; i++) await pay(1100000 + i * 1000 + 9, { customer: "c-mid" }); return pay(8000600, { customer: "c-mid" }); })();
    ok("سقف هوشمند: مشتری قابل‌اعتماد سقف دوبرابر دارد (۸م تأیید)", [vip.status, vip.match_result], ["confirmed", "matched"]);
    const m = await mid; ok("سقف هوشمند: مشتری معمولی همان سقف عمومی (۸م ← بررسی)", [m.status, m.match_result], ["needs_review", "amount_over_limit"]);
    // پرخطر: دو سفارش تأییدشده + دو پیامک مشکل‌دار → همیشه دستی (حتی بدون سقف عمومی)
    await admin("POST", "/settings", { key: "auto_confirm_max_amount", value: 0 });
    const now = new Date().toISOString(); for (const [i, st2] of ["confirmed", "confirmed", "cancelled"].entries()) T.orders.push({ id: "risk-o" + i, shop_id: "shop-1", customer: "c-bad", status: st2, created_at: now, expected_amount: 1 });
    for (const i of [0, 1]) T.sms_messages.push({ id: "risk-s" + i, shop_id: "shop-1", order_id: "risk-o" + i, match_result: "card_mismatch", status: "needs_review", created_at: now });
    const bad = await pay(700100, { customer: "c-bad" }); ok("سقف هوشمند: مشتری پرخطر همیشه بررسی دستی (trust_review)", [bad.status, bad.match_result], ["needs_review", "trust_review"]);
    const cs = (await admin("GET", "/customers?q=c-")).j.items, vipC = cs.find((x) => x.ref === "c-vip"), badC = cs.find((x) => x.ref === "c-bad");
    ok("مشتریان: امتیاز تقریبی برای customer، و ref یکتا بدون امتیاز", [vipC?.by, vipC?.trust?.tier, vipC?.trust?.approx, badC?.by], ["customer", "trusted", true, "customer"]);
    const det = (await admin("GET", "/customers/orders?ref=c-bad&by=customer")).j; ok("مشتریان: جزئیات با امتیاز دقیق و دلیل", [det.trust?.tier, det.trust?.reasons.some((r) => r.includes("مشکل‌دار")), det.trust?.tier_fa.includes("پرخطر")], ["risky", true, true]);
    await admin("POST", "/settings", { key: "smart_trust", value: false });

    // --- رسید قابل استعلام
    await admin("POST", "/settings", { key: "auto_confirm_max_amount", value: 0 });
    const good = await pay(4040404); const row = T.sms_messages.find((x) => x.id === good.server_id);
    const lk = (await admin("POST", "/receipt/link", { sms_id: row.id }, "op-jwt")); const tok = lk.j.token;
    ok("رسید: لینک برای پرداخت تأییدشده (اپراتور هم می‌تواند)", [lk.s, /^[0-9a-f-]{36}\.[A-Za-z0-9_-]{22}$/.test(tok), lk.j.url.includes("/verify") && lk.j.url.includes(tok)], [200, true, true]);
    const pub = await call("GET", "/verify?t=" + encodeURIComponent(tok));
    ok("استعلام عمومی: بدون ورود؛ فقط مبلغ/زمان/فروشگاه/کد", [pub.s, pub.j.valid, pub.j.amount, pub.j.shop, pub.j.short_id === row.short_id, Object.keys(pub.j).sort().join()], [200, true, 4040404, "default", true, "amount,at,brand,ok,shop,short_id,valid"]);
    ok("استعلام عمومی: نشت نکردن فرستنده/کارت/متن", /BANKNAME|card|body|sender/i.test(JSON.stringify(pub.j)), false);
    const tam = await call("GET", "/verify?t=" + encodeURIComponent(tok.slice(0, -1) + (tok.endsWith("A") ? "B" : "A")));
    ok("استعلام عمومی: امضای دست‌کاری‌شده نامعتبر (بی‌دلیل)", [tam.j.valid, JSON.stringify(tam.j)], [false, '{"ok":true,"valid":false}']);
    ok("استعلام عمومی: بدون توکن/خراب نامعتبر", [(await call("GET", "/verify")).j.valid, (await call("GET", "/verify?t=../../x")).j.valid], [false, false]);
    const rv = await pay(5050505, { card_last4: "9999" }); const rvRow = T.sms_messages.find((x) => x.id === rv.server_id);
    ok("رسید: برای پرداخت تأییدنشده لینک ساخته نمی‌شود", (await admin("POST", "/receipt/link", { sms_id: rvRow.id })).s, 409);
    row.status = "rejected"; ok("استعلام عمومی: بعد از لغو پرداخت دیگر معتبر نیست", (await call("GET", "/verify?t=" + encodeURIComponent(tok))).j.valid, false); row.status = "confirmed";
    ok("رسید: فروشگاه دیگر/اپراتور بدون دسترسی؛ بدون توکن 401", (await call("POST", "/admin/receipt/link", { body: { sms_id: row.id } })).s, 401);

    // --- نبض فروش
    const PH = 3600e3, W = 7 * 864e5, hrNow = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hour12: false })) % 24, quiet = hrNow >= 1 && hrNow < 7;
    T.shops.push({ id: "shop-drop", name: "فروشگاه افت", is_active: true, created_at: "2026-01-01" }, { id: "shop-spike", name: "فروشگاه جهش", is_active: true, created_at: "2026-01-01" });
    const seed = (shop, perWeek, nowN) => { const n0 = Date.now(); for (let w = 1; w <= 6; w++) for (let k = 0; k < perWeek; k++) T.sms_messages.push({ id: `p-${shop}-${w}-${k}`, shop_id: shop, status: "confirmed", received_at: new Date(n0 - w * W - (k + 1) * 60e3).toISOString(), created_at: new Date(n0 - w * W).toISOString() });
      for (let k = 0; k < nowN; k++) T.sms_messages.push({ id: `p-${shop}-now-${k}`, shop_id: shop, status: "confirmed", received_at: new Date(n0 - (k + 1) * 30e3).toISOString(), created_at: new Date().toISOString() }); };
    seed("shop-drop", 8, 1); seed("shop-spike", 3, 40);
    await admin("POST", "/settings", { key: "pulse_alert", value: false }); notes.length = 0; await cr();
    ok("نبض فروش: با خاموش‌بودن هشداری نمی‌آید", notes.some((n) => n.text.includes("افت فروش") || n.text.includes("جهش فروش")), false);
    await admin("POST", "/settings", { key: "pulse_alert", value: true }); notes.length = 0; await cr();
    const dropN = notes.filter((n) => n.id === 1 && n.text.includes("افت فروش") && n.text.includes("فروشگاه افت")), spikeN = notes.filter((n) => n.id === 1 && n.text.includes("جهش فروش") && n.text.includes("فروشگاه جهش"));
    ok("نبض فروش: افت و جهش هشدار می‌دهند [ساعت خاموشی تهران: بی‌صدا]", quiet ? [dropN.length, spikeN.length] : [dropN.length, spikeN.length, dropN[0]?.text.includes("≈ 8")], quiet ? [0, 0] : [1, 1, true]);
    notes.length = 0; await cr(); ok("نبض فروش: هشدار تکراری در بازه‌ی ۳ ساعته نمی‌آید", notes.some((n) => n.text.includes("افت فروش")), false);
    const pl = (await admin("GET", "/radar")).j.pulse; const pd = pl.find((x) => x.shop_id === "shop-drop"), ps = pl.find((x) => x.shop_id === "shop-spike");
    ok("نبض فروش: رادار وضعیت هر فروشگاه را نشان می‌دهد", [pd?.status, pd?.expected, pd?.observed, ps?.status], ["drop", 8, 1, "spike"]);
    T.shops.splice(T.shops.findIndex((x) => x.id === "shop-drop"), 1); T.shops.splice(T.shops.findIndex((x) => x.id === "shop-spike"), 1);
  }

  console.log(`\n${pass} موفق، ${fail} ناموفق`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
