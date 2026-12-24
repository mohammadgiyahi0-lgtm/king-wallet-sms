#!/usr/bin/env node
// «کارگاه آفلاین» KING SMS: کد واقعی سرور (index.ts) + داشبورد واقعی، روی دیتابیس شبیه‌سازی‌شده‌ی درون حافظه.
// بدون اینترنت، بدون Supabase، بدون ربات تلگرام؛ داده‌ی ساختگی و زنده. با بستن برنامه همه‌چیز پاک می‌شود.
//   اجرا:    node scripts/workshop.cjs [--port 8787]      سپس  http://127.0.0.1:8787
//   بررسی:   node scripts/workshop.cjs --check            (برای CI؛ سرور را بالا می‌آورد، تست می‌کند و می‌بندد)
// نیاز: Node ≥ 18 و بسته‌ی typescript (npm i --no-save typescript). خود هسته را از tests/integration.cjs می‌خواند تا کپی نشود.
const fs = require("fs"), path = require("path"), http = require("http");
const ROOT = path.join(__dirname, ".."), TESTS = path.join(ROOT, "tests"), DASH = path.join(ROOT, "dashboard");
const args = process.argv.slice(2), CHECK = args.includes("--check");
const PORT = CHECK ? 0 : Number(args[args.indexOf("--port") + 1]) || 8787;

// --- هسته: بخش «آماده‌سازی» فایل تست یکپارچه (دیتابیس شبیه‌ساز + سرور واقعی)، تا قبل از خود تست‌ها
const src = fs.readFileSync(path.join(TESTS, "integration.cjs"), "utf8");
const cut = src.indexOf("\n(async () => {");
if (cut < 0) throw new Error("ساختار tests/integration.cjs عوض شده؛ نقطه‌ی شروع تست‌ها پیدا نشد.");
const quiet = { ...console, log: () => {} };
const H = new Function("require", "__dirname", "console", src.slice(0, cut) + "\nreturn { ENV, T, notes, docs, RL, call, admin, order, sms, setSetting, iso, getHandler: () => handler };")(require, TESTS, quiet);
const handler = H.getHandler();

const mkLabel = (n) => n.toLocaleString("en-US");
let TOKS = {}, seq = 0;
async function seed() {
  H.setSetting("require_balance_check", false);
  await H.admin("POST", "/senders", { sender: "BANKNAME", label: "بانک نمونه" });
  for (const [k, name] of [["main", "گوشی-اصلی"], ["backup", "گوشی-پشتیبان"]]) {
    const code = (await H.admin("POST", "/newcode", {})).j.code;
    TOKS[k] = (await H.call("POST", "/pair", { body: { code, name, platform: "android" } })).j.token;
  }
  const bk = H.T.devices.find((d) => d.name === "گوشی-پشتیبان"); await H.admin("POST", "/device", { id: bk.id, action: "set_backup" });
  beat();
  for (const a of [1250000, 480000, 3900000, 720000]) await pay(a);
  await H.sms(TOKS.main, "واریز 777,000 ریال"); // بدون سفارش
  await H.order(666000, { card_last4: "1111" }); await H.sms(TOKS.main, "واریز 666,000 ریال کارت ****2222"); // کارت نامنطبق ← بررسی دستی
  const stuck = H.T.sms_messages.filter((m) => m.status === "needs_review").pop();
  if (stuck) { const t = new Date(Date.now() - 22 * 60e3).toISOString(); Object.assign(stuck, { created_at: t, received_at: t, server_received_at: t }); }
  H.notes.length = 0;
}
const GOOD = { battery: 78, charging: false, net: true, sms_perm: true, battery_opt: false, notif_perm: true };
function beat() { for (const d of H.T.devices) Object.assign(d, { last_seen_at: new Date().toISOString(), health: GOOD, health_status: "ok" }); }
async function pay(amount) { await H.order(amount, { ref: "cust-" + ++seq }); return H.sms(TOKS.main, `واریز ${mkLabel(amount)} ریال`); }
async function simulate() { // یک پرداخت زنده؛ گاهی بدون سفارش
  const a = (Math.floor(Math.random() * 90) + 10) * 100000 + seq * 1000;
  if (Math.random() < 0.18) return H.sms(TOKS.main, `واریز ${mkLabel(a)} ریال`);
  return pay(a);
}

const mime = { ".html": "text/html; charset=utf-8", ".png": "image/png", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".js": "text/javascript" };
const STUB = `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:"owner-jwt"}}}),signOut:async()=>{},signInWithPassword:async()=>({data:{},error:{message:"workshop"}})}})};window.qrcode=function(){return{addData(){},make(){},createImgTag(){return""},createSvgTag(){return""},getModuleCount(){return 0}}};`;
const RIBBON = `<div dir="rtl" style="position:fixed;z-index:99;bottom:10px;inset-inline-start:10px;background:#d4af37;color:#1a1400;font:600 12px Tahoma,sans-serif;padding:6px 12px;border-radius:99px;box-shadow:0 4px 14px rgba(0,0,0,.4)">🧪 کارگاه آفلاین · داده‌ی ساختگی · <a style="color:#1a1400" target="_blank" href="/__workshop/notes">📨 پیام‌های تلگرام</a> · <a href="#" style="color:#1a1400" onclick="fetch('/__workshop/sim',{method:'POST'});return false">➕ پرداخت نمونه</a></div>`;
function page(origin) {
  let h = fs.readFileSync(path.join(DASH, "index.html"), "utf8");
  h = h.replace(/<script src="https:\/\/cdn\.jsdelivr\.net[^>]*><\/script>/g, "").replace(/<link[^>]*fonts\.(googleapis|gstatic)[^>]*>/g, "");
  h = h.replace("https://YOUR-PROJECT.supabase.co", origin).replace("YOUR-ANON-KEY", "workshop");
  return h.replace('<script src="/__stub.js"></script>', "").replace("<script>window.CFG", '<script src="/__stub.js"></script>\n<script>window.CFG').replace("</body>", RIBBON + "</body>");
}
const readBody = (req) => new Promise((ok) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => ok(Buffer.concat(c))); });

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://x"), origin = "http://" + (req.headers.host || "127.0.0.1");
    if (u.pathname.startsWith("/functions/v1/king-sms-server")) {
      const body = ["GET", "HEAD"].includes(req.method) ? undefined : await readBody(req);
      const r = await handler(new Request("https://x" + req.url, { method: req.method, headers: req.headers, body }));
      res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
    }
    if (u.pathname === "/__stub.js") { res.writeHead(200, { "content-type": mime[".js"] }); return res.end(STUB); }
    if (u.pathname === "/__workshop/sim" && req.method === "POST") { await simulate(); res.writeHead(200); return res.end("ok"); }
    if (u.pathname === "/__workshop/notes") {
      const items = H.notes.slice(-60).reverse().map((n) => `<li><small>→ ${n.id}</small><div>${String(n.text).replace(/\n/g, "<br>")}</div></li>`).join("");
      res.writeHead(200, { "content-type": mime[".html"] });
      return res.end(`<meta charset="utf-8"><meta http-equiv="refresh" content="5"><body dir="rtl" style="font:14px Tahoma;background:#0b0b0f;color:#f3ecd6;padding:20px"><h3>📨 پیام‌هایی که ربات تلگرام می‌فرستاد (آزمایشی)</h3><ul style="list-style:none;padding:0">${items || "<li>هنوز چیزی نیست.</li>"}</ul><style>li{background:#17120a;border:1px solid #6b5416;border-radius:10px;padding:10px 14px;margin:8px 0}</style>`);
    }
    if (u.pathname === "/verify.html") { // صفحه‌ی عمومی استعلام رسید با API محلی
      res.writeHead(200, { "content-type": mime[".html"] }); return res.end(fs.readFileSync(path.join(DASH, "verify.html"), "utf8").replace("https://YOUR-PROJECT.supabase.co", origin));
    }
    if (u.pathname === "/" || u.pathname === "/index.html") { res.writeHead(200, { "content-type": mime[".html"] }); return res.end(page(origin)); }
    const f = path.join(DASH, path.normalize(u.pathname).replace(/^(\.\.[/\\])+/, ""));
    if (f.startsWith(DASH) && fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200, { "content-type": mime[path.extname(f)] || "application/octet-stream" }); return res.end(fs.readFileSync(f)); }
    res.writeHead(404); res.end("not found");
  } catch (e) { console.error("workshop error:", e); res.writeHead(500); res.end("error"); }
});

(async () => {
  await seed();
  await new Promise((ok) => server.listen(PORT, "127.0.0.1", ok));
  const port = server.address().port, base = `http://127.0.0.1:${port}`;
  H.ENV.DASHBOARD_ORIGIN = base; // لینک QR رسید به صفحه‌ی استعلام همین کارگاه اشاره کند
  if (CHECK) {
    const fails = []; const ck = (n, c) => { console.log((c ? "PASS " : "FAIL ") + n); if (!c) fails.push(n); };
    const get = async (p, o = {}) => { const r = await fetch(base + p, o); return { s: r.status, t: await r.text() }; };
    const hp = await get("/");
    ck("داشبورد بدون CDN: استاب محلی، آدرس محلی، روبان کارگاه", hp.s === 200 && hp.t.includes("/__stub.js") && !hp.t.includes("cdn.jsdelivr.net") && !hp.t.includes("YOUR-PROJECT") && hp.t.includes("کارگاه آفلاین"));
    const A = (p) => get("/functions/v1/king-sms-server/admin" + p, { headers: { authorization: "Bearer owner-jwt" } });
    const me = JSON.parse((await A("/me")).t); ck("ورود خودکار به‌عنوان مالک", me.role === "owner");
    const rd = JSON.parse((await A("/radar")).t);
    ck("رادار: پیامک‌های ساختگی و دو گوشی (یکی پشتیبان)", rd.items.length >= 6 && rd.devices.length === 2 && rd.devices.some((d) => d.is_backup));
    ck("رادار: پیامک معطل‌مانده قرمز و پیامک تأییدشده", rd.items.some((x) => x.code === "stuck_review" && x.level === "bad") && rd.items.some((x) => x.status === "confirmed"));
    const n0 = JSON.parse((await A("/sms?limit=200")).t).items.length; await get("/__workshop/sim", { method: "POST" });
    ck("پرداخت نمونه‌ی زنده اضافه می‌شود", JSON.parse((await A("/sms?limit=200")).t).items.length === n0 + 1);
    ck("صفحه‌ی پیام‌های تلگرام آزمایشی", (await get("/__workshop/notes")).s === 200);
    { const conf = JSON.parse((await A("/radar")).t).items.find((x) => x.status === "confirmed");
      const lk = JSON.parse((await get("/functions/v1/king-sms-server/admin/receipt/link", { method: "POST", headers: { authorization: "Bearer owner-jwt", "content-type": "application/json" }, body: JSON.stringify({ sms_id: conf.id }) })).t);
      ck("رسید قابل استعلام: لینک QR به صفحه‌ی استعلام همین کارگاه", lk.ok && lk.url.startsWith(base + "/verify.html?t="));
      const vp = await get("/verify.html"); ck("صفحه‌ی استعلام با API محلی", vp.s === 200 && vp.t.includes(base + "/functions/v1/king-sms-server") && !vp.t.includes("YOUR-PROJECT"));
      const vr = JSON.parse((await get("/functions/v1/king-sms-server/verify?t=" + encodeURIComponent(lk.token))).t);
      ck("استعلام عمومی بدون ورود: مبلغ درست و بدون اطلاعات حساس", vr.valid === true && vr.amount === Number(conf.parsed_amount) && !/sender|card/i.test(JSON.stringify(vr))); }
    ck("مسیر خارج از پوشه‌ی داشبورد بسته است", (await get("/..%2f..%2fREADME.md")).s === 404);
    server.close(); process.exit(fails.length ? 1 : 0);
  }
  console.log(`\n🧪 کارگاه آفلاین آماده است:  ${base}\n   (ورود خودکار به‌عنوان مالک؛ رمز تأیید مجدد: good-pass؛ هر ۲۵ ثانیه یک پرداخت ساختگی می‌رسد؛ Ctrl+C برای خروج)\n`);
  setInterval(beat, 15000); setInterval(() => simulate().catch(() => {}), 25000);
})();
