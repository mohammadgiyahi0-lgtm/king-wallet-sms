// =====================================================================
// KING SMS CONNECT — سرور آنلاین (Lovable Cloud / Supabase Edge Function)
// Runtime: Deno + TypeScript | تلگرام: grammY (Webhook) | دیتابیس: PostgreSQL
//
// مسیر فایل:  supabase/functions/king-sms-server/index.ts
// دیپلوی:     supabase functions deploy king-sms-server --no-verify-jwt
//             (احراز هویت دستگاه‌ها/ربات/سیستم سفارش‌ها داخل همین کد انجام می‌شود)
//
// Secrets لازم (supabase secrets set ...):
//   BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, DATA_KEY (base64 با طول ۳۲ بایت),
//   CRON_SECRET, ORDERS_API_KEY (کلید سراسری قدیمی؛ کلید هر فروشگاه از داشبورد ساخته می‌شود), DASHBOARD_ORIGIN (آدرس داشبورد؛ اختیاری)
//   DATA_KEY_PREVIOUS (فقط هنگام چرخش کلید؛ docs/OPERATIONS.md)
//   (SUPABASE_URL، SUPABASE_ANON_KEY و SUPABASE_SERVICE_ROLE_KEY خودکار تزریق می‌شوند)
//
// ثبت وب‌هوک تلگرام:
//   curl "https://api.telegram.org/bot$BOT_TOKEN/setWebhook" \
//     -d url="https://<project-ref>.supabase.co/functions/v1/king-sms-server/telegram" \
//     -d secret_token="$TELEGRAM_WEBHOOK_SECRET"
//
// مسیرها:
//   POST /pair        جفت‌سازی دستگاه با کد یک‌بارمصرف
//   GET  /config      تنظیمات مرکزی (فرستنده‌های مجاز)         [توکن دستگاه]
//   POST /heartbeat   وضعیت دستگاه/مودم/صف                      [توکن دستگاه]
//   POST /sms         دریافت پیامک و تطبیق با سفارش             [توکن دستگاه]
//   POST /rotate      چرخش توکن دستگاه                          [توکن دستگاه]
//   POST /orders, /orders/cancel   ایجاد/لغو سفارش              [x-api-key]
//   GET  /orders/status            وضعیت سفارش (order_id یا shop_id+ref)  [x-api-key]
//   (نتیجه‌ی سفارش‌ها به آدرس وب‌هوک هر فروشگاه هم ارسال می‌شود؛ docs/WEBHOOK.md)
//   POST /telegram    وب‌هوک ربات
//   POST /cron        آفلاین/سکوت دستگاه، انقضای سفارش، هشدار پیامک معطل‌مانده، گزارش‌ها  [x-cron-secret]
//   /admin/*          API داشبورد وب (GET /admin/radar = رادار پشتیبانی)  [JWT کاربر staff]
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { Bot, InputFile, webhookCallback } from "npm:grammy@1.30.0";
import { normDigits, parseSms, validateRules } from "./parser.ts";
import { decide } from "./reconcile_logic.ts";
import { versionLt } from "./version.ts";
import { botUsernameOk, cleanBotUsername, codeState, DEFAULT_TTL_HOURS, genActivationCode, labelOk, normalizeActivation, ttlHoursOk } from "./activation.ts";
import { tokenState, maxAgeOk, type TokenState } from "./token_age.ts";
import { csvHead, csvLine, EXPORT_MAX_ROWS, fileName, kindOk } from "./csv_export.ts";
import { candidates, maxStepsOk, modeOk, normalizeCfg, pickPayable, stepOk } from "./unique_amount.ts";
import { buildFeed, DEFAULT_BRAND, isOtp, maskCards } from "./feed.ts";
import { bankName, cleanBankMap } from "./banks.ts";
import { renderReply, repliesError, replyKeyFor } from "./replies.ts";
import { compareStats, groupThreads, snippet, textMatches, toCsv } from "./insights.ts";
import { trustPolicy, trustScore, TRUST_PROBLEMS, TIER_FA } from "./trust.ts";
import { pulseVerdict, windowCounts, type PulseOut } from "./pulse.ts";
import { signReceipt, verifyReceipt } from "./receipt.ts";
import { type Cipher, makeCipher } from "./datacrypt.ts";
import { backoffSec, MAX_ATTEMPTS, type OrderEvent, signWebhook, webhookUrlError } from "./webhook.ts";
import { buildBackup, FORBIDDEN_KEY, parseBackup } from "./backup.ts";
import { autoMatchRate, buildDigest, type DigestStats } from "./digest.ts";
import { explain, failoverState, healthScore, isNightHour, medals, type FoDev } from "./smart.ts";
import { buildChannelRequest, channelUrlError, cleanFilters, DEFAULT_TEMPLATE, hostOf, matchChannel, PLACEHOLDERS, renderTemplate, RESULT_FA, STATUS_FA, templateError, CHANNEL_KINDS, type Ctx } from "./channels.ts";
import { cleanSims, pushHist } from "./devinfo.ts";
import { classify, fmtDur, silenceCause, silenceVerdict, summarize } from "./radar.ts";
import { evalSales, REASON_FA as SALES_FA, SALES_MODES } from "./sales.ts";
import { assessSms, REASON_FA } from "./sms_trust.ts";
import { SESSION_TTL_SEC, afterFail, codeVersion, customCodeOk, DUMMY_HASH, genAdminCode, hashCode, lockState, makeSession, maskPhone, normalizePhone, parseSession, ROLES as PANEL_ROLES, verifyCode } from "./panel_auth.ts";
import { clampInterval, cleanHealth, errorRate, evalHealth, healthTransition, ISSUE_TEXT_FA, isOnline, shouldAlertErrorRate } from "./health.ts";
import { newTotpSecret, otpauthUri, verifyTotp } from "./totp.ts";
import { parseTs, reportRange, safeUpdateUrl, sha256SettingOk, tehranDate, updateUrlOk, versionSettingOk } from "./range.ts";
import { makeStepupToken, STEPUP_TTL_SEC, verifyStepupToken } from "./stepup.ts";

const SERVER_VERSION = "2.3.0";
const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});
const bot = new Bot(env("BOT_TOKEN"));
const H = { parse_mode: "HTML" as const };

// ---------------------------------------------------------------------
// ابزارهای عمومی
// ---------------------------------------------------------------------
const te = new TextEncoder();
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json; charset=utf-8" } });
const err = (code: string, status: number, message?: string) => json({ ok: false, error: code, message }, status);
const esc = (s: unknown) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
const money = (n: number) => `${Number(n).toLocaleString("en-US")} ریال`;
const nowIso = () => new Date().toISOString();
const fa = (d: string) => new Date(d).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" });
const dayStart = () =>
  new Date(`${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" })}T00:00:00+03:30`).toISOString();

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const randomToken = () => b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function sha256(s: string) {
  const h = await crypto.subtle.digest("SHA-256", te.encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function safeEqual(a: string, b: string) {
  return !!b && (await sha256(a)) === (await sha256(b));
}
/** کد جفت‌سازی ساخته‌ی مدیر (۱۰ دقیقه). در حالت قفل (پیش‌فرض) قالب کد فعال‌سازی KS-… است تا برنامه‌ها فقط همان را بپذیرند. */
async function newPairCode(shopId: string, createdBy: string) {
  const strict = await getSetting("require_bot_activation", true);
  const code = strict ? genActivationCode() : genCode();
  const hash = await sha256(strict ? normalizeActivation(code)! : code);
  return { code, row: { code_hash: hash, shop_id: shopId, created_by: createdBy, kind: strict ? "activation" : "pair", expires_at: new Date(Date.now() + 10 * 60e3).toISOString() } };
}
function genCode(len = 8) {
  const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // بدون کاراکترهای مبهم (۳۱ حرف)
  let out = "";
  while (out.length < len) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b < 248) out += A[b % 31];
  }
  return out;
}

// رمزنگاری AES-256-GCM (متن خام پیامک، secret وب‌هوک، secret دومرحله‌ای) با پشتیبانی از چرخش کلید (datacrypt.ts)
let _cipher: Cipher | null = null;
const cipher = () => (_cipher ??= makeCipher(env("DATA_KEY"), env("DATA_KEY_PREVIOUS")));
const encrypt = (s: string) => cipher().encrypt(s);
const decrypt = (s: string) => cipher().decrypt(s);

// محدودیت نرخ (best-effort در حافظه‌ی هر instance؛ برای سخت‌گیری بیشتر از محدودیت Gateway/WAF هم استفاده کنید)
const hits = new Map<string, number[]>();
function limited(key: string, max: number, windowMs = 60_000) {
  const now = Date.now(), arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(key, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
  return arr.length > max;
}
async function pairLimited(ip: string) { // پایدار در DB؛ اگر RPC نبود به حافظه برمی‌گردد
  const { data, error } = await db.rpc("rate_hit", { p_key: `pair:${ip}`, p_window: 60, p_max: 10 });
  return error ? limited(`pair:${ip}`, 10) : !!data;
}
/** true یعنی «بیش از حد مجاز». اگر RPC در دسترس نبود، مسدود نمی‌کند (فقط برای کلیدهای حساس به‌جای آن از حافظه استفاده می‌شود). */
async function hitDb(key: string, windowSec: number, max: number): Promise<boolean> {
  const { data, error } = await db.rpc("rate_hit", { p_key: key, p_window: windowSec, p_max: max });
  return error ? limited(key, max, windowSec * 1000) : !!data;
}
const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";

async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await db.from("settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? fallback;
}
async function getSenders(): Promise<string[]> {
  const { data } = await db.from("allowed_senders").select("sender");
  return (data ?? []).map((r: any) => r.sender);
}
async function audit(
  type: string,
  f: { actor?: string; device_id?: string; sms_id?: string; order_id?: string; detail?: unknown } = {},
) {
  await db.from("audit_log").insert({ type, ...f }); // هرگز متن پیامک/توکن را وارد detail نکنید
}
/** lite: نسخه‌ی بدون متن خام و بدون دکمه برای اپراتور/ناظر (آن‌ها متن خام را در داشبورد هم نمی‌بینند)؛ فقط برای پیام‌های فید. */
async function notifyShop(shopId: string, text: string, opts: { feed?: boolean; markup?: unknown; lite?: string } = {}) {
  const { data } = await db.from("allowed_users").select("telegram_id,role,shop_id,feed_muted").in("role", ["owner", "shop_admin", "operator", "viewer"]);
  const other = { ...H, ...(opts.markup ? { reply_markup: opts.markup } : {}) };
  const inShop = (data ?? []).filter((u: any) => (!u.shop_id || u.shop_id === shopId) && !(opts.feed && u.feed_muted));
  const mgrs = inShop.filter((u: any) => u.role === "owner" || u.role === "shop_admin");
  const watchers = opts.feed && opts.lite ? inShop.filter((u: any) => u.role === "operator" || u.role === "viewer") : [];
  await Promise.allSettled([
    ...mgrs.map((u: any) => bot.api.sendMessage(u.telegram_id, text, other)),
    ...watchers.map((u: any) => bot.api.sendMessage(u.telegram_id, opts.lite!, H)),
  ]);
}

/** ارسال فایل (مثل CSV خودکار) فقط به مدیران فروشگاه (مالک/ادمین فروشگاه)؛ ناظر و اپراتور داده‌ی مالی را به‌شکل فایل نمی‌گیرند. */
async function notifyShopDoc(shopId: string, filename: string, content: string, caption: string) {
  const { data } = await db.from("allowed_users").select("telegram_id,role,shop_id").in("role", ["owner", "shop_admin"]);
  const bytes = new TextEncoder().encode(content);
  await Promise.allSettled((data ?? []).filter((u: any) => !u.shop_id || u.shop_id === shopId).map((u: any) => bot.api.sendDocument(u.telegram_id, new InputFile(bytes, filename), { caption, parse_mode: "HTML" })));
}

// ---------------------------------------------------------------------
// وب‌هوک نتیجه‌ی سفارش به سیستم فروشگاه (outbox + تلاش مجدد؛ docs/WEBHOOK.md)
// ---------------------------------------------------------------------
const ORDER_COLS = "id,short_id,shop_id,ref,customer,expected_amount,base_amount,card_last4,status,created_at,expires_at,confirmed_at,confirmed_sms_id";
// deno-lint-ignore no-explicit-any
const orderOut = (o: any) => ({
  id: o.id, short_id: o.short_id, ref: o.ref, customer: o.customer ?? null, shop_id: o.shop_id, amount: Number(o.expected_amount), base_amount: Number(o.base_amount ?? o.expected_amount),
  adjustment: Number(o.expected_amount) - Number(o.base_amount ?? o.expected_amount), card_last4: o.card_last4,
  status: o.status === "pending" && o.expires_at && new Date(o.expires_at) < new Date() ? "expired" : o.status,
  created_at: o.created_at, expires_at: o.expires_at, confirmed_at: o.confirmed_at ?? null,
});

// ---------------------------------------------------------------------
// ساخت سفارش (مشترک بین API فروشگاه، داشبورد و ربات) + مبلغ یکتا (docs/ORDERS_API.md)
// ---------------------------------------------------------------------
type NewOrder = { shopId: string; base: number; ref: string | null; customer?: string | null; card: string | null; ttlMin: number; unique?: boolean };
type CreatedOrder = { ok: true; order: any; duplicate?: boolean } | { ok: false; error: "no_free_amount" | "create_failed" };

async function createOrder(n: NewOrder): Promise<CreatedOrder> {
  const cfg = normalizeCfg(await getSetting("unique_amount_mode", "off"), await getSetting("unique_amount_step", 10), await getSetting("unique_amount_max_steps", 20));
  const mode = n.unique === false ? "off" : cfg.mode;
  const expires = new Date(Date.now() + n.ttlMin * 60e3).toISOString();
  for (let attempt = 0; attempt < 4; attempt++) {
    let payable = n.base;
    if (mode !== "off") {
      const { data: live } = await db.from("orders").select("expected_amount").eq("shop_id", n.shopId).eq("status", "pending")
        .gt("expires_at", nowIso()).in("expected_amount", candidates(n.base, cfg.step, cfg.maxSteps));
      const p = pickPayable(n.base, new Set((live ?? []).map((r: any) => Number(r.expected_amount))), mode, cfg.step, cfg.maxSteps);
      if (p === null) return { ok: false, error: "no_free_amount" };
      payable = p;
    }
    const { data, error } = await db.from("orders").insert({
      shop_id: n.shopId, ref: n.ref, customer: n.customer ?? null, expected_amount: payable, base_amount: n.base, card_last4: n.card, expires_at: expires,
    }).select(ORDER_COLS).single();
    if (error?.code === "23505" && n.ref) { // ایدمپوتنت بر اساس ref
      const { data: ex } = await db.from("orders").select(ORDER_COLS).eq("shop_id", n.shopId).eq("ref", n.ref).single();
      return ex ? { ok: true, order: ex, duplicate: true } : { ok: false, error: "create_failed" };
    }
    if (error || !data) return { ok: false, error: "create_failed" };
    if (mode === "off") return { ok: true, order: data };
    // رقابت: دو درخواست هم‌زمان ممکن است یک مبلغ را بردارند؛ قدیمی‌ترین می‌ماند و بقیه دوباره تلاش می‌کنند.
    const { data: same } = await db.from("orders").select("id,created_at").eq("shop_id", n.shopId).eq("status", "pending")
      .gt("expires_at", nowIso()).eq("expected_amount", payable);
    const first = (same ?? []).slice().sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id)))[0];
    if (!first || first.id === data.id) return { ok: true, order: data };
    await db.from("orders").delete().eq("id", data.id);
  }
  return { ok: false, error: "no_free_amount" };
}
const createdOut = (c: any) => ({ ...orderOut(c.order), expires_at: c.order.expires_at });
const newWebhookSecret = () => "whsec_" + randomToken();

/** ارسال یک درخواست امضاشده؛ ریدایرکت دنبال نمی‌شود و آدرس دوباره برای SSRF بررسی می‌شود. */
// deno-lint-ignore no-explicit-any
async function postWebhook(shop: any, event: string, deliveryId: string, bodyStr: string): Promise<{ ok: boolean; status?: number; error?: string }> {
  const bad = webhookUrlError(shop.webhook_url);
  if (bad) return { ok: false, error: bad };
  if (!shop.webhook_secret_enc) return { ok: false, error: "no_secret" };
  try {
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = await signWebhook(await decrypt(shop.webhook_secret_enc), ts, bodyStr);
    const r = await fetch(shop.webhook_url, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(8000),
      headers: {
        "content-type": "application/json", "user-agent": "KingSMS-Webhook/1", "x-kingsms-event": event,
        "x-kingsms-delivery": deliveryId, "x-kingsms-timestamp": ts, "x-kingsms-signature": sig,
      },
      body: bodyStr,
    });
    await r.body?.cancel().catch(() => {});
    const gas = r.status >= 300 && r.status < 400 && hostOf(url) === "script.google.com"; // Google Apps Script بعد از اجرای doPost با ۳۰۲ جواب می‌دهد
    return (r.status >= 200 && r.status < 300) || gas ? { ok: true, status: r.status } : { ok: false, status: r.status, error: `http_${r.status}` };
  } catch (e) {
    return { ok: false, error: String((e as Error)?.name === "TimeoutError" ? "timeout" : "network_error") };
  }
}

/** رویداد سفارش را برای فروشگاه (اگر وب‌هوک دارد) در صف می‌گذارد و ارسال را شروع می‌کند. هرگز خطا پرتاب نمی‌کند. */
async function emitOrderEvent(orderId: string, event: OrderEvent) {
  try {
    const { data: o } = await db.from("orders").select(ORDER_COLS).eq("id", orderId).maybeSingle();
    if (!o) return;
    const { data: sh } = await db.from("shops").select("webhook_url").eq("id", o.shop_id).maybeSingle();
    if (!sh?.webhook_url) return; // وب‌هوک ندارد: فروشگاه می‌تواند GET /orders/status را بپرسد
    let payment = null;
    if (event === "order.confirmed" && o.confirmed_sms_id) {
      const { data: s } = await db.from("sms_messages").select("id,short_id,sender,received_at,match_result").eq("id", o.confirmed_sms_id).maybeSingle();
      if (s) payment = { sms_id: s.id, sms_short_id: s.short_id, sender: s.sender, received_at: s.received_at, match: s.match_result };
    }
    const reply_text = event === "order.confirmed" ? renderReply("confirmed", { amount: Number(o.expected_amount), order: o.short_id }, await getSetting<unknown>("reply_templates", {})) : null; // متن آماده برای پاسخ ربات به مشتری
    await db.from("order_events").insert({
      order_id: o.id, shop_id: o.shop_id, event, payload: { event, created_at: nowIso(), order: orderOut(o), payment, reply_text },
      attempts: 0, next_attempt_at: nowIso(),
    });
    await kickOutbox();
  } catch (e) { console.error("emit_failed", String((e as Error)?.message ?? e)); }
}

/** رویداد غیرسفارشی (پیامک، فعال‌سازی دستگاه) برای وب‌هوک فروشگاه/ربات. هرگز خطا پرتاب نمی‌کند. */
async function emitShopEvent(shopId: string, event: string, payload: Record<string, unknown>) {
  try {
    const { data: sh } = await db.from("shops").select("webhook_url").eq("id", shopId).maybeSingle();
    if (!sh?.webhook_url) return;
    await db.from("order_events").insert({
      order_id: null, shop_id: shopId, event, payload: { event, created_at: nowIso(), ...payload }, attempts: 0, next_attempt_at: nowIso(),
    });
    await kickOutbox();
  } catch (e) { console.error("emit_failed", String((e as Error)?.message ?? e)); }
}

/** در Edge Runtime ارسال بعد از پاسخ ادامه می‌یابد؛ در غیر این صورت منتظر می‌ماند. */
function kickOutbox(): Promise<unknown> | void {
  const p = flushOutbox(10).catch((e) => console.error("outbox_failed", String((e as Error)?.message ?? e)));
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) { rt.waitUntil(p); return; }
  return p;
}

async function flushOutbox(max = 20): Promise<{ sent: number; failed: number }> {
  const { data: due } = await db.from("order_events").select("*").is("delivered_at", null).is("failed_at", null)
    .lte("next_attempt_at", nowIso()).order("id").limit(max);
  let sent = 0, failed = 0;
  for (const ev of due ?? []) {
    // «ادعای» اتمیک: فقط یک instance این رویداد را می‌فرستد (و اگر در میانه کرش کند، ۲ دقیقه بعد دوباره تلاش می‌شود)
    const { data: claimed } = await db.from("order_events")
      .update({ attempts: ev.attempts + 1, next_attempt_at: new Date(Date.now() + 120e3).toISOString() })
      .eq("id", ev.id).eq("attempts", ev.attempts).is("delivered_at", null).select("id");
    if (!claimed?.length) continue;
    const attempts = ev.attempts + 1;
    const { data: sh } = await db.from("shops").select("id,name,webhook_url,webhook_secret_enc").eq("id", ev.shop_id).maybeSingle();
    if (!sh?.webhook_url) { await db.from("order_events").update({ delivered_at: nowIso(), last_error: "webhook_removed" }).eq("id", ev.id); continue; }
    const r = await postWebhook(sh, ev.event, String(ev.id), JSON.stringify({ id: ev.id, ...ev.payload }));
    if (r.ok) {
      sent++;
      await db.from("order_events").update({ delivered_at: nowIso(), last_status: r.status ?? null, last_error: null }).eq("id", ev.id);
      if (ev.event === "sms.received" && attempts > 1 && !(await hitDb(`botok:${ev.shop_id}`, 600, 1))) {
        await notifyShop(ev.shop_id, `✅ ارتباط با ربات فروشگاه <b>${esc(sh.name)}</b> برقرار شد؛ پیامک‌های معوق فوروارد می‌شوند.`);
      }
    } else {
      failed++;
      const final = attempts >= MAX_ATTEMPTS;
      await db.from("order_events").update({
        last_status: r.status ?? null, last_error: r.error ?? "failed",
        ...(final ? { failed_at: nowIso() } : { next_attempt_at: new Date(Date.now() + backoffSec(attempts) * 1000).toISOString() }),
      }).eq("id", ev.id);
      if (ev.event === "sms.received" && attempts === 1 && !(await hitDb(`botfail:${ev.shop_id}`, 600, 1))) { // حداکثر یک هشدار در ۱۰ دقیقه
        await notifyShop(ev.shop_id, `⚠️ پیامک بانکی به ربات فروشگاه <b>${esc(sh.name)}</b> نرسید (${esc(r.error)}). دوباره تلاش می‌شود؛ تا آن موقع سفارش‌ها را دستی بررسی کنید.`);
      }
      if (final) {
        await audit("webhook_failed", { order_id: ev.order_id, detail: { event: ev.event, shop: sh.name, error: r.error } });
        await notifyShop(ev.shop_id, `🚨 ارسال وب‌هوک «${esc(ev.event)}» برای فروشگاه <b>${esc(sh.name)}</b> پس از ${attempts} تلاش ناموفق ماند (${esc(r.error)}). وضعیت سفارش را از GET /orders/status بخوانید.`);
      }
    }
  }
  return { sent, failed };
}

// ---------------------------------------------------------------------
// تطبیق پیامک با سفارش (تأیید فقط سمت سرور)
// ---------------------------------------------------------------------
async function reconcile(sms: any) {
  const done = async (status: string, result: string, orderId: string | null = null) => {
    await db.from("sms_messages")
      .update({ status, match_result: result, order_id: orderId, processed_at: nowIso() }).eq("id", sms.id);
    await audit("reconcile", { sms_id: sms.id, order_id: orderId ?? undefined, detail: { status, result } });
    return { status, match_result: result };
  };

  // جمع‌آوری داده‌ها (فقط وقتی لازم است) و سپس تصمیم‌گیری در تابع خالص decide()
  let cands: any[] = [], history: string[] = [], baseline: number | null = null, over: any[] = [];
  if (sms.direction === "credit" && sms.parsed_amount) {
    const at = new Date(sms.received_at);
    ({ data: cands } = await db.from("orders").select("*")
      .eq("shop_id", sms.shop_id).eq("status", "pending").eq("expected_amount", sms.parsed_amount)
      .lte("created_at", new Date(+at + 120e3).toISOString()) // تحمل اختلاف ساعت دستگاه
      .gte("expires_at", at.toISOString()));
    cands = cands ?? [];
    if (!cands.length) {
      const { data: old } = await db.from("orders").select("status")
        .eq("shop_id", sms.shop_id).eq("expected_amount", sms.parsed_amount).neq("status", "pending")
        .gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString()).limit(5);
      history = (old ?? []).map((o: any) => o.status);
      if (sms.parsed_card_last4) { // واریز اضافه: سفارش در انتظار با مبلغ کمتر و همان کارت
        ({ data: over } = await db.from("orders").select("id,card_last4")
          .eq("shop_id", sms.shop_id).eq("status", "pending").eq("card_last4", sms.parsed_card_last4).lt("expected_amount", sms.parsed_amount)
          .lte("created_at", new Date(+at + 120e3).toISOString()).gte("expires_at", at.toISOString()).limit(3));
        over = over ?? [];
      }
    } else if (cands.length === 1 && sms.parsed_card_last4) {
      const { data: cb } = await db.from("card_balances").select("balance")
        .eq("shop_id", sms.shop_id).eq("card_last4", sms.parsed_card_last4).maybeSingle();
      baseline = cb ? Number(cb.balance) : null;
    }
  }
  let capUse = Number(await getSetting("auto_confirm_max_amount", 0)), trustOpt: { review: boolean; limitResult: string } | undefined;
  if (cands.length === 1 && cands[0].customer && (await getSetting("smart_trust", false))) { // سقف هوشمند (اختیاری): جدید ×۰٫۵، قابل‌اعتماد ×۲، پرخطر = دستی
    const pol = trustPolicy(capUse, (await customerTrust(sms.shop_id, cands[0].customer)).tier); capUse = pol.cap; trustOpt = { review: pol.review, limitResult: pol.limitResult };
  }
  const dec = decide(sms, cands, history, baseline, await getSetting("require_balance_check", true), capUse, over, trustOpt);
  if (!dec.confirm) return done(dec.status, dec.result, dec.orderId);

  const { data: ok, error } = await db.rpc("confirm_order", { p_order: dec.orderId, p_sms: sms.id });
  if (error || !ok) return done("needs_review", "order_not_pending", dec.orderId); // مسابقه با لغو/تأیید هم‌زمان
  const res = await done("confirmed", "matched", dec.orderId);
  await emitOrderEvent(dec.orderId!, "order.confirmed");
  return res;
}

async function updateBaseline(s: any) {
  if (s.parsed_balance == null || !s.parsed_card_last4) return;
  const { data: cur } = await db.from("card_balances").select("source_received_at")
    .eq("shop_id", s.shop_id).eq("card_last4", s.parsed_card_last4).maybeSingle();
  if (cur && new Date(cur.source_received_at) >= new Date(s.received_at)) return;
  await db.from("card_balances").upsert({
    shop_id: s.shop_id, card_last4: s.parsed_card_last4, balance: s.parsed_balance, source_received_at: s.received_at,
  });
}

// ---------------------------------------------------------------------
// API دستگاه‌ها (اندروید / ویندوز)
// ---------------------------------------------------------------------
async function authDevice(req: Request) {
  const t = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!t) return null;
  const { data } = await db.from("devices").select("*")
    .eq("token_hash", await sha256(t)).eq("is_active", true).is("revoked_at", null).maybeSingle();
  if (data) {
    await db.from("devices").update({ last_seen_at: nowIso(), offline_notified: false }).eq("id", data.id);
    if (data.offline_notified) {
      await emitShopEvent(data.shop_id, "device.online", { device: { id: data.id, short_id: data.short_id, name: data.name, platform: data.platform } });
      await refreshSales(data.shop_id);
    }
  }
  return data; // لغو دسترسی فوراً اعمال می‌شود چون هر درخواست دوباره بررسی می‌شود
}

async function handlePair(req: Request) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b.code !== "string" || typeof b.name !== "string" || !["android", "windows"].includes(b.platform)) {
    return err("bad_request", 400);
  }
  const raw = b.code.trim();
  const act = normalizeActivation(raw);
  const strict = await getSetting("require_bot_activation", true); // قفل: فقط کد فعال‌سازی (ساخته‌ی ربات/مدیر) پذیرفته می‌شود
  if (strict && !act) return err("invalid_or_expired_code", 403);
  let pq = db.from("pairing_codes").update({ used_at: nowIso() })
    .eq("code_hash", await sha256(act ?? raw.toUpperCase())).is("used_at", null).is("revoked_at", null).gt("expires_at", nowIso());
  if (act) pq = pq.eq("kind", "activation");
  const { data: pc } = await pq.select().maybeSingle(); // مصرف اتمیک: یک بار و تا قبل از انقضا
  if (!pc) return err("invalid_or_expired_code", 403);
  const { data: shp } = await db.from("shops").select("name,is_active,bot_username").eq("id", pc.shop_id).maybeSingle();
  if (shp && !shp.is_active) return err("shop_inactive", 403);

  const token = randomToken();
  const { data: dev, error } = await db.from("devices").insert({
    shop_id: pc.shop_id, name: b.name.slice(0, 60), platform: b.platform,
    app_version: String(b.app_version ?? "").slice(0, 20), os_version: String(b.os_version ?? "").slice(0, 40),
    token_hash: await sha256(token), last_seen_at: nowIso(), token_issued_at: nowIso(),
  }).select().single();
  if (error) throw error;
  await db.from("pairing_codes").update({ device_id: dev.id }).eq("code_hash", pc.code_hash);
  await audit("device_paired", { device_id: dev.id, detail: { platform: b.platform, name: dev.name } });
  await notifyShop(pc.shop_id, `📱 دستگاه جدید جفت شد: <b>${esc(dev.name)}</b> (${dev.platform})`);
  if (pc.kind === "activation") await emitShopEvent(pc.shop_id, "device.activated", {
    activation: { code_id: String(pc.code_hash).slice(0, 12), label: pc.label ?? null }, device: { id: dev.id, name: dev.name, platform: dev.platform, app_version: dev.app_version },
  });
  // bot: هویت رباتی که این کد را صادر کرده؛ برنامه آن را نشان می‌دهد و ذخیره می‌کند
  return json({ ok: true, device_id: dev.id, token, server_version: SERVER_VERSION, allowed_senders: await getSenders(), bot: { name: shp?.name ?? null, username: shp?.bot_username ?? null } });
}

/** فهرست مودم‌ها از کلاینت ویندوز (نام پورت، سازنده/مدل، سیگنال، وضعیت، آخرین دریافت) — فقط فیلدهای مجاز و کوتاه‌شده. */
function cleanModems(a: any[]) {
  const s = (v: unknown, n: number) => (v == null || v === "" ? null : String(v).slice(0, n));
  const t = (v: unknown) => { const d = new Date(String(v ?? "")); return isNaN(+d) ? null : d.toISOString(); };
  return a.slice(0, 8).map((m) => ({
    port: s(m?.port, 20), name: s(m?.name, 40), manufacturer: s(m?.manufacturer, 40), model: s(m?.model, 60),
    status: s(m?.status, 20), signal: Number.isFinite(Number(m?.signal)) && m?.signal !== null ? Number(m.signal) : null,
    default: m?.default === true, last_rx: t(m?.last_rx),
  }));
}

async function handleHeartbeat(req: Request, dev: any) {
  const b = await req.json().catch(() => ({}));
  const patch = {
    queue_size: Math.max(0, Number(b.queue_size) || 0),
    modem_status: b.modem_status ? String(b.modem_status).slice(0, 40) : null,
    signal: Number.isFinite(Number(b.signal)) ? Number(b.signal) : null,
    sms_source: b.sms_source ? String(b.sms_source).slice(0, 20) : null,
    app_version: b.app_version ? String(b.app_version).slice(0, 20) : dev.app_version,
    last_error: b.last_error ? String(b.last_error).slice(0, 200) : null,
    heartbeat_interval_sec: clampInterval(b.heartbeat_interval_sec) ?? dev.heartbeat_interval_sec ?? null, // آستانه‌ی آفلاین بر اساس همین
    ...(Array.isArray(b.modems) ? { modem_info: cleanModems(b.modems) } : {}),
  };
  const health = cleanHealth(b.health), ev = evalHealth(health), sims = cleanSims(b.sims);
  let hist: unknown = null;
  if (health) hist = pushHist((await db.from("devices").select("health_hist").eq("id", dev.id).maybeSingle()).data?.health_hist, health, Date.now());
  await db.from("devices").update({ ...patch, ...(sims ? { sims } : {}), ...(health ? { health, health_status: ev.status, health_hist: hist } : {}) }).eq("id", dev.id);
  const tr = health ? healthTransition(dev.health_status, ev.status) : null;
  if (tr) {
    const why = ev.issues.map((i) => ISSUE_TEXT_FA[i]).join("، ");
    await notifyShop(dev.shop_id, tr === "alert" ? `⚠️ <b>${esc(dev.name)}</b> نمی‌تواند پیامک بگیرد: ${esc(why)}` : `✅ سلامت <b>${esc(dev.name)}</b> برگشت.`);
    await emitShopEvent(dev.shop_id, "device.health", { device: { id: dev.id, short_id: dev.short_id, name: dev.name, platform: dev.platform }, health: { status: ev.status, issues: ev.issues, ...health } });
    await refreshSales(dev.shop_id);
  }
  if (patch.modem_status === "error" && dev.modem_status !== "error") {
    await notifyShop(dev.shop_id, `🚨 خطای مودم در <b>${esc(dev.name)}</b>: ${esc(patch.last_error ?? "")}`);
  }
  const min = await getSetting<string>("min_client_version", "0");
  return json({
    ok: true, server_time: nowIso(), server_version: SERVER_VERSION, allowed_senders: await getSenders(),
    min_client_version: min, update_required: !!patch.app_version && versionLt(patch.app_version, min), token_rotate_due: !!dev.token_rotate_due,
    ...(await updateInfo(dev.platform, patch.app_version)),
  });
}

/** اعلان نسخه‌ی جدید بر اساس پلتفرم دستگاه (کلیدهای latest_* در تنظیمات). فقط آدرس https برمی‌گردد؛ sha256 فقط برای ویندوز. */
async function updateInfo(platform: string, appVersion: string | null | undefined) {
  const win = platform === "windows";
  const p = win ? "windows" : "android";
  const latest = String(await getSetting<string>(`latest_${p}_version`, "") ?? "");
  const out: Record<string, unknown> = {
    latest_version: latest, update_url: safeUpdateUrl(await getSetting<string>(`${p}_update_url`, "")),
    update_available: !!latest && !!appVersion && versionLt(appVersion, latest),
  };
  if (win) { const h = String(await getSetting<string>("windows_update_sha256", "") ?? ""); out.update_sha256 = sha256SettingOk(h) ? h.toLowerCase() : ""; }
  return out;
}

/** GET /report — گزارش کوتاه فروشگاهِ همین دستگاه برای کلاینت‌ها (بدون متن پیامک، کارت و توکن). */
async function handleReport(url: URL, dev: any) {
  const r = reportRange(url.searchParams.get("range") ?? "today");
  if (!r) return err("bad_request", 400, "range باید today|yesterday|7d|30d باشد");
  const [{ data: rows }, { data: shop }] = await Promise.all([
    db.from("sms_messages").select("status,parsed_amount,created_at").eq("shop_id", dev.shop_id)
      .gte("created_at", r.from).lt("created_at", r.to).limit(5000),
    db.from("shops").select("name").eq("id", dev.shop_id).maybeSingle(),
  ]);
  const totals = { received: 0, confirmed: 0, needs_review: 0, rejected: 0, duplicate: 0, error: 0, confirmed_amount: 0 };
  const by: Record<string, { date: string; received: number; confirmed: number; needs_review: number }> =
    Object.fromEntries(r.days.map((d) => [d, { date: d, received: 0, confirmed: 0, needs_review: 0 }]));
  for (const x of rows ?? []) {
    totals.received++;
    const d = by[tehranDate(+new Date(x.created_at))];
    if (d) d.received++;
    if (x.status === "confirmed") { totals.confirmed++; totals.confirmed_amount += Number(x.parsed_amount ?? 0); if (d) d.confirmed++; }
    else if (x.status === "needs_review") { totals.needs_review++; if (d) d.needs_review++; }
    else if (x.status === "rejected" || x.status === "duplicate" || x.status === "error") totals[x.status as "rejected" | "duplicate" | "error"]++;
  }
  return json({
    ok: true, shop_name: shop?.name ?? "", range: r.range, from: r.from, to: r.to, totals, daily: r.days.map((d) => by[d]),
    device: { queue_size: Number(dev.queue_size) || 0, last_seen_at: nowIso() },
  });
}

async function handleSms(req: Request, dev: any) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b.sender !== "string" || typeof b.body !== "string") return err("bad_request", 400);
  const sender = b.sender.trim().toUpperCase();
  const body = normDigits(b.body).trim();
  if (!sender || sender.length > 32 || !body || body.length > 2000) return err("bad_request", 400);

  const { data: shp } = await db.from("shops").select("is_active").eq("id", dev.shop_id).maybeSingle();
  if (shp && !shp.is_active) return err("shop_inactive", 423); // 423 (نه 403): کلاینت‌ها پیامک را در صف نگه می‌دارند و بعداً دوباره می‌فرستند

  // فقط فرستنده‌های مجاز بانکی؛ پیامک شخصی هرگز ذخیره نمی‌شود
  if (!(await getSenders()).map((s) => s.toUpperCase()).includes(sender)) {
    await audit("sender_rejected", { device_id: dev.id, detail: { sender } });
    return err("sender_not_allowed", 403);
  }
  const source = ["phone", "modem", "manual"].includes(b.source) ? b.source : dev.platform === "windows" ? "modem" : "phone";
  const t = new Date(b.received_at);
  const recvAt = isNaN(+t) || +t > Date.now() + 5 * 60e3 ? new Date() : t;

  const bodyHash = await sha256(`${dev.shop_id}|${sender}|${body}`);
  const idem = await sha256(`${dev.id}|${b.client_id ?? bodyHash + recvAt.toISOString()}`);

  const replyExisting = async (key: string) => {
    const { data: ex } = await db.from("sms_messages").select("id,status,match_result").eq("idempotency_key", key).single();
    return json({ ok: true, server_id: ex.id, status: ex.status, match_result: ex.match_result, duplicate: true });
  };
  // ۱) تکرار ارسال از همان دستگاه (Retry صف)
  const { data: again } = await db.from("sms_messages").select("id").eq("idempotency_key", idem).maybeSingle();
  if (again) return replyExisting(idem);

  // ۲) تکرار بین دستگاه‌ها (گوشی + مودم) در بازه ±۱۰ دقیقه
  const w = 10 * 60e3;
  const { data: dupOf } = await db.from("sms_messages").select("id")
    .eq("shop_id", dev.shop_id).eq("body_hash", bodyHash).neq("status", "duplicate")
    .gte("received_at", new Date(+recvAt - w).toISOString()).lte("received_at", new Date(+recvAt + w).toISOString())
    .limit(1).maybeSingle();

  const allRules = await getSetting<Record<string, any>>("sender_patterns", {});
  const p = parseSms(body, allRules[sender]); // قوانین اختصاصی همان فرستنده (در صورت وجود)
  const { data: sms, error } = await db.from("sms_messages").insert({
    shop_id: dev.shop_id, device_id: dev.id, idempotency_key: idem, body_hash: bodyHash,
    body_enc: await encrypt(body), sender, source, sim_slot: [1, 2].includes(Number(b.sim_slot)) ? Number(b.sim_slot) : null, source_ref: b.modem_id ? String(b.modem_id).slice(0, 40) : null, entered_by: b.entered_by ? String(b.entered_by).slice(0, 40) : null,
    received_at: recvAt.toISOString(), direction: p.direction, parsed_amount: p.amount,
    parsed_card_last4: p.cardLast4, parsed_balance: p.balance,
    ...(dupOf ? { status: "duplicate", duplicate_of: dupOf.id, match_result: "duplicate", processed_at: nowIso() } : {}),
  }).select().single();
  if (error) {
    if (error.code === "23505") return replyExisting(idem);
    throw error;
  }
  await audit("sms_received", { device_id: dev.id, sms_id: sms.id, detail: { source, duplicate: !!dupOf } });
  if (dupOf) return json({ ok: true, server_id: sms.id, status: "duplicate", duplicate: true });

  // پیامک مشکوک (لینک/درخواست رمز/…) هرگز خودکار تأیید نمی‌شود؛ برای بررسی دستی می‌رود
  const trust = p.direction === "credit" && (await getSetting("fake_sms_guard", true))
    ? assessSms(body, { trustedDomains: (await getSetting<string[]>("fake_sms_trusted_domains", [])) ?? [] }) : { suspicious: false, reasons: [] as string[] };
  let result;
  if (trust.suspicious) {
    await db.from("sms_messages").update({ status: "needs_review", match_result: "suspicious", processed_at: nowIso() }).eq("id", sms.id);
    await audit("sms_suspicious", { sms_id: sms.id, device_id: dev.id, detail: { reasons: trust.reasons } });
    result = { status: "needs_review", match_result: "suspicious" };
  } else result = await reconcile(sms);
  await updateBaseline(sms);
  await announce(sms, body, result, recvAt);
  if (trust.suspicious) await notifyShop(sms.shop_id, `🚨 <b>پیامک مشکوک (احتمال جعلی)</b> <code>${esc(sms.short_id)}</code>: ${esc(trust.reasons.map((x) => REASON_FA[x as keyof typeof REASON_FA] ?? x).join("، "))}.\nخودکار تأیید نشد؛ قبل از تأیید دستی مطمئن شوید پول واقعاً در حساب است.`);
  await forwardSms(sms, body, result, recvAt);
  // توجه: ok=true یعنی «پیامک در سرور ثبت شد»، نه «پرداخت تأیید شد»
  // مبلغ برای صدای «مبلغ بزرگ» روی گوشی؛ برای پیام رمز یک‌بارمصرف مبلغ داده نمی‌شود (عدد رمز را تحلیلگر مبلغ می‌خواند)
  return json({ ok: true, server_id: sms.id, ...result, amount: isOtp(body) ? null : (sms.parsed_amount ?? null), duplicate: false });
}

/** هر پیام بانکی (واریز، برداشت، مانده، …) به ربات فوروارد می‌شود؛ نیازمندِ بررسی‌ها دکمه‌ی تأیید/رد دارند. */
/** رویداد sms.received برای وب‌هوک فروشگاه/ربات فروش: هر پیامک بانکی پارس‌شده با نتیجه‌ی تطبیق؛ ربات بقیه‌ی کارها را انجام می‌دهد. */
async function forwardSms(sms: any, body: string, result: { status: string; match_result: string }, recvAt: Date) {
  try {
    if (result.status === "rejected" || result.status === "error") return;
    const { data: sh } = await db.from("shops").select("webhook_url,forward_sms,forward_body").eq("id", sms.shop_id).maybeSingle();
    if (!sh?.webhook_url || sh.forward_sms === false) return;
    const { data: fresh } = await db.from("sms_messages").select("order_id").eq("id", sms.id).maybeSingle();
    const rk = replyKeyFor({ status: result.status, match_result: result.match_result, direction: sms.direction });
    const ordShort = fresh?.order_id ? (await db.from("orders").select("short_id").eq("id", fresh.order_id).maybeSingle()).data?.short_id : null;
    const reply_text = rk && !isOtp(body) ? renderReply(rk, { amount: sms.parsed_amount, order: ordShort, at: recvAt }, await getSetting<unknown>("reply_templates", {})) : null; // پاسخ آماده برای مشتری؛ ارسالش با ربات فروشگاه است
    await emitShopEvent(sms.shop_id, "sms.received", { reply_text, sms: {
      id: sms.id, short_id: sms.short_id, sender: sms.sender, source: sms.source, received_at: sms.received_at, direction: sms.direction,
      amount: sms.parsed_amount, card_last4: sms.parsed_card_last4, balance: sms.parsed_balance,
      status: result.status, match_result: result.match_result, order_id: fresh?.order_id ?? null,
      late: Date.now() - +recvAt > 6 * 3600e3, ...(sh.forward_body === true ? { body } : {}),
    } });
  } catch (e) { console.error("forward_sms_failed", String((e as Error)?.message ?? e)); }
}

async function announce(sms: any, body: string, result: { status: string; match_result: string }, recvAt: Date) {
  if (Date.now() - +recvAt > 6 * 3600e3) return; // پیامک‌های بازیابی‌شده‌ی قدیمی (Backfill) فید نمی‌شوند
  const ctx = await smsCtx(sms, body, result, recvAt);
  await fanout(sms, ctx); // کانال‌های خروجی مستقل از «فید تلگرام» کار می‌کنند
  const feedOn = await getSetting("forward_all", true);
  if (!feedOn && result.status !== "needs_review") return; // با خاموش بودن فید، فقط موارد نیازمند بررسی اعلام می‌شوند
  const brand = await getSetting<string>("brand_title", DEFAULT_BRAND);
  const base = { sender: sms.sender, at: recvAt, source: sms.source, status: result.status, result: result.match_result, sim: sms.sim_slot, amount: ctx.amount, shortId: sms.short_id,
    brand: brand || null, bank: ctx.bank ?? null, direction: ctx.direction ?? null, card: ctx.card || null, order: ctx.order || null, shop: ctx.shop ?? null, device: ctx.device || null };
  const f = buildFeed({ ...base, body, balance: ctx.balance ?? null, showOtp: await getSetting("forward_otp", false) });
  const lite = buildFeed({ ...base, body, hideBody: true, balance: null }).text; // اپراتور/ناظر: بدون متن، بدون موجودی
  const tag = await botForwardLine(sms.shop_id, result.status);
  const tpl = await getSetting<string>("feed_template", ""); // قالب دلخواه مدیر برای پیام تلگرام (خالی = قالب پیش‌فرض)
  const custom = tpl && !templateError(tpl) ? `${esc(renderTemplate(tpl, ctx))}\n🆔 <code>${sms.short_id}</code>` : null;
  await notifyShop(sms.shop_id, (custom ?? f.text) + tag, { feed: true, markup: f.markup, lite: lite + tag });
}

/** متن امن برای قالب‌ها و فید: کارت ماسک و رمز یک‌بارمصرف حذف می‌شود؛ مبلغ/کارت/موجودی پیام رمز هم بیرون نمی‌رود. موجودی طبق تنظیم feed_show_balance (پیش‌فرض روشن). */
async function smsCtx(sms: any, body: string, result: { status: string; match_result: string }, recvAt: Date): Promise<Ctx> {
  const otp = isOtp(body) && !(await getSetting("forward_otp", false));
  const { data: dv } = await db.from("devices").select("name").eq("id", sms.device_id).maybeSingle();
  const orderId = (await db.from("sms_messages").select("order_id").eq("id", sms.id).maybeSingle()).data?.order_id ?? sms.order_id;
  const order = orderId ? ((await db.from("orders").select("short_id").eq("id", orderId).maybeSingle()).data?.short_id ?? "") : "";
  const shop = (await db.from("shops").select("name").eq("id", sms.shop_id).maybeSingle()).data?.name ?? null;
  const showBal = await getSetting("feed_show_balance", true), banks = await getSetting<unknown>("bank_names", {});
  return { sender: sms.sender, body: otp ? "🔒 (رمز/کد امنیتی؛ متن ارسال نشد)" : maskCards(body).slice(0, 1000), amount: otp ? null : (sms.parsed_amount ?? null),
    card: otp ? "" : (sms.parsed_card_last4 ?? ""), at: recvAt, device: dv?.name ?? "", sim: sms.sim_slot ?? null, status: result.status, result: result.match_result, id: sms.short_id, order,
    bank: bankName(sms.sender, banks), direction: sms.direction ?? null, balance: otp || !showBal ? null : (sms.parsed_balance ?? null), shop };
}

/** یک ارسال به کانال خارجی؛ ریدایرکت دنبال نمی‌شود و آدرس هر بار دوباره برای SSRF بررسی می‌شود. */
async function sendChannel(ch: any, text: string, meta: Record<string, unknown>): Promise<{ ok: boolean; status?: number; error?: string }> {
  let url: string; try { url = await decrypt(ch.url_enc); } catch { return { ok: false, error: "decrypt_failed" }; }
  const bad = channelUrlError(ch.kind, url); if (bad) return { ok: false, error: bad };
  const rq = buildChannelRequest(ch.kind, url, text, meta);
  try {
    const r = await fetch(rq.url, { ...rq.init, redirect: "manual", signal: AbortSignal.timeout(6000) });
    await r.body?.cancel().catch(() => {});
    // Google Apps Script بعد از اجرای doPost با ۳۰۲ جواب می‌دهد (اجرا انجام شده)؛ این استثنا فقط برای همین میزبان است و ریدایرکت دنبال نمی‌شود
    const gas = r.status >= 300 && r.status < 400 && hostOf(url) === "script.google.com";
    return (r.status >= 200 && r.status < 300) || gas ? { ok: true, status: r.status } : { ok: false, status: r.status, error: `http_${r.status}` };
  } catch (e) { return { ok: false, error: (e as Error)?.name === "TimeoutError" ? "timeout" : "network_error" }; }
}

/** پخش پیامک به کانال‌های فعال فروشگاه (طبق فیلتر هر کانال). هرگز خطا پرتاب نمی‌کند؛ ۱۰ شکست پیاپی کانال را غیرفعال و به مدیر اطلاع می‌دهد. */
async function fanout(sms: any, ctx: Ctx) {
  try {
    const { data: chans } = await db.from("shop_channels").select("id,shop_id,kind,name,url_enc,template,filters,fail_count").eq("shop_id", sms.shop_id).eq("is_active", true);
    await Promise.allSettled((chans ?? []).map(async (ch: any) => {
      if (!matchChannel(ch.filters, ctx)) return;
      const r = await sendChannel(ch, renderTemplate(ch.template, ctx), { sms: { id: ctx.id, sender: ctx.sender, amount: ctx.amount, card_last4: ctx.card || null, status: ctx.status, result: ctx.result, sim: ctx.sim, device: ctx.device, at: ctx.at.toISOString() } });
      const fails = r.ok ? 0 : (ch.fail_count ?? 0) + 1, off = fails >= 10;
      await db.from("shop_channels").update({ last_status: r.ok ? "ok" : r.error, last_at: nowIso(), fail_count: fails, ...(off ? { is_active: false } : {}) }).eq("id", ch.id);
      if (off) await notifyShop(ch.shop_id, `🔌 کانال «${esc(ch.name)}» بعد از ۱۰ شکست پیاپی غیرفعال شد (${esc(r.error ?? "")}). آدرس را بررسی و دوباره فعالش کنید.`);
    }));
  } catch (e) { console.error("fanout", e); }
}

/** خط «🤖 به ربات … فوروارد شد» برای اعلان صاحب فروشگاه؛ فقط اگر این پیامک واقعاً به وب‌هوک ربات می‌رود (همان شرط forwardSms). */
async function botForwardLine(shopId: string, status: string): Promise<string> {
  try {
    if (status === "rejected" || status === "error") return "";
    const { data: sh } = await db.from("shops").select("name,webhook_url,forward_sms,bot_username").eq("id", shopId).maybeSingle();
    if (!sh?.webhook_url || sh.forward_sms === false) return "";
    return `\n🤖 به ربات <b>${esc(sh.bot_username ? "@" + sh.bot_username : sh.name)}</b> فوروارد شد`;
  } catch { return ""; }
}

/** کلاینت‌ها نام فرستنده‌های «سرویس» (حروفی یا کدکوتاه) را پیشنهاد می‌دهند تا مدیر یک‌جا انتخابشان کند. بدون متن پیامک. */
async function handleSuggest(req: Request, dev: any) {
  const b = await req.json().catch(() => null);
  const items = Array.isArray(b?.items) ? b.items.slice(0, 200) : [];
  const ok = (s: string) => /^[A-Z][A-Z0-9 ._-]{1,31}$/.test(s) || /^\d{3,8}$/.test(s); // شماره موبایل افراد پذیرفته نمی‌شود
  const clean = items.map((i: any) => ({ sender: String(i?.sender ?? "").trim().toUpperCase(), n: Math.max(1, Number(i?.count) || 1) })).filter((i: any) => ok(i.sender));
  if (clean.length) {
    const { data: ex } = await db.from("sender_candidates").select("sender,seen_count").in("sender", clean.map((i: any) => i.sender));
    const old = Object.fromEntries((ex ?? []).map((r: any) => [r.sender, r.seen_count]));
    for (const i of clean) await db.from("sender_candidates").upsert({ sender: i.sender, seen_count: Math.max(old[i.sender] ?? 0, i.n), last_seen: nowIso(), device_id: dev.id });
  }
  await audit("senders_suggested", { device_id: dev.id, detail: { count: clean.length } });
  return json({ ok: true, accepted: clean.length });
}

/** تأیید/رد رسید از گوشی: علاوه بر توکن دستگاه، کد مدیریت جدا (MANAGE_CODE) لازم است و فقط فروشگاه همان دستگاه. */
async function handleReceipts(path: string, req: Request, dev: any) {
  const b = await req.json().catch(() => null);
  const secret = Deno.env.get("MANAGE_CODE") ?? "";
  if (secret.length < 10 || !dev.shop_id) return err("manage_disabled", 403);
  if (await sha256(String(b?.manage_code ?? "")) !== await sha256(secret)) {
    if (await hitDb(`manage:${dev.id}`, 900, 5)) return err("rate_limited", 429);
    return err("bad_manage_code", 403);
  }
  if (path === "/receipts") {
    const sms = await db.from("sms_messages").select("id,sender,parsed_amount,received_at")
      .eq("shop_id", dev.shop_id).eq("status", "needs_review").order("received_at", { ascending: false }).limit(30);
    const orders = await db.from("orders").select("id,short_id,amount")
      .eq("shop_id", dev.shop_id).eq("status", "pending").limit(100);
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const auto = await db.from("sms_messages").select("id", { count: "exact", head: true })
      .eq("shop_id", dev.shop_id).eq("status", "confirmed").neq("match_result", "manual").gte("received_at", since);
    const bad = await db.from("sms_messages").select("sender,parsed_amount,received_at,status,match_result")
      .eq("shop_id", dev.shop_id).in("status", ["needs_review", "rejected", "duplicate", "error"]).gte("received_at", since)
      .order("received_at", { ascending: false }).limit(50);
    return json({ ok: true, receipts: sms.data ?? [], orders: orders.data ?? [], auto: auto.count ?? 0, mismatches: bad.data ?? [] });
  }
  const { data: s } = await db.from("sms_messages").select("id,status").eq("id", String(b?.sms ?? "")).eq("shop_id", dev.shop_id).maybeSingle();
  if (!s || s.status !== "needs_review") return err("not_reviewable", 409);
  if (b.action === "confirm") {
    const { data: o } = await db.from("orders").select("id").eq("id", String(b.order ?? "")).eq("shop_id", dev.shop_id).maybeSingle();
    if (!o) return err("order_not_found", 404);
    const { data: ok, error } = await db.rpc("confirm_order", { p_order: o.id, p_sms: s.id });
    if (error || !ok) return err("order_not_pending", 409);
    await db.from("sms_messages").update({ status: "confirmed", match_result: "manual", order_id: o.id, processed_at: nowIso() }).eq("id", s.id);
    await audit("manual_confirm", { device_id: dev.id, sms_id: s.id, order_id: o.id });
    await emitOrderEvent(o.id, "order.confirmed");
  } else if (b.action === "reject") {
    await db.from("sms_messages").update({ status: "rejected", match_result: "manual_reject", processed_at: nowIso() }).eq("id", s.id).eq("status", "needs_review");
    await audit("manual_reject", { device_id: dev.id, sms_id: s.id });
  } else return err("bad_request", 400);
  return json({ ok: true });
}

async function handleRotate(dev: any) {
  const token = randomToken();
  await db.from("devices").update({ token_hash: await sha256(token), token_issued_at: nowIso() }).eq("id", dev.id);
  await audit("token_rotated", { device_id: dev.id });
  return json({ ok: true, token });
}

// ---------------------------------------------------------------------
// API سفارش‌ها (برای سیستم فروشگاه) و Cron
// ---------------------------------------------------------------------
const newShopApiKey = () => "sk_" + randomToken();

/** احراز هویت API سفارش‌ها: کلید فروشگاه («sk_…» → فقط همان فروشگاه) یا کلید سراسری قدیمی (همه‌ی فروشگاه‌ها). */
async function ordersAuth(req: Request): Promise<{ ok: boolean; shopId: string | null }> {
  const k = req.headers.get("x-api-key") ?? "";
  if (!k) return { ok: false, shopId: null };
  if (k.startsWith("sk_")) {
    const { data } = await db.from("shops").select("id").eq("api_key_hash", await sha256(k)).maybeSingle();
    return data ? { ok: true, shopId: data.id } : { ok: false, shopId: null };
  }
  if ((await getSetting("allow_global_orders_key", true)) && (await safeEqual(k, env("ORDERS_API_KEY")))) return { ok: true, shopId: null };
  return { ok: false, shopId: null };
}

/** کدهای فعال‌سازی توسط ربات (کلید API همان فروشگاه): ساخت، راستی‌آزمایی (آیا این کد از همین ربات است؟)، ابطال، فهرست. */
async function handleActivation(req: Request, path: string, url: URL, scope: string | null) {
  const body: any = req.method === "POST" ? await req.json().catch(() => null) : {};
  if (!body) return err("bad_request", 400);
  const shopId = scope ?? (body.shop_id ?? url.searchParams.get("shop_id"));
  if (!shopId) return err("bad_request", 400);
  if (scope && body.shop_id && String(body.shop_id) !== scope) return err("forbidden_shop", 403);
  const { data: shop } = await db.from("shops").select("id,name,is_active,bot_username").eq("id", String(shopId)).maybeSingle();
  if (!shop) return err("shop_not_found", 404);
  const base = "/orders/activation-codes", by = `bot:${shop.name}`;
  const CODE_COLS = "code_hash,shop_id,kind,label,expires_at,used_at,revoked_at,device_id";
  const dev = async (id: string | null) => {
    if (!id) return null;
    const { data: d } = await db.from("devices").select("id,name,platform,app_version,is_active,revoked_at,last_seen_at").eq("id", id).maybeSingle();
    return d ? { id: d.id, name: d.name, platform: d.platform, app_version: d.app_version, active: !!d.is_active && !d.revoked_at, last_seen_at: d.last_seen_at } : null;
  };
  const view = async (r: any) => ({ code_id: String(r.code_hash).slice(0, 12), label: r.label ?? null, state: codeState(r, Date.now()), expires_at: r.expires_at, used_at: r.used_at ?? null, device: await dev(r.device_id) });

  if (req.method === "GET" && path === base) {
    const { data } = await db.from("pairing_codes").select(CODE_COLS).eq("shop_id", shop.id).eq("kind", "activation").order("expires_at", { ascending: false }).limit(100);
    return json({ ok: true, items: await Promise.all((data ?? []).map(view)) });
  }
  if (req.method !== "POST") return err("not_found", 404);

  if (path === base) {
    if (!shop.is_active) return err("shop_inactive", 409);
    if (await hitDb(`actgen:${shop.id}`, 3600, 200)) return err("rate_limited", 429);
    if (body.label !== undefined && !labelOk(body.label)) return err("bad_request", 400);
    const ttl = body.ttl_hours ?? DEFAULT_TTL_HOURS;
    if (!ttlHoursOk(ttl)) return err("bad_request", 400);
    const code = genActivationCode(), hash = await sha256(normalizeActivation(code)!), expires = new Date(Date.now() + ttl * 3600e3).toISOString();
    const { error } = await db.from("pairing_codes").insert({ code_hash: hash, shop_id: shop.id, kind: "activation", label: body.label ?? null, created_by: by, expires_at: expires });
    if (error) throw error;
    await audit("activation_code_created", { actor: by, detail: { label: body.label ?? null, ttl_hours: ttl } });
    const server = url.origin + url.pathname.split("/orders")[0]; // آدرس همین سرویس؛ ربات می‌تواند pair_uri را QR کند یا لینک بدهد
    return json({ ok: true, code, code_id: hash.slice(0, 12), expires_at: expires, bot: shop.bot_username ?? null, pair_uri: `kingsms://pair?server=${encodeURIComponent(server)}&code=${code}` });
  }
  if (path === base + "/verify" || path === base + "/revoke") {
    const norm = normalizeActivation(body.code);
    const { data: row } = norm ? await db.from("pairing_codes").select(CODE_COLS).eq("code_hash", await sha256(norm)).maybeSingle() : { data: null };
    // کد فروشگاه/ربات دیگر مثل «ناشناخته» جواب می‌دهد تا وجودش لو نرود
    const mine = row && row.shop_id === shop.id && row.kind === "activation" ? row : null;
    if (path === base + "/verify") {
      if (!mine) return json({ ok: true, belongs_to_this_bot: false, valid: false, state: "unknown" });
      const v = await view(mine);
      return json({ ok: true, belongs_to_this_bot: true, valid: v.state === "unused", ...v });
    }
    if (!mine) return err("not_found", 404);
    if (!mine.revoked_at) await db.from("pairing_codes").update({ revoked_at: nowIso() }).eq("code_hash", mine.code_hash);
    let revokedDevice = false;
    if (body.revoke_device === true && mine.device_id) {
      await db.from("devices").update({ is_active: false, revoked_at: nowIso() }).eq("id", mine.device_id).eq("shop_id", shop.id);
      revokedDevice = true;
      await emitShopEvent(shop.id, "device.revoked", { activation: { code_id: String(mine.code_hash).slice(0, 12), label: mine.label ?? null }, device: { id: mine.device_id } });
    }
    await audit("activation_code_revoked", { actor: by, device_id: revokedDevice ? mine.device_id : undefined, detail: { revoke_device: revokedDevice } });
    return json({ ok: true, state: "revoked", device_revoked: revokedDevice });
  }
  return err("not_found", 404);
}

/** وضعیت فروش فروشگاه را از روی حالت دستی و سلامت دستگاه‌ها محاسبه، در صورت تغییر ذخیره، اعلان و رویداد می‌فرستد. */
async function refreshSales(shopId: string): Promise<{ open: boolean; reason: string | null; mode: string }> {
  const [{ data: sh }, { data: devs }, auto] = await Promise.all([
    db.from("shops").select("id,name,sales_mode,sales_paused,sales_pause_reason").eq("id", shopId).maybeSingle(),
    db.from("devices").select("is_active,last_seen_at,platform,heartbeat_interval_sec,health_status").eq("shop_id", shopId),
    getSetting<boolean>("auto_pause_sales", true),
  ]);
  if (!sh) return { open: true, reason: null, mode: "auto" };
  const r = evalSales(sh.sales_mode, (devs ?? []).map((d: any) => ({ is_active: !!d.is_active, online: !!d.last_seen_at && isOnline(d), health_status: d.health_status })), auto !== false);
  if (r.open === !sh.sales_paused && (r.reason ?? null) === (sh.sales_pause_reason ?? null)) return { ...r, mode: sh.sales_mode };
  await db.from("shops").update({ sales_paused: !r.open, sales_pause_reason: r.reason }).eq("id", shopId);
  if (r.open !== !sh.sales_paused) { // تغییر باز/بسته؛ فقط همین اعلان و رویداد دارد
    const why = r.reason ? SALES_FA[r.reason] : "";
    await notifyShop(shopId, r.open ? `🟢 فروش فروشگاه <b>${esc(sh.name)}</b> دوباره باز شد.` : `⏸ فروش فروشگاه <b>${esc(sh.name)}</b> متوقف شد: ${esc(why)}.\nتا برگشت گوشی، ربات باید «پرداخت دستی» نشان دهد.`);
    await emitShopEvent(shopId, r.open ? "sales.resumed" : "sales.paused", { sales: { open: r.open, mode: sh.sales_mode, reason: r.reason } });
    await audit(r.open ? "sales_resumed" : "sales_paused", { detail: { shop: sh.name, reason: r.reason } });
  }
  return { ...r, mode: sh.sales_mode };
}

async function handleOrders(req: Request, path: string, url: URL) {
  const auth = await ordersAuth(req);
  if (!auth.ok) return err("unauthorized", 401);
  const scope = auth.shopId; // null = کلید سراسری
  if (path === "/orders/activation-codes" || path.startsWith("/orders/activation-codes/")) return handleActivation(req, path, url, scope);

  if (req.method === "GET" && path === "/orders/sales-status") { // ربات قبل از نمایش درگاه می‌پرسد: فروش باز است؟
    const shop = scope ?? url.searchParams.get("shop_id"); if (!shop) return err("bad_request", 400);
    const r = await refreshSales(shop);
    return json({ ok: true, sales_open: r.open, mode: r.mode, reason: r.reason, message_fa: r.reason ? SALES_FA[r.reason as "manual"] : null });
  }
  if (req.method === "GET" && path === "/orders/status") { // سیستم فروشگاه وضعیت سفارش را می‌پرسد (جایگزین/مکمل وب‌هوک)
    const id = url.searchParams.get("order_id"), ref = url.searchParams.get("ref"), shop = scope ?? url.searchParams.get("shop_id");
    let q = db.from("orders").select(ORDER_COLS);
    if (id) q = q.eq("id", id);
    else if (ref && shop) q = q.eq("shop_id", shop).eq("ref", ref);
    else return err("bad_request", 400);
    if (scope) q = q.eq("shop_id", scope); // کلید فروشگاه هرگز سفارش فروشگاه دیگر را نمی‌بیند
    const { data: o } = await q.maybeSingle();
    if (!o) return err("not_found", 404);
    let payment = null;
    if (o.status === "confirmed" && o.confirmed_sms_id) {
      const { data: s } = await db.from("sms_messages").select("id,short_id,sender,received_at,match_result").eq("id", o.confirmed_sms_id).maybeSingle();
      if (s) payment = { sms_id: s.id, sms_short_id: s.short_id, sender: s.sender, received_at: s.received_at, match: s.match_result };
    }
    return json({ ok: true, order: orderOut(o), payment });
  }
  if (req.method !== "POST") return err("not_found", 404);
  const b = await req.json().catch(() => null);
  if (!b) return err("bad_request", 400);

  if (path === "/orders/cancel") {
    let cq = db.from("orders").update({ status: "cancelled" }).eq("id", String(b.order_id)).eq("status", "pending");
    if (scope) cq = cq.eq("shop_id", scope);
    const { data } = await cq.select("id").maybeSingle();
    if (data) { await audit("order_cancelled", { order_id: data.id }); await emitOrderEvent(data.id, "order.cancelled"); }
    return json({ ok: !!data });
  }
  if (scope) { // کلید فروشگاه: shop_id اختیاری است ولی اگر آمد باید همان فروشگاه باشد
    if (b.shop_id && String(b.shop_id) !== scope) return err("forbidden_shop", 403);
    b.shop_id = scope;
  }
  const amount = Number(b.amount);
  if (!b.shop_id || !Number.isInteger(amount) || amount <= 0) return err("bad_request", 400);
  if (b.card_last4 && !/^\d{4}$/.test(String(b.card_last4))) return err("bad_request", 400);
  const { data: shp } = await db.from("shops").select("is_active").eq("id", String(b.shop_id)).maybeSingle();
  if (!shp) return err("shop_not_found", 404);
  if (!shp.is_active) return err("shop_inactive", 409);
  { const sl = await refreshSales(String(b.shop_id)); if (!sl.open) return json({ ok: false, error: "sales_paused", reason: sl.reason, message_fa: SALES_FA[sl.reason as "manual"] }, 503); }
  const ttl = Number(b.ttl_minutes) || (await getSetting("order_ttl_minutes", 30));
  const customer = b.customer === undefined || b.customer === null || b.customer === "" ? null : String(b.customer).slice(0, 64); // شناسه‌ی پایدار مشتری (اختیاری) برای امتیاز اعتماد
  if (customer && /[\u0000-\u001f]/.test(customer)) return err("invalid_customer", 400);
  const c = await createOrder({ shopId: String(b.shop_id), base: amount, ref: b.ref ? String(b.ref).slice(0, 64) : null, customer, card: b.card_last4 ?? null, ttlMin: ttl, unique: b.unique_amount === false ? false : undefined });
  if (!c.ok) return err(c.error, 409);
  if (!c.duplicate) await audit("order_created", { order_id: c.order.id });
  return json({ ok: true, order: createdOut(c), ...(c.duplicate ? { duplicate: true } : {}) });
}

/** آمار یک فروشگاه برای گزارش (روزانه: از ابتدای امروز تهران؛ هفتگی: ۷ روز اخیر). */
async function gatherDigest(sh: { id: string; name: string }, kind: "daily" | "weekly"): Promise<DigestStats> {
  const since = kind === "weekly" ? new Date(Date.now() - 7 * 864e5).toISOString() : dayStart();
  const [{ data: sms }, { data: ords }, { data: devs }, rev] = await Promise.all([
    db.from("sms_messages").select("status,match_result,parsed_amount,received_at").eq("shop_id", sh.id).gte("created_at", since).limit(20000),
    db.from("orders").select("status").eq("shop_id", sh.id).gte("created_at", since).limit(20000),
    db.from("devices").select("id,is_active,last_seen_at,platform,heartbeat_interval_sec,health_status").eq("shop_id", sh.id),
    db.from("sms_messages").select("id", { count: "exact", head: true }).eq("shop_id", sh.id).eq("status", "needs_review"),
  ]);
  const s = { total: 0, confirmed: 0, confirmed_amount: 0, needs_review: 0, duplicate: 0, suspicious: 0, unmatched: 0, matched: 0, manual: 0 };
  const hours: number[] = Array(24).fill(0);
  const byDay = new Map<string, { date: string; confirmed_amount: number; confirmed: number }>();
  for (const r of sms ?? []) {
    s.total++;
    if (r.status === "confirmed") {
      s.confirmed++; s.confirmed_amount += Number(r.parsed_amount ?? 0);
      hours[Number(new Date(r.received_at).toLocaleString("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hour12: false })) % 24]++;
      const d = new Date(r.received_at).toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
      const x = byDay.get(d) ?? { date: d, confirmed_amount: 0, confirmed: 0 }; x.confirmed++; x.confirmed_amount += Number(r.parsed_amount ?? 0); byDay.set(d, x);
    }
    if (r.status === "needs_review") s.needs_review++;
    if (r.status === "duplicate") s.duplicate++;
    if (r.match_result === "suspicious") s.suspicious++;
    if (r.match_result === "unmatched") s.unmatched++;
    if (r.match_result === "matched") s.matched++;
    if (r.match_result === "manual") s.manual++;
  }
  let prev_amount: number | undefined;
  if (kind === "weekly") { // فروش هفته‌ی قبل برای مقایسه
    const { data: pv } = await db.from("sms_messages").select("parsed_amount").eq("shop_id", sh.id).eq("status", "confirmed")
      .gte("created_at", new Date(Date.now() - 14 * 864e5).toISOString()).lt("created_at", since).limit(20000);
    prev_amount = (pv ?? []).reduce((a: number, r: any) => a + Number(r.parsed_amount ?? 0), 0);
  }
  const o = { created: 0, confirmed: 0, expired: 0, cancelled: 0, pending: 0 };
  for (const r of ords ?? []) { o.created++; if (r.status in o) (o as any)[r.status]++; }
  const act = (devs ?? []).filter((d: any) => d.is_active);
  const devOut = { active: act.length, offline: act.filter((d: any) => !online(d)).length, bad_health: act.filter((d: any) => d.health_status === "bad").length };
  const sc2 = healthScore({ active: devOut.active, online: devOut.active - devOut.offline, bad_health: devOut.bad_health, auto_rate: autoMatchRate(s), review_stuck: rev.count ?? 0 });
  let medalList: string[] | undefined;
  if (kind === "weekly") {
    const ids = (devs ?? []).map((d: any) => d.id);
    const [{ count: confTotal }, { data: oldest }, sa] = await Promise.all([
      db.from("sms_messages").select("id", { count: "exact", head: true }).eq("shop_id", sh.id).eq("status", "confirmed"),
      db.from("sms_messages").select("created_at").eq("shop_id", sh.id).order("created_at", { ascending: true }).limit(1),
      ids.length ? db.from("audit_log").select("id", { count: "exact", head: true }).eq("type", "silence_alert").in("device_id", ids).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()) : Promise.resolve({ count: 0 }),
    ]);
    medalList = medals({ confirmed_total: confTotal ?? 0, age_days: oldest?.[0] ? (Date.now() - +new Date(oldest[0].created_at)) / 864e5 : 0, silence_alerts_30d: (sa as any).count ?? 0, auto_rate: autoMatchRate(s), week_sms: s.total, score: sc2.score });
  }
  return {
    name: sh.name, kind, money, sms: s, orders: o, review_total: rev.count ?? 0, hours, score: sc2.score, score_grade: sc2.grade_fa, ...(medalList ? { medals: medalList } : {}), ...(prev_amount !== undefined ? { prev_amount } : {}),
    devices: { active: act.length, offline: act.filter((d: any) => !online(d)).length, bad_health: act.filter((d: any) => d.health_status === "bad").length },
    ...(kind === "weekly" ? { days: [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1)) } : {}),
  };
}

/** گزارش روزانه (و در جمعه‌ها هفتگی) به تلگرام؛ ساعت daily_report_hour به وقت تهران (-1 = خاموش). هر کدام یک‌بار، حتی با چند instance. */
async function maybeDailyReport() {
  const hour = await getSetting<number>("daily_report_hour", 22);
  if (hour < 0) return;
  const now = new Date(), today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
  const h = Number(now.toLocaleString("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hour12: false })) % 24;
  if (h < hour) return;
  const friday = now.toLocaleDateString("en-US", { timeZone: "Asia/Tehran", weekday: "long" }) === "Friday";
  const kinds: ("daily" | "weekly")[] = [];
  if ((await getSetting("last_daily_report", "")) !== today) kinds.push("daily");
  if (friday && (await getSetting("weekly_report", true)) && (await getSetting("last_weekly_report", "")) !== today) kinds.push("weekly");
  for (const kind of kinds) {
    const { data: claim, error } = await db.rpc("rate_hit", { p_key: `${kind}:${today}`, p_window: 86400, p_max: 1 });
    if (!error && claim) continue; // instance دیگری همین حالا می‌فرستد
    await db.from("settings").upsert({ key: kind === "daily" ? "last_daily_report" : "last_weekly_report", value: today, updated_by: "system", updated_at: nowIso() });
    const { data: shops } = await db.from("shops").select("id,name").eq("is_active", true);
    for (const sh of shops ?? []) await notifyShop(sh.id, buildDigest(await gatherDigest(sh, kind)));
  }
}

const tehHour = () => Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hour12: false })) % 24;

/** امتیاز اعتماد یک مشتری (customer) در یک فروشگاه از روی سفارش‌ها و پیامک‌های مشکل‌دارِ وصل‌به آن‌ها. */
async function customerTrust(shopId: string, customer: string, nowMs = Date.now()) {
  const { data } = await db.from("orders").select("id,status,created_at").eq("shop_id", shopId).eq("customer", customer).order("created_at", { ascending: false }).limit(200);
  const ords = (data ?? []) as any[]; let problems = 0, lastProblem: string | null = null;
  if (ords.length) {
    const { data: ps } = await db.from("sms_messages").select("match_result,created_at").in("order_id", ords.map((o) => o.id)).in("match_result", TRUST_PROBLEMS).limit(200);
    for (const p of (ps ?? []) as any[]) { problems++; if (!lastProblem || p.created_at > lastProblem) lastProblem = p.created_at; }
  }
  return trustScore({ confirmed: ords.filter((o) => o.status === "confirmed").length, cancelled: ords.filter((o) => o.status === "cancelled").length, expired: ords.filter((o) => o.status === "expired").length,
    problems, first_at: ords.length ? ords[ords.length - 1].created_at : null, last_problem_at: lastProblem }, nowMs);
}

// ---------------------------------------------------------------------
// نبض فروش و رسید قابل استعلام
// ---------------------------------------------------------------------
const pulseCache = new Map<string, { at: number; v: PulseOut }>();
/** نبض فروش یک فروشگاه (کش ۵ دقیقه‌ای؛ cron با fresh=true کش را دور می‌زند). */
async function shopPulse(shopId: string, nowMs = Date.now(), fresh = false): Promise<PulseOut> {
  const c = pulseCache.get(shopId); if (!fresh && c && nowMs - c.at < 300e3) return c.v;
  const { data } = await db.from("sms_messages").select("received_at").eq("shop_id", shopId).eq("status", "confirmed").gte("received_at", new Date(nowMs - 6 * 7 * 864e5 - 3600e3).toISOString()).limit(30000);
  const { observed, samples } = windowCounts((data ?? []).map((r: any) => +new Date(r.received_at)), nowMs);
  const v = pulseVerdict(observed, samples); pulseCache.set(shopId, { at: nowMs, v }); return v;
}
/** هشدار افت/جهش فروش نسبت به الگوی همین ساعت در ۶ هفته‌ی قبل (تنظیم pulse_alert، پیش‌فرض روشن). ۰۱ تا ۰۷ تهران هشدار نمی‌دهد؛ هر نوع هر ۳ ساعت یک‌بار. */
async function checkPulse(): Promise<number> {
  if (!(await getSetting("pulse_alert", true)) || (tehHour() >= 1 && tehHour() < 7)) return 0;
  const { data: shops } = await db.from("shops").select("id,name").eq("is_active", true); let n = 0;
  for (const sh of (shops ?? []) as any[]) {
    const v = await shopPulse(sh.id, Date.now(), true); if (v.status !== "drop" && v.status !== "spike") continue;
    if (await hitDb(`pulse:${v.status}:${sh.id}:${Math.floor(Date.now() / (3 * 3600e3))}`, 3 * 3600, 1)) continue;
    const { data: devs } = await db.from("devices").select("id,platform,last_seen_at,heartbeat_interval_sec").eq("shop_id", sh.id).eq("is_active", true);
    const off = (devs ?? []).filter((d: any) => !isOnline(d)).length;
    await notifyShop(sh.id, v.status === "drop"
      ? `📉 <b>افت فروش</b> — ${esc(sh.name)}\nدر ۱ ساعت گذشته ${v.observed} پرداخت تأیید شد؛ معمولاً در همین ساعت ≈ ${v.expected}.\n${off ? `📱 ${off} گوشی آفلاین است؛ اول آن را بررسی کنید.` : "گوشی‌ها آنلاین‌اند؛ ربات فروش یا خود فروشگاه (مثلاً درگاه/تبلیغ) را بررسی کنید."}`
      : `📈 <b>جهش فروش</b> — ${esc(sh.name)}\nدر ۱ ساعت گذشته ${v.observed} پرداخت تأیید شد؛ معمولاً ≈ ${v.expected}.\nاگر کمپین یا تخفیف نبوده، پرداخت‌های اخیر و پیامک‌های مشکوک را بررسی کنید.`);
    await audit("sales_pulse_alert", { detail: { shop_id: sh.id, status: v.status, observed: v.observed, expected: v.expected } }); n++;
  }
  return n;
}
const receiptSecret = () => env("RECEIPT_SECRET") || env("DATA_KEY");
/** صفحه‌ی عمومی استعلام رسید (JSON): فقط مبلغ، زمان، نام فروشگاه و کد پیگیری؛ بدون کارت/فرستنده/متن. پاسخ نامعتبر عمداً بی‌دلیل است. */
async function handleVerify(url: URL, req: Request): Promise<Response> {
  if (await hitDb(`verify:${clientIp(req)}`, 60, 40)) return err("rate_limited", 429);
  const id = await verifyReceipt(receiptSecret(), url.searchParams.get("t"));
  const out = async () => {
    const { data: s } = id ? await db.from("sms_messages").select("shop_id,status,parsed_amount,received_at,short_id").eq("id", id).maybeSingle() : { data: null };
    if (!s || s.status !== "confirmed") return { ok: true, valid: false };
    const shop = (await db.from("shops").select("name").eq("id", s.shop_id).maybeSingle()).data?.name ?? null;
    return { ok: true, valid: true, amount: Number(s.parsed_amount), at: s.received_at, shop, short_id: s.short_id, brand: (await getSetting<string>("brand_title", DEFAULT_BRAND)) || null };
  };
  const r = json(await out()); r.headers.set("cache-control", "no-store"); r.headers.set("x-robots-tag", "noindex"); return r;
}

/** خروجی CSV خودکار به تلگرام مدیران هر فروشگاه (تنظیم auto_export: off/daily/weekly، ساعت auto_export_hour به وقت تهران؛ هفتگی شنبه‌ها). متن پیامک در فایل نیست. */
async function buildExport(shopId: string, sinceIso: string): Promise<{ csv: string; count: number }> {
  const [banks, showBal] = [await getSetting<unknown>("bank_names", {}), await getSetting("feed_show_balance", true)];
  const { data } = await db.from("sms_messages").select("short_id,sender,direction,parsed_amount,parsed_card_last4,parsed_balance,status,match_result,order_id,device_id,sim_slot,received_at").eq("shop_id", shopId).gte("received_at", sinceIso).order("received_at", { ascending: true }).limit(20000);
  const rows = (data ?? []) as any[];
  const ords = new Map<string, string>(), devs = new Map<string, string>();
  const oids = [...new Set(rows.map((r) => r.order_id).filter(Boolean))], dids = [...new Set(rows.map((r) => r.device_id).filter(Boolean))];
  if (oids.length) for (const o of ((await db.from("orders").select("id,short_id").in("id", oids)).data ?? []) as any[]) ords.set(o.id, o.short_id);
  if (dids.length) for (const d of ((await db.from("devices").select("id,name").in("id", dids)).data ?? []) as any[]) devs.set(d.id, d.name);
  const H = ["تاریخ (شمسی)", "ساعت", "فرستنده", "بانک", "نوع", "مبلغ (ریال)", "۴ رقم آخر کارت", ...(showBal ? ["موجودی (ریال)"] : []), "وضعیت", "نتیجه", "سفارش", "سیم", "گوشی", "کد پیگیری"];
  const csv = toCsv(H, rows.map((r) => { const d = new Date(r.received_at); return [d.toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }), d.toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" }),
    r.sender, bankName(r.sender, banks) ?? "", r.direction === "credit" ? "واریز" : r.direction === "debit" ? "برداشت" : "", r.parsed_amount ?? "", r.parsed_card_last4 ?? "", ...(showBal ? [r.parsed_balance ?? ""] : []),
    STATUS_FA[r.status] ?? r.status, r.match_result ? (RESULT_FA[r.match_result] ?? r.match_result) : "", ords.get(r.order_id) ?? "", r.sim_slot ?? "", devs.get(r.device_id) ?? "", r.short_id]; }));
  return { csv, count: rows.length };
}
async function sendExport(sh: { id: string; name: string }, days: number): Promise<number> {
  const { csv, count } = await buildExport(sh.id, new Date(Date.now() - days * 864e5).toISOString());
  if (!count) return 0;
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
  await notifyShopDoc(sh.id, `king-sms-${day}.csv`, csv, `📤 <b>خروجی خودکار</b> — ${esc(sh.name)}\n${days === 1 ? "۲۴ ساعت گذشته" : `${days} روز گذشته`} · ${count} تراکنش\n(بدون متن پیامک؛ برای Excel/Google Sheets)`);
  return count;
}
async function maybeAutoExport(): Promise<number> {
  const mode = await getSetting<string>("auto_export", "off"); if (mode !== "daily" && mode !== "weekly") return 0;
  if (tehHour() !== (await getSetting<number>("auto_export_hour", 7))) return 0;
  if (mode === "weekly" && new Date().toLocaleDateString("en-US", { timeZone: "Asia/Tehran", weekday: "long" }) !== "Saturday") return 0;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
  if (await hitDb(`export:${mode}:${today}`, 86400, 1)) return 0; // instance دیگری همین حالا می‌فرستد / امروز فرستاده شده
  let n = 0; const { data: shops } = await db.from("shops").select("id,name").eq("is_active", true);
  for (const sh of (shops ?? []) as any[]) n += await sendExport(sh, mode === "daily" ? 1 : 7) > 0 ? 1 : 0;
  return n;
}
/** پیش‌بینی سکوت: ریتم معمول پیامک هر دستگاه را از ۲۴ ساعت اخیر یاد می‌گیرد؛ اگر مکث فعلی چند برابر آن شد، علت محتمل را هم می‌گوید.
 *  هر دستگاه یک‌بار هشدار می‌گیرد تا دوباره پیامک برسد. ساعت ۰۱ تا ۰۷ تهران (و با «شب‌پاس» ۲۳ تا ۰۷) هشدار نمی‌دهد.
 *  گوشی پشتیبان (is_backup) هشدار سکوت نمی‌گیرد؛ در عوض اگر همه‌ی گوشی‌های اصلیِ یک فروشگاه بیفتند و پشتیبان سالم باشد، failover اعلام می‌شود.
 *  تنظیمات: silence_alert (true)، silence_factor (6)، night_pass (false). */
async function checkSilence(): Promise<number> {
  const alertOn = await getSetting("silence_alert", true);
  const hr = tehHour(), night = (await getSetting("night_pass", false)) && isNightHour(hr);
  const quiet = (hr >= 1 && hr < 7) || night;
  const factor = Number(await getSetting("silence_factor", 6)) || 6;
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  const { data: devs } = await db.from("devices").select("id,name,shop_id,platform,last_seen_at,heartbeat_interval_sec,health,health_status,is_backup,silence_notified").eq("is_active", true);
  let n = 0;
  const byShop = new Map<string, FoDev[]>();
  for (const d of (devs ?? []) as any[]) {
    const { data: rows } = await db.from("sms_messages").select("server_received_at").eq("device_id", d.id).gte("server_received_at", since).order("server_received_at", { ascending: false }).limit(60);
    const v = silenceVerdict({ times: (rows ?? []).map((r: any) => +new Date(r.server_received_at)), nowMs: Date.now(), factor });
    const on = isOnline(d);
    const list = byShop.get(d.shop_id) ?? []; list.push({ id: d.id, name: d.name, is_backup: !!d.is_backup, is_active: true, online: on, silent: v.silent, health_status: d.health_status }); byShop.set(d.shop_id, list);
    if (d.is_backup || !alertOn) continue; // پشتیبان عادتاً ساکت است
    if (!v.silent) { if (d.silence_notified) await db.from("devices").update({ silence_notified: false }).eq("id", d.id); continue; }
    if (d.silence_notified || quiet) continue;
    const cause = silenceCause({ online: on, health: d.health ?? null });
    await notifyShop(d.shop_id,
      `🔇 <b>سکوت مشکوک</b> در دستگاه <b>${esc(d.name)}</b>\nمعمولاً هر ${fmtDur(v.typicalSec!)} یک پیامک می‌رسید ولی ${fmtDur(v.sinceSec!)} است که هیچ پیامکی نیامده.\n🔎 علت محتمل: ${cause.text_fa}`);
    await db.from("devices").update({ silence_notified: true }).eq("id", d.id);
    await audit("silence_alert", { device_id: d.id, detail: { typical_sec: Math.round(v.typicalSec!), since_sec: Math.round(v.sinceSec!), cause: cause.code } });
    n++;
  }
  if (!quiet) for (const [shopId, list] of byShop) { // گوشی پشتیبان: اعلام ورود/خروج از حالت failover (هر تغییر یک‌بار)
    if (!list.some((d) => d.is_backup)) continue;
    const f = failoverState(list), key = `failover_active:${shopId}`, was = await getSetting<boolean>(key, false);
    if (f.active && !was) {
      await notifyShop(shopId, `🔁 <b>گوشی پشتیبان وارد عمل شد</b>\nگوشی اصلی (${f.down.map((d) => esc(d.name)).join("، ")}) از دسترس خارج شده؛ <b>${esc(f.backup!.name)}</b> آنلاین و سالم است.\n⚠️ مطمئن شوید پیامک بانک روی گوشی پشتیبان هم می‌رسد.`);
      await audit("failover_on", { device_id: f.backup!.id, detail: { shop_id: shopId, down: f.down.map((d) => d.id) } });
    } else if (!f.active && was) {
      await notifyShop(shopId, f.down.length ? "⚠️ گوشی پشتیبان هم از دسترس خارج شد؛ فروش در خطر است." : "✅ گوشی اصلی برگشت؛ پشتیبان دوباره کنار رفت.");
      await audit("failover_off", { detail: { shop_id: shopId, down: f.down.map((d) => d.id) } });
    } else continue;
    await db.from("settings").upsert({ key, value: f.active, updated_by: "system", updated_at: nowIso() });
  }
  return n;
}

/** هشدار پیامکِ معطل‌مانده در «نیازمند بررسی» بیش از review_alert_minutes دقیقه (پیش‌فرض ۱۰؛ ۰ = خاموش)؛ یک پیام برای هر فروشگاه. */
async function checkStuckReview(): Promise<number> {
  const mins = Number(await getSetting("review_alert_minutes", 10));
  if (!(mins > 0)) return 0;
  const { data: all } = await db.from("sms_messages").select("id,short_id,shop_id,sender,parsed_amount").eq("status", "needs_review").eq("review_alerted", false)
    .lt("created_at", new Date(Date.now() - mins * 60e3).toISOString()).limit(100);
  // شب‌پاس: شب‌ها فقط مبلغ‌های بزرگ هشدار می‌گیرند؛ بقیه پرچم نمی‌خورند و صبح یک‌جا اعلام می‌شوند.
  const night = (await getSetting("night_pass", false)) && isNightHour(tehHour()), minNight = Number(await getSetting("night_pass_min_amount", 100_000_000));
  const data = night ? (all ?? []).filter((r: any) => Number(r.parsed_amount ?? 0) >= minNight) : all;
  const by = new Map<string, any[]>();
  for (const r of (data ?? []) as any[]) { const a = by.get(r.shop_id) ?? []; a.push(r); by.set(r.shop_id, a); }
  for (const [shopId, rows] of by) {
    const list = rows.slice(0, 10).map((r) => `• <code>${r.short_id}</code> ${esc(r.sender)} — ${money(Number(r.parsed_amount ?? 0))}`).join("\n");
    await notifyShop(shopId, `⏰ <b>${rows.length} پیامک بیش از ${mins} دقیقه</b> منتظر تعیین‌تکلیف است:\n${list}${rows.length > 10 ? "\n…" : ""}\n\n/review برای دیدن · /confirm &lt;sms&gt; &lt;order&gt; · /reject &lt;sms&gt;`);
    await db.from("sms_messages").update({ review_alerted: true }).in("id", rows.map((r) => r.id));
    await audit("review_stuck_alert", { detail: { shop_id: shopId, count: rows.length, minutes: mins } });
  }
  return (data ?? []).length;
}

/** هشدار افزایش نرخ خطا: برای هر دستگاه در بازه‌ی اخیر؛ هر دستگاه حداکثر هر ۶ ساعت یک هشدار. */
async function checkErrorRates(): Promise<number> {
  const th = Number(await getSetting("error_rate_alert_threshold", 0.3));
  if (!(th > 0)) return 0;
  const win = Number(await getSetting("error_rate_window_minutes", 60)) || 60;
  const { data } = await db.from("sms_messages").select("device_id,status")
    .gte("created_at", new Date(Date.now() - win * 60e3).toISOString()).limit(5000);
  const by = new Map<string, { status: string }[]>();
  for (const r of data ?? []) if (r.device_id) { const a = by.get(r.device_id) ?? []; a.push(r); by.set(r.device_id, a); }
  let alerts = 0;
  for (const [id, rows] of by) {
    const e = errorRate(rows);
    if (!shouldAlertErrorRate(e.total, e.bad, th)) continue;
    if (await hitDb(`errrate:${id}`, 6 * 3600, 1)) continue; // هشدار اخیراً داده شده
    const { data: d } = await db.from("devices").select("name,shop_id").eq("id", id).maybeSingle();
    if (!d) continue;
    await notifyShop(d.shop_id, `📉 <b>نرخ خطای بالا</b> در دستگاه <b>${esc(d.name)}</b>: ${e.bad} از ${e.total} پیامک (${Math.round(e.rate * 100)}٪) در ${win} دقیقه‌ی اخیر خطا/ردشده بوده است.`);
    await audit("error_rate_alert", { device_id: id, detail: { total: e.total, bad: e.bad, window_min: win } });
    alerts++;
  }
  return alerts;
}

/** پاک‌سازی خودکار داده طبق تنظیمات retention_* (۰ = خاموش). یک‌بار در روز، حتی با چند instance. */
async function maybePurge(): Promise<unknown> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
  if (await hitDb(`purge:${today}`, 86400, 1)) return null;
  const { data, error } = await db.rpc("purge_old_data", {
    p_sms_days: await getSetting("retention_sms_days", 180), p_audit_days: await getSetting("retention_audit_days", 365),
    p_candidates_days: await getSetting("retention_candidates_days", 60), p_orders_days: await getSetting("retention_orders_days", 0),
    p_events_days: await getSetting("retention_events_days", 30),
  });
  if (error) { console.error("purge_failed", error.message); return null; }
  await audit("data_purged", { actor: "system", detail: data });
  return data;
}

async function handleCron(req: Request) {
  if (!(await safeEqual(req.headers.get("x-cron-secret") ?? "", env("CRON_SECRET")))) return err("unauthorized", 401);
  const out: Record<string, unknown> = {};
  const step = async (name: string, f: () => Promise<unknown>) => { // خطای یک مرحله بقیه را متوقف نمی‌کند
    try { out[name] = await f(); } catch (e) { console.error("cron_step_failed", name, String((e as Error)?.message ?? e)); out[name] = "error"; }
  };
  await step("offline", async () => {
    const { data: act } = await db.from("devices").select("id,name,shop_id,platform,last_seen_at,heartbeat_interval_sec")
      .eq("is_active", true).eq("offline_notified", false);
    const off = (act ?? []).filter((d: any) => d.last_seen_at && !isOnline(d)); // آستانه‌ی هر دستگاه (اندروید ≥ ۳۲ دقیقه)
    for (const d of off) {
      await notifyShop(d.shop_id, `🔴 دستگاه <b>${esc(d.name)}</b> آفلاین شد.`);
      await emitShopEvent(d.shop_id, "device.offline", { device: { id: d.id, name: d.name, platform: d.platform, last_seen_at: d.last_seen_at } });
      await db.from("devices").update({ offline_notified: true }).eq("id", d.id);
    }
    return off.length;
  });
  await step("sales", async () => {
    const { data: shs } = await db.from("shops").select("id").eq("is_active", true);
    let paused = 0; for (const x of shs ?? []) if (!(await refreshSales(x.id)).open) paused++;
    return paused;
  });
  await step("expired", async () => {
    const { data: exp } = await db.from("orders").update({ status: "expired" }).eq("status", "pending").lt("expires_at", nowIso()).select("id");
    for (const o of exp ?? []) await emitOrderEvent(o.id, "order.expired");
    return exp?.length ?? 0;
  });
  await step("webhooks", () => flushOutbox(50));
  await step("error_rate_alerts", checkErrorRates);
  await step("silence_predict", checkSilence);
  await step("stuck_review", checkStuckReview);
  await step("auto_export", maybeAutoExport);
  await step("sales_pulse", checkPulse);
  await step("daily_report", maybeDailyReport);
  await step("purge", maybePurge);
  return json({ ok: true, ...out, offline: out.offline ?? 0 });
}

// ---------------------------------------------------------------------
// ربات تلگرام (grammY) — مدیریت دستگاه‌ها، فرستنده‌ها، بررسی دستی و گزارش
// ---------------------------------------------------------------------
const manage = (c: any) => ["owner", "shop_admin"].includes(c.role);
const deny = (ctx: any) => ctx.reply("⛔ این دستور برای نقش شما مجاز نیست.");

bot.use(async (ctx, next) => {
  const id = ctx.from?.id;
  if (!id) return;
  const { data: u } = await db.from("allowed_users").select("role,shop_id").eq("telegram_id", id).maybeSingle();
  if (!u) return ctx.reply("⛔ دسترسی ندارید.");
  Object.assign(ctx, { role: u.role, shopId: u.shop_id });
  await next();
});

async function findShort(table: string, short: string, shopId: string | null) {
  let q = db.from(table).select("*").eq("short_id", short.trim().toLowerCase());
  if (shopId) q = q.eq("shop_id", shopId);
  const { data } = await q.limit(2);
  return data?.length === 1 ? data[0] : null;
}
async function resolveShop(c: any, name?: string) {
  let q = db.from("shops").select("id,name,is_active");
  if (c.shopId) q = q.eq("id", c.shopId);
  else if (name) q = q.eq("name", name);
  return (await q.order("created_at").limit(1).maybeSingle()).data;
}
const online = (d: any) => isOnline(d); // آستانه بر اساس نوع دستگاه و فاصله‌ی heartbeat (اندروید ≥ ۳۲ دقیقه؛ ویندوز ۵ دقیقه)

bot.command("start", (ctx) =>
  ctx.reply(
    "👑 KING SMS CONNECT\n" +
      "/status — وضعیت کلی\n/devices — دستگاه‌ها\n/report — گزارش امروز\n/review — پیامک‌های نیازمند بررسی\n" +
      "فید پیام‌ها: /mute (بی‌صدا) · /unmute\n" +
      "مدیر: /newcode [فروشگاه] · /disable /enable /revoke &lt;id&gt; · /senders · /addsender X · /delsender X\n" +
      "فروشگاه‌ها: /shops · /newshop &lt;نام&gt; (مدیر کل)\n" +
      "/raw &lt;sms&gt; · /confirm &lt;sms&gt; &lt;order&gt; · /reject &lt;sms&gt; · /neworder مبلغ [۴رقم] [ref]",
    H,
  ));

bot.command("status", async (ctx) => {
  const c = ctx as any, sc = (q: any) => (c.shopId ? q.eq("shop_id", c.shopId) : q);
  const [{ data: devs }, today, review] = await Promise.all([
    sc(db.from("devices").select("is_active,last_seen_at,queue_size,platform,heartbeat_interval_sec")),
    sc(db.from("sms_messages").select("id", { count: "exact", head: true }).gte("created_at", dayStart())),
    sc(db.from("sms_messages").select("id", { count: "exact", head: true }).eq("status", "needs_review")),
  ]);
  const act = (devs ?? []).filter((d: any) => d.is_active);
  return ctx.reply(
    `📊 وضعیت\nدستگاه آنلاین: ${act.filter(online).length}/${act.length}\n` +
      `صف‌های معوق: ${act.reduce((s: number, d: any) => s + (d.queue_size || 0), 0)}\n` +
      `پیامک امروز: ${today.count ?? 0}\nنیازمند بررسی: ${review.count ?? 0}`,
  );
});

bot.command("devices", async (ctx) => {
  const c = ctx as any;
  let q = db.from("devices").select("short_id,name,platform,is_active,last_seen_at,queue_size,modem_status,app_version,heartbeat_interval_sec");
  if (c.shopId) q = q.eq("shop_id", c.shopId);
  const { data } = await q.order("registered_at");
  if (!data?.length) return ctx.reply("دستگاهی ثبت نشده.");
  return ctx.reply(
    data.map((d: any) =>
      `${!d.is_active ? "⛔" : online(d) ? "🟢" : "🔴"} <code>${d.short_id}</code> ${esc(d.name)} (${d.platform}) · صف ${d.queue_size} · ${esc(d.modem_status ?? "—")} · v${esc(d.app_version ?? "?")}`
    ).join("\n"), H);
});

bot.command("newcode", async (ctx) => {
  const c = ctx as any;
  if (!manage(c)) return deny(ctx);
  const shop = await resolveShop(c, String(ctx.match).trim());
  if (!shop) return ctx.reply("فروشگاه پیدا نشد.");
  if (shop.is_active === false) return ctx.reply("این فروشگاه غیرفعال است.");
  const { code, row } = await newPairCode(shop.id, String(ctx.from!.id));
  await db.from("pairing_codes").insert(row);
  await audit("pair_code_created", { actor: String(ctx.from!.id), detail: { shop: shop.name } });
  return ctx.reply(`🔑 کد جفت‌سازی (یک‌بارمصرف، ۱۰ دقیقه)\n<code>${code}</code>\nفروشگاه: ${esc(shop.name)}`, H);
});

for (const [cmd, patch] of [
  ["disable", { is_active: false }],
  ["enable", { is_active: true }],
  ["revoke", { is_active: false, revoked_at: nowIso() }],
] as const) {
  bot.command(cmd, async (ctx) => {
    const c = ctx as any;
    if (!manage(c)) return deny(ctx);
    const d = await findShort("devices", String(ctx.match), c.shopId);
    if (!d) return ctx.reply("دستگاه پیدا نشد.");
    if (cmd === "enable" && d.revoked_at) return ctx.reply("این دستگاه لغو شده؛ باید دوباره جفت شود.");
    await db.from("devices").update({ ...patch, ...(cmd === "revoke" ? { revoked_at: nowIso() } : {}) }).eq("id", d.id);
    await audit(`device_${cmd}`, { actor: String(ctx.from!.id), device_id: d.id });
    return ctx.reply(`✅ ${cmd}: ${esc(d.name)}`, H);
  });
}

bot.command("shops", async (ctx) => {
  const c = ctx as any;
  let q = db.from("shops").select("name,is_active,webhook_url");
  if (c.shopId) q = q.eq("id", c.shopId);
  const { data } = await q.order("created_at");
  return ctx.reply((data ?? []).map((s: any) => `${s.is_active ? "🟢" : "⚪️"} ${esc(s.name)}${s.webhook_url ? " · وب‌هوک ✔" : ""}`).join("\n") || "فروشگاهی نیست.", H);
});
bot.command("newshop", async (ctx) => { // ویرایش/غیرفعال‌سازی/وب‌هوک فقط از داشبورد (نیاز به تأیید مجدد هویت)
  const c = ctx as any;
  if (c.role !== "owner" || c.shopId) return deny(ctx);
  const name = String(ctx.match).trim().slice(0, 60);
  if (!name) return ctx.reply("نمونه: /newshop فروشگاه-دوم");
  const { error } = await db.from("shops").insert({ name });
  if (error) return ctx.reply(error.code === "23505" ? "❌ نامی تکراری است." : "❌ خطا در ساخت فروشگاه.");
  await audit("shop_created", { actor: `tg:${ctx.from!.id}`, detail: { name } });
  return ctx.reply(`✅ فروشگاه «${esc(name)}» ساخته شد. وب‌هوک و تنظیمات بیشتر: داشبورد ← فروشگاه‌ها.`, H);
});
bot.command("senders", async (ctx) => ctx.reply(`📨 فرستنده‌های مجاز:\n${(await getSenders()).join("\n") || "—"}`));
bot.command("addsender", async (ctx) => {
  if (!manage(ctx)) return deny(ctx);
  const s = String(ctx.match).trim().toUpperCase();
  if (!s || s.length > 32) return ctx.reply("نمونه: /addsender BANKNAME");
  const { error } = await db.from("allowed_senders").insert({ sender: s });
  if (error) return ctx.reply(error.message.includes("max_senders") ? "❌ حداکثر ۵ فرستنده مجاز است." : "❌ خطا یا تکراری.");
  await audit("sender_added", { actor: String(ctx.from!.id), detail: { sender: s } });
  return ctx.reply("✅ اضافه شد.");
});
bot.command("delsender", async (ctx) => {
  if (!manage(ctx)) return deny(ctx);
  const s = String(ctx.match).trim().toUpperCase();
  await db.from("allowed_senders").delete().eq("sender", s);
  await audit("sender_removed", { actor: String(ctx.from!.id), detail: { sender: s } });
  return ctx.reply("✅ حذف شد.");
});

bot.command("review", async (ctx) => {
  const c = ctx as any;
  let q = db.from("sms_messages").select("short_id,parsed_amount,match_result,received_at").eq("status", "needs_review");
  if (c.shopId) q = q.eq("shop_id", c.shopId);
  const { data } = await q.order("received_at", { ascending: false }).limit(10);
  if (!data?.length) return ctx.reply("✅ موردی برای بررسی نیست.");
  return ctx.reply(
    data.map((s: any) => `<code>${s.short_id}</code> ${s.parsed_amount ? money(s.parsed_amount) : "—"} · ${esc(s.match_result)} · ${fa(s.received_at)}`).join("\n"),
    H,
  );
});

bot.command("raw", async (ctx) => { // متن خام فقط برای نقش‌های مجاز و با ثبت در ممیزی
  const c = ctx as any;
  if (!manage(c)) return deny(ctx);
  const s = await findShort("sms_messages", String(ctx.match), c.shopId);
  if (!s) return ctx.reply("پیامک پیدا نشد.");
  await audit("raw_viewed", { actor: String(ctx.from!.id), sms_id: s.id });
  return ctx.reply(`<pre>${esc(await decrypt(s.body_enc))}</pre>`, H);
});

bot.command("confirm", async (ctx) => {
  const c = ctx as any;
  if (!manage(c)) return deny(ctx);
  const [sa, ob] = String(ctx.match).trim().split(/\s+/);
  const s = sa && (await findShort("sms_messages", sa, c.shopId));
  const o = ob && (await findShort("orders", ob, c.shopId));
  if (!s || !o || s.shop_id !== o.shop_id) return ctx.reply("نمونه: /confirm &lt;sms&gt; &lt;order&gt;", H);
  if (["confirmed", "duplicate"].includes(s.status)) return ctx.reply("این پیامک قبلاً نهایی/تکراری شده.");
  const { data: ok, error } = await db.rpc("confirm_order", { p_order: o.id, p_sms: s.id });
  if (error || !ok) return ctx.reply("❌ سفارش «در انتظار» نیست یا پیامک قبلاً استفاده شده.");
  await db.from("sms_messages").update({ status: "confirmed", match_result: "manual", order_id: o.id, processed_at: nowIso() }).eq("id", s.id);
  await audit("manual_confirm", { actor: String(ctx.from!.id), sms_id: s.id, order_id: o.id });
  await emitOrderEvent(o.id, "order.confirmed");
  return ctx.reply("✅ تأیید دستی ثبت شد.");
});

bot.command("reject", async (ctx) => {
  const c = ctx as any;
  if (!manage(c)) return deny(ctx);
  const s = await findShort("sms_messages", String(ctx.match), c.shopId);
  if (!s || s.status === "confirmed") return ctx.reply("پیامک پیدا نشد یا قبلاً تأیید شده.");
  await db.from("sms_messages").update({ status: "rejected", match_result: "manual_reject", processed_at: nowIso() }).eq("id", s.id);
  await audit("manual_reject", { actor: String(ctx.from!.id), sms_id: s.id });
  return ctx.reply("✅ رد شد.");
});

bot.command("neworder", async (ctx) => { // برای تست؛ در عمل سفارش‌ها از POST /orders می‌آیند
  const c = ctx as any;
  if (!manage(c)) return deny(ctx);
  const [amt, last4, ref] = String(ctx.match).trim().split(/\s+/);
  const amount = Number(normDigits(amt ?? ""));
  if (!Number.isInteger(amount) || amount <= 0) return ctx.reply("نمونه: /neworder 1500000 1234 ref-1");
  const shop = await resolveShop(c);
  if (!shop) return ctx.reply("فروشگاه پیدا نشد.");
  if (shop.is_active === false) return ctx.reply("این فروشگاه غیرفعال است.");
  const ttl = await getSetting("order_ttl_minutes", 30);
  const co = await createOrder({ shopId: shop.id, base: amount, ref: ref ?? null, card: /^\d{4}$/.test(last4 ?? "") ? last4 : null, ttlMin: ttl });
  if (!co.ok) return ctx.reply(co.error === "no_free_amount" ? "❌ مبلغ یکتا پیدا نشد (سفارش‌های هم‌مبلغ زیاد است)." : "❌ خطا در ایجاد سفارش.");
  const pay = Number(co.order.expected_amount);
  return ctx.reply(`🧾 سفارش ساخته شد: <code>${co.order.short_id}</code> — ${money(pay)}${pay !== amount ? `\n(مبلغ اصلی ${money(amount)}؛ مشتری باید دقیقاً مبلغ بالا را واریز کند)` : ""}`, H);
});

bot.command("report", async (ctx) => {
  const c = ctx as any;
  let q = db.from("sms_messages").select("status,parsed_amount").gte("created_at", dayStart());
  if (c.shopId) q = q.eq("shop_id", c.shopId);
  const { data } = await q.limit(5000);
  const by: Record<string, number> = {};
  let sum = 0;
  for (const r of data ?? []) {
    by[r.status] = (by[r.status] ?? 0) + 1;
    if (r.status === "confirmed") sum += Number(r.parsed_amount ?? 0);
  }
  return ctx.reply(
    `📈 گزارش امروز\nکل پیامک: ${data?.length ?? 0}\n` +
      Object.entries(by).map(([k, v]) => `• ${k}: ${v}`).join("\n") +
      `\nجمع تأییدشده: ${money(sum)}`,
  );
});

bot.command("mute", async (ctx) => {
  await db.from("allowed_users").update({ feed_muted: true }).eq("telegram_id", ctx.from!.id);
  return ctx.reply("🔕 فید پیام‌های بانکی برای شما بی‌صدا شد (هشدارها و گزارش روزانه می‌آیند). بازگشت: /unmute");
});
bot.command("unmute", async (ctx) => {
  await db.from("allowed_users").update({ feed_muted: false }).eq("telegram_id", ctx.from!.id);
  return ctx.reply("🔔 فید پیام‌های بانکی دوباره فعال شد.");
});

// ---- دکمه‌های شیشه‌ای زیر پیام‌های نیازمند بررسی: رد / انتخاب سفارش / تأیید
const noButtons = { inline_keyboard: [] as any[] };
const isFinal = (s: any) => ["confirmed", "duplicate", "rejected"].includes(s.status);
bot.callbackQuery(/^rj:(\w+)$/, async (ctx) => {
  const c = ctx as any;
  if (!manage(c)) return ctx.answerCallbackQuery({ text: "این عملیات برای نقش شما مجاز نیست", show_alert: true });
  const s = await findShort("sms_messages", ctx.match![1], c.shopId);
  if (!s) return ctx.answerCallbackQuery({ text: "پیامک پیدا نشد" });
  if (isFinal(s)) return ctx.answerCallbackQuery({ text: "این پیامک قبلاً نهایی شده" });
  await db.from("sms_messages").update({ status: "rejected", match_result: "manual_reject", processed_at: nowIso() }).eq("id", s.id);
  await audit("manual_reject", { actor: `tg:${ctx.from!.id}`, sms_id: s.id });
  await ctx.answerCallbackQuery({ text: "رد شد" });
  return ctx.reply(`❌ رد شد — <code>${s.short_id}</code>`, H);
});
bot.callbackQuery(/^pk:(\w+)$/, async (ctx) => {
  const c = ctx as any;
  if (!manage(c)) return ctx.answerCallbackQuery({ text: "این عملیات برای نقش شما مجاز نیست", show_alert: true });
  const s = await findShort("sms_messages", ctx.match![1], c.shopId);
  if (!s || isFinal(s)) return ctx.answerCallbackQuery({ text: "پیامک پیدا نشد یا قبلاً نهایی شده" });
  const { data: os } = await db.from("orders").select("short_id,expected_amount,ref").eq("shop_id", s.shop_id).eq("status", "pending")
    .gte("expires_at", nowIso()).order("created_at", { ascending: false }).limit(30);
  const list = (os ?? []).sort((a: any, b: any) => Number(b.expected_amount === s.parsed_amount) - Number(a.expected_amount === s.parsed_amount)).slice(0, 8);
  if (!list.length) return ctx.answerCallbackQuery({ text: "سفارش در انتظاری وجود ندارد", show_alert: true });
  await ctx.answerCallbackQuery();
  return ctx.reply(`کدام سفارش با پیامک <code>${s.short_id}</code> (${s.parsed_amount ? money(s.parsed_amount) : "بدون مبلغ"}) تأیید شود؟`, {
    ...H, reply_markup: { inline_keyboard: list.map((o: any) => [{
      text: `${o.expected_amount === s.parsed_amount ? "✅ " : ""}${o.short_id} · ${money(o.expected_amount)}${o.ref ? ` · ${o.ref}` : ""}`,
      callback_data: `cf:${s.short_id}:${o.short_id}`,
    }]) },
  });
});
bot.callbackQuery(/^cf:(\w+):(\w+)$/, async (ctx) => {
  const c = ctx as any;
  if (!manage(c)) return ctx.answerCallbackQuery({ text: "این عملیات برای نقش شما مجاز نیست", show_alert: true });
  const s = await findShort("sms_messages", ctx.match![1], c.shopId), o = await findShort("orders", ctx.match![2], c.shopId);
  if (!s || !o || s.shop_id !== o.shop_id) return ctx.answerCallbackQuery({ text: "پیامک یا سفارش پیدا نشد" });
  if (isFinal(s)) return ctx.answerCallbackQuery({ text: "این پیامک قبلاً نهایی شده" });
  if (Number(o.expected_amount) !== Number(s.parsed_amount)) { // جلوگیری از لمس اشتباه: مبلغ ناهمخوان فقط از داشبورد
    return ctx.answerCallbackQuery({ text: "مبلغ سفارش با پیامک برابر نیست؛ از داشبورد تأیید کنید.", show_alert: true });
  }
  const { data: ok, error } = await db.rpc("confirm_order", { p_order: o.id, p_sms: s.id });
  if (error || !ok) return ctx.answerCallbackQuery({ text: "سفارش در انتظار نیست یا پیامک قبلاً استفاده شده", show_alert: true });
  await db.from("sms_messages").update({ status: "confirmed", match_result: "manual", order_id: o.id, processed_at: nowIso() }).eq("id", s.id);
  await audit("manual_confirm", { actor: `tg:${ctx.from!.id}`, sms_id: s.id, order_id: o.id });
  await emitOrderEvent(o.id, "order.confirmed");
  await ctx.answerCallbackQuery({ text: "تأیید شد" });
  await ctx.editMessageReplyMarkup({ reply_markup: noButtons }).catch(() => {});
  return ctx.reply(`✅ تأیید دستی ثبت شد — پیامک <code>${s.short_id}</code> ↔ سفارش <code>${o.short_id}</code>`, H);
});

bot.catch((e) => console.error("bot_error", String((e as any).error?.message ?? e)));
const tgHandler = webhookCallback(bot, "std/http");
let botReady = false;

// ---------------------------------------------------------------------
// API داشبورد وب — احراز هویت با Supabase Auth (JWT) + جدول staff
// ---------------------------------------------------------------------
const CORS = {
  "access-control-allow-origin": env("DASHBOARD_ORIGIN") || "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-expose-headers": "content-disposition, x-rows, x-truncated",
};
const withCors = (r: Response) => { for (const [k, v] of Object.entries(CORS)) r.headers.set(k, v); return r; };
const SMS_COLS = "id,short_id,shop_id,device_id,sim_slot,sender,source,source_ref,entered_by,received_at,direction,parsed_amount,parsed_card_last4,status,match_result,order_id,created_at";

// deno-lint-ignore no-explicit-any
let _anon: any = null; // کلاینت anon فقط برای تأیید رمز عبور (signInWithPassword)

async function authStaff(req: Request) {
  const t = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!t) return null;
  if (t.startsWith("ps1.")) { // نشست مدیر پنل (شماره + کد مدیر)
    const ps = await parseSession(env("DATA_KEY"), t);
    if (!ps) return null;
    const { data: a } = await db.from("panel_admins").select("id,phone,name,role,shop_id,code_hash,must_change,is_active").eq("id", ps.adminId).maybeSingle();
    if (!a || !a.is_active || codeVersion(a.code_hash) !== ps.cv) return null; // غیرفعال‌شدن/تغییر کد فوراً همه‌ی نشست‌ها را باطل می‌کند
    return { id: `pa:${a.id}`, email: a.name ? `${a.name} (${maskPhone(a.phone)})` : maskPhone(a.phone), role: a.role as string, shop_id: a.shop_id as string | null,
      panel: true, panel_id: a.id as string, phone: a.phone as string, code_hash: a.code_hash as string, must_change: !!a.must_change };
  }
  const { data } = await db.auth.getUser(t);
  if (!data?.user) return null;
  const { data: s } = await db.from("staff").select("role,shop_id").eq("user_id", data.user.id).maybeSingle();
  return s ? { id: data.user.id, email: data.user.email ?? data.user.id, role: s.role as string, shop_id: s.shop_id as string | null, panel: false, panel_id: null as string | null, phone: "", code_hash: "", must_change: false } : null;
}

/** قواعد اعتبارسنجی تنظیمات (برای POST /admin/settings و بازگردانی پشتیبان). */
function settingRules(): Record<string, (v: any) => boolean> {
    const retention = (v: any) => Number.isInteger(v) && (v === 0 || (v >= 7 && v <= 3650)); // روز؛ ۰ = خاموش (حداقل ۷ روز)
    const rules: Record<string, (v: any) => boolean> = {
      require_balance_check: (v) => typeof v === "boolean",
      order_ttl_minutes: (v) => Number.isInteger(v) && v >= 1 && v <= 1440,
      min_client_version: (v) => typeof v === "string" && /^\d+(\.\d+){0,2}$/.test(v),
      max_senders: (v) => Number.isInteger(v) && v >= 1 && v <= 200,
      forward_all: (v) => typeof v === "boolean",
      forward_otp: (v) => typeof v === "boolean",
      daily_report_hour: (v) => Number.isInteger(v) && v >= -1 && v <= 23,
      auto_confirm_max_amount: (v) => Number.isInteger(v) && v >= 0 && v <= 1e12,
      require_stepup: (v) => typeof v === "boolean",
      require_mfa: (v) => typeof v === "boolean",
      allow_global_orders_key: (v) => typeof v === "boolean",
      require_bot_activation: (v) => typeof v === "boolean", fake_sms_guard: (v) => typeof v === "boolean", weekly_report: (v) => typeof v === "boolean", auto_pause_sales: (v) => typeof v === "boolean",
      fake_sms_trusted_domains: (v) => Array.isArray(v) && v.length <= 50 && v.every((d) => typeof d === "string" && /^[a-z0-9]([a-z0-9.-]{0,60}[a-z0-9])?$/i.test(d)), device_token_max_age_days: maxAgeOk, unique_amount_mode: modeOk, unique_amount_step: stepOk, unique_amount_max_steps: maxStepsOk,
      retention_sms_days: retention, retention_audit_days: retention, retention_candidates_days: retention,
      retention_orders_days: retention, retention_events_days: retention,
      error_rate_alert_threshold: (v) => typeof v === "number" && v >= 0 && v <= 1,
      error_rate_window_minutes: (v) => Number.isInteger(v) && v >= 5 && v <= 1440,
      feed_template: (v) => typeof v === "string" && templateError(v) === null,
      brand_title: (v) => typeof v === "string" && v.length <= 60, feed_show_balance: (v) => typeof v === "boolean",
      bank_names: (v) => !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v as object).length <= 60 && Object.values(v as object).every((x) => typeof x === "string" && x.length <= 40),
      reply_templates: (v) => repliesError(v) === null,
      smart_trust: (v) => typeof v === "boolean", pulse_alert: (v) => typeof v === "boolean",
      auto_export: (v) => v === "off" || v === "daily" || v === "weekly", auto_export_hour: (v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 23,
      silence_alert: (v) => typeof v === "boolean", night_pass: (v) => typeof v === "boolean", night_pass_min_amount: (v) => Number.isInteger(v) && v >= 0 && v <= 1e12, silence_factor: (v) => typeof v === "number" && v >= 2 && v <= 30, review_alert_minutes: (v) => Number.isInteger(v) && v >= 0 && v <= 1440,
      latest_windows_version: versionSettingOk, latest_android_version: versionSettingOk,
      windows_update_url: updateUrlOk, android_update_url: updateUrlOk, windows_update_sha256: sha256SettingOk,
      sender_patterns: (v) => !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length <= 100 &&
        Object.values(v).every((r) => validateRules(r) === null),
    };
  return rules;
}

/** POST /admin/panel/login {phone, code} → نشست ۱۲ساعته. پاسخ خطا برای «شماره نامعتبر» و «کد غلط» یکسان است. */
async function handlePanelLogin(req: Request) {
  const b: any = await req.json().catch(() => null);
  const phone = normalizePhone(b?.phone), code = typeof b?.code === "string" ? b.code : "";
  if (!phone || !code || code.length > 100) return err("bad_credentials", 403);
  if (await hitDb(`plogin:ip:${clientIp(req)}`, 600, 20) || await hitDb(`plogin:ph:${phone}`, 600, 10)) return err("rate_limited", 429);
  const { data: a } = await db.from("panel_admins").select("id,phone,name,role,shop_id,code_hash,must_change,is_active,failed_count,locked_until").eq("phone", phone).maybeSingle();
  const lk = a ? lockState(a) : { locked: false, retryMin: 0 };
  const good = await verifyCode(code, a?.code_hash ?? DUMMY_HASH); // همیشه PBKDF2 اجرا می‌شود (زمان پاسخ یکسان)
  if (!a || !a.is_active || lk.locked || !good) {
    if (a && a.is_active && !lk.locked) {
      await db.from("panel_admins").update(afterFail(a)).eq("id", a.id);
      await audit("panel_login_failed", { actor: `panel:${maskPhone(phone)}` });
    }
    if (lk.locked) return json({ ok: false, error: "locked", retry_min: lk.retryMin }, 423);
    return err("bad_credentials", 403);
  }
  await db.from("panel_admins").update({ failed_count: 0, locked_until: null, last_login_at: nowIso() }).eq("id", a.id);
  await audit("panel_login_ok", { actor: `panel:${maskPhone(phone)}` });
  return json({ ok: true, token: await makeSession(env("DATA_KEY"), a.id, codeVersion(a.code_hash)), expires_in: SESSION_TTL_SEC, role: a.role, must_change: !!a.must_change });
}

async function handleAdmin(req: Request, path: string, url: URL) {
  if (req.method === "POST" && path === "/admin/panel/login") return handlePanelLogin(req);
  const st = await authStaff(req);
  if (!st) return err("unauthorized", 401);
  const mgr = ["owner", "shop_admin"].includes(st.role);
  const forbid = () => err("forbidden", 403);
  const sc = (q: any) => (st.shop_id ? q.eq("shop_id", st.shop_id) : q);
  const actor = `staff:${st.email}`;
  const body: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const qp = (k: string) => url.searchParams.get(k);
  const limit = Math.min(Number(qp("limit")) || 50, 200);
  const off = Math.max(0, Number(qp("offset")) || 0);
  const page = (d: any[] | null) => ({ items: (d ?? []).slice(0, limit), has_more: (d ?? []).length > limit }); // limit+1 ردیف خوانده می‌شود
  const route = `${req.method} ${path}`;

  if (route === "GET /admin/me") return json({ ok: true, email: st.email, role: st.role, shop_id: st.shop_id, panel: st.panel, must_change: st.must_change });
  if (st.must_change && route !== "POST /admin/panel/change-code") return json({ ok: false, error: "must_change_code" }, 403); // کد اولیه باید عوض شود

  // ---- تأیید مجدد هویت (Step-up) برای عملیات حساس: تأیید/رد دستی، تنظیمات، لغو دستگاه، کاربران، فروشگاه‌ها
  const SENSITIVE = new Set(["POST /admin/review", "POST /admin/settings", "POST /admin/staff", "POST /admin/staff/delete",
    "POST /admin/shops", "POST /admin/shops/update", "POST /admin/shops/delete", "POST /admin/shops/api-key",
    "POST /admin/panel-admins", "POST /admin/panel-admins/reset", "POST /admin/panel-admins/update", "POST /admin/panel-admins/delete", "POST /admin/forwarded/retry", "GET /admin/backup", "POST /admin/restore",
    "POST /admin/channels", "POST /admin/channels/update", "POST /admin/channels/delete", "POST /admin/search", "POST /admin/export/run"]);
  if (mgr && (SENSITIVE.has(route) || (route === "POST /admin/device" && ["revoke", "disable"].includes(String(body.action))))) {
    const reqMfa = await getSetting("require_mfa", false);
    if (reqMfa || (await getSetting("require_stepup", true))) {
      const mfa = st.panel ? null : (await db.from("staff_mfa").select("enabled").eq("user_id", st.id).maybeSingle()).data;
      if (reqMfa && !st.panel && !mfa?.enabled) return err("mfa_enrollment_required", 403);
      if (!(await verifyStepupToken(env("DATA_KEY"), req.headers.get("x-stepup") ?? "", st.id))) {
        return json({ ok: false, error: "stepup_required", mfa: !!mfa?.enabled }, 403);
      }
    }
  }
  const verifyPassword = async (pw: unknown) => {
    if (typeof pw !== "string" || !pw) return false;
    if (st.panel) return await verifyCode(pw, st.code_hash); // مدیر پنل: «رمز» همان کد مدیر است
    _anon ??= createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await _anon.auth.signInWithPassword({ email: st.email, password: pw });
    return !error && data?.user?.id === st.id;
  };
  const mfaRow = async () => st.panel ? null : (await db.from("staff_mfa").select("secret_enc,enabled,last_step").eq("user_id", st.id).maybeSingle()).data;
  /** کد TOTP را با ضد-تکرار بررسی و گام را مصرف می‌کند. */
  const useCode = async (m: any, code: unknown) => {
    const step = await verifyTotp(await decrypt(m.secret_enc), String(code ?? ""), Date.now(), Number(m.last_step) || 0);
    if (step === null) return false;
    await db.from("staff_mfa").update({ last_step: step }).eq("user_id", st.id);
    return true;
  };

  if (route === "POST /admin/stepup") {
    if (await hitDb(`stepup:${st.id}`, 300, 8)) return err("rate_limited", 429);
    if (!(await verifyPassword(body.password))) { await audit("stepup_failed", { actor, detail: { reason: "password" } }); return err("bad_credentials", 403); }
    const m = await mfaRow();
    if (m?.enabled && !(await useCode(m, body.code))) { await audit("stepup_failed", { actor, detail: { reason: "code" } }); return err("bad_code", 403); }
    await audit("stepup_ok", { actor });
    return json({ ok: true, token: await makeStepupToken(env("DATA_KEY"), st.id), expires_in: STEPUP_TTL_SEC, mfa: !!m?.enabled });
  }
  if (route === "GET /admin/mfa") {
    const m = await mfaRow();
    return json({ ok: true, enabled: !!m?.enabled, pending: !!m && !m.enabled, require_mfa: await getSetting("require_mfa", false), require_stepup: await getSetting("require_stepup", true) });
  }
  if (st.panel && route.startsWith("POST /admin/mfa")) return err("not_supported_for_panel_admin", 409);
  if (route === "POST /admin/mfa/setup") { // فعال‌سازی TOTP: با رمز عبور (تا سرقت نشست به‌تنهایی کافی نباشد)
    if (await hitDb(`stepup:${st.id}`, 300, 8)) return err("rate_limited", 429);
    if (!(await verifyPassword(body.password))) return err("bad_credentials", 403);
    if ((await mfaRow())?.enabled) return err("already_enabled", 409);
    const secret = newTotpSecret();
    await db.from("staff_mfa").upsert({ user_id: st.id, secret_enc: await encrypt(secret), enabled: false, last_step: 0 });
    await audit("mfa_setup_started", { actor });
    return json({ ok: true, secret, uri: otpauthUri("KING SMS", st.email, secret) });
  }
  if (route === "POST /admin/mfa/enable") {
    if (await hitDb(`stepup:${st.id}`, 300, 8)) return err("rate_limited", 429);
    const m = await mfaRow();
    if (!m || m.enabled) return err("no_pending_setup", 409);
    if (!(await useCode(m, body.code))) return err("bad_code", 403);
    await db.from("staff_mfa").update({ enabled: true }).eq("user_id", st.id);
    await audit("mfa_enabled", { actor });
    return json({ ok: true });
  }
  if (route === "POST /admin/mfa/disable") {
    if (await hitDb(`stepup:${st.id}`, 300, 8)) return err("rate_limited", 429);
    if (await getSetting("require_mfa", false)) return err("mfa_required_by_policy", 409);
    const m = await mfaRow();
    if (!m) return err("not_enabled", 409);
    if (!(await verifyPassword(body.password))) return err("bad_credentials", 403);
    if (m.enabled && !(await useCode(m, body.code))) return err("bad_code", 403);
    await db.from("staff_mfa").delete().eq("user_id", st.id);
    await audit("mfa_disabled", { actor });
    return json({ ok: true });
  }

  if (route === "GET /admin/overview") {
    const [{ data: devs }, { data: sms }, rev] = await Promise.all([
      sc(db.from("devices").select("is_active,last_seen_at,queue_size,modem_status,platform,heartbeat_interval_sec")),
      sc(db.from("sms_messages").select("status,parsed_amount").gte("created_at", dayStart()).limit(5000)),
      sc(db.from("sms_messages").select("id", { count: "exact", head: true }).eq("status", "needs_review")),
    ]);
    const act = (devs ?? []).filter((d: any) => d.is_active);
    const by: Record<string, number> = {};
    let sum = 0;
    for (const r of sms ?? []) {
      by[r.status] = (by[r.status] ?? 0) + 1;
      if (r.status === "confirmed") sum += Number(r.parsed_amount ?? 0);
    }
    return json({
      ok: true, devices_total: act.length, devices_online: act.filter(online).length,
      queue: act.reduce((n: number, d: any) => n + (d.queue_size || 0), 0),
      modem_errors: act.filter((d: any) => d.modem_status === "error").length,
      today_total: sms?.length ?? 0, today_by_status: by, confirmed_amount: sum, review: rev.count ?? 0,
      last_device_seen: (devs ?? []).map((d: any) => d.last_seen_at).filter(Boolean).sort().pop() ?? null,
      server_time: nowIso(),
    });
  }

  if (route === "GET /admin/sms") {
    let q = sc(db.from("sms_messages").select(SMS_COLS).order("received_at", { ascending: false }).range(off, off + limit));
    if (qp("status")) q = q.eq("status", qp("status"));
    if (qp("sender")) q = q.eq("sender", qp("sender")!.toUpperCase());
    if (qp("amount")) q = q.eq("parsed_amount", Number(qp("amount")));
    if (qp("from")) q = q.gte("received_at", qp("from"));
    if (qp("to")) q = q.lte("received_at", qp("to"));
    const { data, error } = await q;
    if (error) throw error;
    return json({ ok: true, ...page(data) });
  }

  if (route === "GET /admin/orders") {
    let q = sc(db.from("orders").select("id,short_id,shop_id,ref,expected_amount,base_amount,card_last4,status,created_at,expires_at,confirmed_at")
      .order("created_at", { ascending: false }).range(off, off + limit));
    if (qp("status")) q = q.eq("status", qp("status"));
    if (qp("shop_id")) q = q.eq("shop_id", qp("shop_id"));
    return json({ ok: true, ...page((await q).data) });
  }

  if (route === "GET /admin/export") { // خروجی CSV کامل از سرور (تا EXPORT_MAX_ROWS ردیف؛ بدون متن خام پیامک)
    if (!mgr) return forbid();
    const kind = qp("kind");
    if (!kindOk(kind)) return err("bad_request", 400);
    const f = parseTs(qp("from")), t = parseTs(qp("to"));
    if (f === undefined || t === undefined) return err("bad_request", 400);
    if (await hitDb(`export:${st.email}`, 3600, 20)) return err("rate_limited", 429);
    const cols = (kind === "sms" ? SMS_COLS : "id,short_id,shop_id,ref,expected_amount,base_amount,card_last4,status,created_at,expires_at,confirmed_at").split(",");
    const table = kind === "sms" ? "sms_messages" : "orders", orderCol = kind === "sms" ? "received_at" : "created_at";
    let out = csvHead(cols), n = 0, truncated = false;
    for (let from = 0; ; from += 1000) {
      let q = sc(db.from(table).select(cols.join(",")).order(orderCol, { ascending: false }).range(from, from + 999));
      if (qp("status")) q = q.eq("status", qp("status"));
      if (qp("shop_id") && !st.shop_id) q = q.eq("shop_id", qp("shop_id"));
      if (f) q = q.gte(orderCol, f);
      if (t) q = q.lt(orderCol, t);
      const { data, error } = await q;
      if (error) throw error;
      for (const r of data ?? []) { if (n >= EXPORT_MAX_ROWS) { truncated = true; break; } out += csvLine(cols, r) + "\r\n"; n++; }
      if (truncated || (data ?? []).length < 1000) break;
    }
    await audit("export_csv", { actor, detail: { kind, rows: n, truncated } });
    return new Response(out, { headers: {
      "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${fileName(kind, tehranDate(Date.now()))}"`,
      "x-rows": String(n), "x-truncated": truncated ? "1" : "0", "cache-control": "no-store",
    } });
  }

  if (route === "GET /admin/devices") { // بدون limit/offset: همه (حداکثر ۱۰۰۰)؛ با آن‌ها: صفحه‌بندی‌شده + total
    const paged = qp("limit") !== null || qp("offset") !== null;
    const lim = paged ? limit : 1000;
    const [{ data }, { count }] = await Promise.all([
      sc(db.from("devices").select(
        "id,short_id,shop_id,name,platform,app_version,is_active,is_backup,revoked_at,last_seen_at,queue_size,modem_status,signal,sms_source,last_error,heartbeat_interval_sec,modem_info,health,health_status",
      ).order("registered_at").range(paged ? off : 0, (paged ? off : 0) + lim - 1)),
      sc(db.from("devices").select("id", { count: "exact", head: true })),
    ]);
    const min = await getSetting<string>("min_client_version", "0");
    const total = count ?? (data ?? []).length;
    return json({
      ok: true, min_client_version: min, total, offset: paged ? off : 0, limit: lim, has_more: (paged ? off : 0) + (data ?? []).length < total,
      items: (data ?? []).map((d: any) => ({ ...d, online: online(d), outdated: versionLt(d.app_version, min) })),
    });
  }

  if (route === "GET /admin/queue") { // صف ارسال: صف هر دستگاه + پیامک‌های گیرکرده (received بیش از ۲ دقیقه / error در ۷ روز اخیر)
    const [{ data: devs }, { data: stuck }] = await Promise.all([
      sc(db.from("devices").select("id,short_id,shop_id,name,platform,is_active,last_seen_at,queue_size,modem_status,heartbeat_interval_sec").order("registered_at").limit(1000)),
      sc(db.from("sms_messages").select("device_id,status,created_at").in("status", ["received", "error"])
        .gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString()).limit(5000)),
    ]);
    const now = Date.now(), per: Record<string, { received: number; error: number; oldest: string | null }> = {};
    for (const x of stuck ?? []) {
      if (x.status === "received" && now - +new Date(x.created_at) < 120e3) continue; // در حال پردازش عادی
      const p = (per[x.device_id ?? ""] ??= { received: 0, error: 0, oldest: null });
      p[x.status as "received" | "error"]++;
      if (!p.oldest || x.created_at < p.oldest) p.oldest = x.created_at;
    }
    const items = (devs ?? []).map((d: any) => {
      const p = per[d.id];
      return { ...d, online: online(d), stuck_received: p?.received ?? 0, stuck_error: p?.error ?? 0, oldest_stuck_at: p?.oldest ?? null,
        oldest_stuck_age_sec: p?.oldest ? Math.max(0, Math.round((now - +new Date(p.oldest)) / 1000)) : null };
    });
    return json({
      ok: true, server_time: nowIso(), items,
      totals: { queue: items.filter((d: any) => d.is_active).reduce((n: number, d: any) => n + (d.queue_size || 0), 0),
        stuck_received: items.reduce((n: number, d: any) => n + d.stuck_received, 0), stuck_error: items.reduce((n: number, d: any) => n + d.stuck_error, 0) },
    });
  }

  if (route === "GET /admin/errors") { // پیامک‌های خطادار/نیازمند توجه + دستگاه‌های دارای خطا
    const from = parseTs(qp("from")), to = parseTs(qp("to"));
    if (from === undefined || to === undefined) return err("bad_request", 400);
    const ERR_RESULTS = ["trust_review", "trust_limit", "suspicious", "unparsed", "balance_check_failed", "card_mismatch", "card_unverifiable", "ambiguous_orders", "amount_over_limit",
      "overpaid", "possible_duplicate_payment", "order_not_pending", "order_expired", "order_cancelled"];
    const kind = qp("kind") ?? "", res = qp("result");
    const sel = "id,short_id,shop_id,device_id,sender,source,source_ref,received_at,parsed_amount,parsed_card_last4,status,match_result,created_at";
    const mk = (f: (q: any) => any) => {
      let q = f(sc(db.from("sms_messages").select(sel)));
      if (qp("device_id")) q = q.eq("device_id", qp("device_id"));
      if (from) q = q.gte("received_at", from);
      if (to) q = q.lte("received_at", to);
      return q.order("received_at", { ascending: false }).limit(off + limit + 1);
    };
    const qs: any[] = [];
    if (res) { if (ERR_RESULTS.includes(res)) qs.push(mk((q) => q.eq("match_result", res))); }
    else if (kind === "error") qs.push(mk((q) => q.eq("status", "error")));
    else if (kind === "result") qs.push(mk((q) => q.in("match_result", ERR_RESULTS)));
    else { qs.push(mk((q) => q.eq("status", "error"))); qs.push(mk((q) => q.in("match_result", ERR_RESULTS))); }
    const seen = new Set<string>(), all: any[] = [];
    for (const r of await Promise.all(qs)) for (const x of r.data ?? []) if (!seen.has(x.id)) { seen.add(x.id); all.push(x); }
    all.sort((a, b) => (a.received_at < b.received_at ? 1 : a.received_at > b.received_at ? -1 : 0));
    const { data: devs } = await sc(db.from("devices").select("id,short_id,name,platform,is_active,last_seen_at,modem_status,last_error,heartbeat_interval_sec").limit(1000));
    const dn = Object.fromEntries((devs ?? []).map((d: any) => [d.id, d.name]));
    const pg = page(all.slice(off, off + limit + 1));
    return json({
      ok: true, items: pg.items.map((x: any) => ({ ...x, device: dn[x.device_id] ?? null })), has_more: all.length > off + limit,
      devices: (devs ?? []).filter((d: any) => d.last_error || d.modem_status === "error").map((d: any) => ({ ...d, online: online(d) })),
    });
  }

  // =====================================================================
  // مدیران پنل (شماره + کد مدیر)، پیامک‌های فوروارد‌شده به ربات، مشتریان
  // =====================================================================
  if (route === "POST /admin/panel/change-code") {
    if (!st.panel) return err("not_panel_admin", 409);
    if (await hitDb(`stepup:${st.id}`, 300, 8)) return err("rate_limited", 429);
    if (!(await verifyCode(body.old_code, st.code_hash))) return err("bad_credentials", 403);
    if (!customCodeOk(body.new_code)) return err("weak_code", 400, "کد جدید باید ۱۰ تا ۶۴ نویسه و دست‌کم ۶ نویسه‌ی متفاوت باشد");
    if (await verifyCode(body.new_code, st.code_hash)) return err("same_code", 400);
    const h = await hashCode(body.new_code);
    await db.from("panel_admins").update({ code_hash: h, must_change: false, failed_count: 0, locked_until: null }).eq("id", st.panel_id);
    await audit("panel_code_changed", { actor });
    return json({ ok: true, token: await makeSession(env("DATA_KEY"), st.panel_id!, codeVersion(h)), expires_in: SESSION_TTL_SEC }); // نشست‌های قبلی باطل شدند
  }

  if (route.includes("/admin/panel-admins")) {
    if (st.role !== "owner" || st.shop_id) return forbid(); // فقط مالک کل
    const cleanName = (v: unknown) => (v == null || v === "" ? null : String(v).trim().slice(0, 60) || null);
    const owners = async (exceptId?: string) => ((await db.from("panel_admins").select("id").eq("role", "owner").eq("is_active", true)).data ?? []).filter((x: any) => x.id !== exceptId).length;
    const view = (a: any) => ({ id: a.id, phone: a.phone, name: a.name ?? null, role: a.role, shop_id: a.shop_id ?? null, is_active: !!a.is_active, must_change: !!a.must_change, locked: lockState(a).locked, last_login_at: a.last_login_at ?? null, created_at: a.created_at, created_by: a.created_by ?? null });
    if (route === "GET /admin/panel-admins") {
      const { data } = await db.from("panel_admins").select("id,phone,name,role,shop_id,is_active,must_change,failed_count,locked_until,last_login_at,created_at,created_by").order("created_at", { ascending: true }).limit(200);
      return json({ ok: true, items: (data ?? []).map(view) });
    }
    if (route === "POST /admin/panel-admins") {
      const phone = normalizePhone(body.phone);
      if (!phone) return err("bad_phone", 400);
      if (!PANEL_ROLES.includes(body.role)) return err("bad_role", 400);
      if (body.role !== "owner" && body.shop_id) {
        const { data: sh } = await db.from("shops").select("id").eq("id", String(body.shop_id)).maybeSingle();
        if (!sh) return err("shop_not_found", 404);
      }
      if (body.role === "owner" && body.shop_id) return err("owner_not_scoped", 400);
      const { data: ex } = await db.from("panel_admins").select("id").eq("phone", phone).maybeSingle();
      if (ex) return err("phone_exists", 409);
      const code = genAdminCode();
      const { data: row, error } = await db.from("panel_admins").insert({ phone, name: cleanName(body.name), role: body.role, shop_id: body.role === "owner" ? null : (body.shop_id ?? null), code_hash: await hashCode(code), must_change: true, created_by: actor }).select().single();
      if (error) throw error;
      await audit("panel_admin_created", { actor, detail: { phone: maskPhone(phone), role: body.role } });
      return json({ ok: true, admin: view(row), code }); // کد فقط همین یک‌بار نمایش داده می‌شود
    }
    const { data: a } = await db.from("panel_admins").select("*").eq("id", String(body.id ?? "")).maybeSingle();
    if (!a) return err("not_found", 404);
    if (route === "POST /admin/panel-admins/reset") {
      const code = genAdminCode();
      await db.from("panel_admins").update({ code_hash: await hashCode(code), must_change: true, failed_count: 0, locked_until: null }).eq("id", a.id);
      await audit("panel_admin_reset", { actor, detail: { phone: maskPhone(a.phone) } });
      return json({ ok: true, code });
    }
    if (route === "POST /admin/panel-admins/update") {
      const patch: Record<string, unknown> = {};
      if (body.name !== undefined) patch.name = cleanName(body.name);
      if (body.role !== undefined) { if (!PANEL_ROLES.includes(body.role)) return err("bad_role", 400); patch.role = body.role; if (body.role === "owner") patch.shop_id = null; }
      if (body.shop_id !== undefined && (patch.role ?? a.role) !== "owner") {
        if (body.shop_id) { const { data: sh } = await db.from("shops").select("id").eq("id", String(body.shop_id)).maybeSingle(); if (!sh) return err("shop_not_found", 404); }
        patch.shop_id = body.shop_id || null;
      }
      if (body.is_active !== undefined) { if (typeof body.is_active !== "boolean") return err("bad_request", 400); patch.is_active = body.is_active; }
      const losesOwner = a.role === "owner" && a.is_active && ((patch.role && patch.role !== "owner") || patch.is_active === false);
      if (losesOwner && (a.id === st.panel_id || (await owners(a.id)) === 0)) return err("last_owner", 409); // حداقل یک مالک فعال بماند و کسی خودش را پایین نیاورد
      if (a.id === st.panel_id && patch.is_active === false) return err("cannot_disable_self", 409);
      if (!Object.keys(patch).length) return err("bad_request", 400);
      await db.from("panel_admins").update(patch).eq("id", a.id);
      await audit("panel_admin_updated", { actor, detail: { phone: maskPhone(a.phone), fields: Object.keys(patch) } });
      return json({ ok: true });
    }
    if (route === "POST /admin/panel-admins/delete") {
      if (a.id === st.panel_id) return err("cannot_delete_self", 409);
      if (a.role === "owner" && a.is_active && (await owners(a.id)) === 0) return err("last_owner", 409);
      await db.from("panel_admins").delete().eq("id", a.id);
      await audit("panel_admin_deleted", { actor, detail: { phone: maskPhone(a.phone) } });
      return json({ ok: true });
    }
    return err("not_found", 404);
  }

  if (route === "POST /admin/digest/send") { // ارسال فوری نمونه‌ی گزارش (روزانه/هفتگی) به تلگرام فروشگاه‌ها
    if (!mgr) return forbid();
    const kind = body.kind === "weekly" ? "weekly" : "daily";
    let q = db.from("shops").select("id,name").eq("is_active", true); if (st.shop_id) q = q.eq("id", st.shop_id); else if (body.shop_id) q = q.eq("id", String(body.shop_id));
    const { data: shops } = await q;
    for (const sh of shops ?? []) await notifyShop(sh.id, buildDigest(await gatherDigest(sh, kind)));
    return json({ ok: true, sent: shops?.length ?? 0 });
  }
  if (route === "GET /admin/backup" || route === "POST /admin/restore") { // پشتیبان/بازگردانی پیکربندی: فقط مالک کل؛ هیچ رازی در فایل نیست
    if (st.role !== "owner" || st.shop_id) return forbid();
    if (route === "GET /admin/backup") {
      if (await hitDb(`backup:${st.id}`, 3600, 20)) return err("rate_limited", 429);
      const [{ data: se }, { data: sh }, { data: sn }] = await Promise.all([
        db.from("settings").select("key,value"),
        db.from("shops").select("name,is_active,bot_username,forward_sms,forward_body,sales_mode").order("created_at"),
        db.from("allowed_senders").select("sender,label").order("created_at"),
      ]);
      await audit("backup_downloaded", { actor });
      const b = buildBackup({ settings: se ?? [], shops: sh ?? [], senders: sn ?? [], serverVersion: SERVER_VERSION });
      return new Response(JSON.stringify(b, null, 1), { headers: { ...CORS, "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="king-sms-backup-${nowIso().slice(0, 10)}.json"` } });
    }
    if (await hitDb(`restore:${st.id}`, 3600, 20)) return err("rate_limited", 429);
    const pb = parseBackup(body.backup);
    if (!pb.ok) return err(pb.error, 400);
    const bk = pb.backup, rules = settingRules();
    const okSettings: [string, unknown][] = [], badSettings: string[] = [];
    for (const [k, v] of Object.entries(bk.settings)) { if (rules[k]?.(v) && !FORBIDDEN_KEY.test(k)) okSettings.push([k, v]); else badSettings.push(k); }
    const [{ data: exShops }, { data: exSenders }] = await Promise.all([db.from("shops").select("id,name"), db.from("allowed_senders").select("sender")]);
    const shopBy = new Map((exShops ?? []).map((x: any) => [x.name, x.id])), have = new Set((exSenders ?? []).map((x: any) => String(x.sender).toUpperCase()));
    const plan = { settings: okSettings.length, settings_skipped: badSettings, shops_new: bk.shops.filter((x) => !shopBy.has(x.name)).map((x) => x.name), shops_update: bk.shops.filter((x) => shopBy.has(x.name)).map((x) => x.name), senders_new: bk.allowed_senders.filter((x) => !have.has(x.sender)).length, webhook_note: "آدرس و secret وب‌هوک و کلید API هرگز بازگردانی نمی‌شوند؛ بعد از بازگردانی دوباره تنظیم کنید." };
    if (body.mode !== "apply") return json({ ok: true, preview: true, plan });
    for (const [k, v] of okSettings) {
      const val = k === "sender_patterns" ? Object.fromEntries(Object.entries(v as any).map(([a, b]) => [a.trim().toUpperCase(), b])) : v;
      await db.from("settings").upsert({ key: k, value: val, updated_by: actor, updated_at: nowIso() });
    }
    for (const x of bk.shops) {
      const f = { bot_username: x.bot_username, forward_sms: x.forward_sms, forward_body: x.forward_body, sales_mode: x.sales_mode };
      if (shopBy.has(x.name)) await db.from("shops").update(f).eq("id", shopBy.get(x.name)); else await db.from("shops").insert({ name: x.name, is_active: x.is_active, ...f });
    }
    let added = 0;
    for (const a of bk.allowed_senders) if (!have.has(a.sender)) { const { error } = await db.from("allowed_senders").insert({ sender: a.sender, label: a.label }); if (!error) added++; else if (String(error.message).includes("max_senders")) break; }
    await audit("restore_applied", { actor, detail: { settings: okSettings.length, shops_new: plan.shops_new.length, shops_update: plan.shops_update.length, senders_added: added } });
    return json({ ok: true, applied: true, plan, senders_added: added });
  }

  if (route === "GET /admin/radar") { // رادار پشتیبانی: ۶۰ پیامک آخر با «سفر» هر پیامک (دریافت ← سفارش ← ربات) + سکوت دستگاه‌ها
    const stuckMin = Number(await getSetting("review_alert_minutes", 10)) || 10, nowMs = Date.now();
    const [{ data: sms }, { data: devs }, { data: evs }] = await Promise.all([
      sc(db.from("sms_messages").select(SMS_COLS).order("received_at", { ascending: false }).limit(60)),
      sc(db.from("devices").select("id,name,platform,last_seen_at,heartbeat_interval_sec,health,health_status,queue_size,is_backup,sims,health_hist").eq("is_active", true)),
      sc(db.from("order_events").select("id,payload,delivered_at,failed_at").eq("event", "sms.received").order("id", { ascending: false }).limit(300)),
    ]);
    const fw = new Map<string, { id: number; state: string }>();
    for (const e of (evs ?? []) as any[]) { const k = e.payload?.sms?.short_id; if (k && !fw.has(k)) fw.set(k, { id: e.id, state: e.delivered_at ? "delivered" : e.failed_at ? "failed" : "pending" }); }
    const { data: pend } = await sc(db.from("orders").select("id,short_id,shop_id,expected_amount,ref").eq("status", "pending").limit(300));
    const { data: shs } = await (st.shop_id ? db.from("shops").select("id,name").eq("id", st.shop_id) : db.from("shops").select("id,name"));
    const shopName = new Map(((shs ?? []) as any[]).map((x) => [x.id, x.name]));
    const oids = [...new Set(((sms ?? []) as any[]).map((r) => r.order_id).filter(Boolean))];
    const ords = new Map<string, any>();
    if (oids.length) for (const o of ((await db.from("orders").select("id,short_id,status,expected_amount,ref").in("id", oids)).data ?? []) as any[]) ords.set(o.id, o);
    const items = ((sms ?? []) as any[]).map((r) => {
      const f = fw.get(r.short_id) ?? null, v = classify({ ...r, fw_state: (f?.state as any) ?? null }, nowMs, stuckMin);
      const o = r.order_id ? ords.get(r.order_id) : null;
      const pub = Object.fromEntries(SMS_COLS.split(",").map((k) => [k, r[k] ?? null])); // فقط ستون‌های مجاز؛ متن (حتی رمزشده) هرگز در رادار نمی‌آید
      const hint = v.level === "ok" ? null : explain({ status: r.status, match_result: r.match_result, code: v.code, parsed_amount: r.parsed_amount }, ((pend ?? []) as any[]).filter((p) => p.shop_id === r.shop_id));
      return { ...pub, shop_name: shopName.get(r.shop_id) ?? null, order: o ? { short_id: o.short_id, status: o.status, ref: o.ref ?? null } : null, fw: f, level: v.level, code: v.code, why: v.why_fa, hint };
    });
    const since = new Date(nowMs - 24 * 3600e3).toISOString();
    const devices = [];
    for (const d of (devs ?? []) as any[]) {
      const { data: rows } = await db.from("sms_messages").select("server_received_at").eq("device_id", d.id).gte("server_received_at", since).order("server_received_at", { ascending: false }).limit(60);
      const times = (rows ?? []).map((r: any) => +new Date(r.server_received_at)), sv = silenceVerdict({ times, nowMs });
      const on = isOnline(d), cause = silenceCause({ online: on, health: d.health ?? null });
      devices.push({ id: d.id, name: d.name, platform: d.platform, is_backup: !!d.is_backup, sims: d.sims ?? [], hist: (Array.isArray(d.health_hist) ? d.health_hist : []).slice(-48), online: on, health_status: d.health_status ?? "unknown", queue: d.queue_size ?? 0,
        last_seen_sec: d.last_seen_at ? Math.round((nowMs - +new Date(d.last_seen_at)) / 1000) : null, last_sms_sec: times.length ? Math.round((nowMs - Math.max(...times)) / 1000) : null,
        typical_sec: sv.typicalSec !== null ? Math.round(sv.typicalSec) : null, silent: sv.silent, cause_fa: sv.silent || !on ? cause.text_fa : null });
    }
    const rel = items.filter((x) => ["matched", "manual", "unmatched"].includes(String(x.match_result)) || x.status === "needs_review");
    const autoRate = rel.length >= 5 ? (rel.filter((x) => x.match_result === "matched").length / rel.length) * 100 : null;
    const sc2 = healthScore({ active: devices.length, online: devices.filter((x) => x.online).length, bad_health: devices.filter((x) => x.health_status === "bad").length, auto_rate: autoRate, review_stuck: items.filter((x) => x.code === "stuck_review").length });
    const pulse = await Promise.all(((await db.from("shops").select("id,name").eq("is_active", true)).data ?? []).filter((x: any) => !st.shop_id || x.id === st.shop_id).slice(0, 10).map(async (x: any) => ({ shop_id: x.id, name: x.name, ...(await shopPulse(x.id)) })));
    return json({ ok: true, now: new Date(nowMs).toISOString(), items, devices, score: sc2, pulse, summary: summarize(items.map((x) => ({ level: x.level as any, code: x.code, why_fa: x.why }))) });
  }

  if (route === "GET /admin/channels") { // کانال‌های خروجی؛ آدرس (که ممکن است کلید داشته باشد) هرگز برگردانده نمی‌شود، فقط نام میزبان
    if (!mgr) return forbid();
    const { data } = await sc(db.from("shop_channels").select("id,shop_id,kind,name,url_enc,template,filters,is_active,last_status,last_at,fail_count,created_at").order("created_at", { ascending: false }).limit(100));
    const items = [];
    for (const c of (data ?? []) as any[]) { let host = ""; try { host = hostOf(await decrypt(c.url_enc)); } catch { /* آدرس خراب */ } const { url_enc: _u, ...rest } = c; items.push({ ...rest, host }); }
    return json({ ok: true, items, placeholders: PLACEHOLDERS, default_template: DEFAULT_TEMPLATE });
  }
  if (route === "POST /admin/channels" || route === "POST /admin/channels/update") {
    if (!mgr) return forbid();
    const upd = route.endsWith("/update"); let row: any = null;
    if (upd) { row = (await sc(db.from("shop_channels").select("id,shop_id").eq("id", String(body.id ?? ""))).maybeSingle()).data; if (!row) return err("not_found", 404); }
    const shopId = upd ? row.shop_id : (st.shop_id ?? String(body.shop_id ?? ""));
    if (!upd && !shopId) return err("shop_id_required", 400);
    const patch: Record<string, unknown> = {};
    if (!upd || body.kind !== undefined) { if (!(CHANNEL_KINDS as readonly unknown[]).includes(body.kind)) return err("invalid_kind", 400); patch.kind = body.kind; }
    if (!upd || body.name !== undefined) { const n = String(body.name ?? "").trim(); if (!n || n.length > 60) return err("invalid_name", 400); patch.name = n; }
    if (!upd || body.url !== undefined) { const bad = channelUrlError(patch.kind ?? (await db.from("shop_channels").select("kind").eq("id", row?.id ?? "").maybeSingle()).data?.kind, body.url); if (bad) return err(bad, 400); patch.url_enc = await encrypt(String(body.url)); }
    if (body.template !== undefined) { const te = templateError(body.template); if (te) return err(te, 400); patch.template = body.template ? String(body.template) : null; }
    if (body.filters !== undefined) patch.filters = cleanFilters(body.filters);
    if (upd && body.is_active !== undefined) { patch.is_active = !!body.is_active; if (body.is_active) patch.fail_count = 0; }
    if (!upd) { const { count } = await db.from("shop_channels").select("id", { count: "exact", head: true }).eq("shop_id", shopId); if ((count ?? 0) >= 10) return err("max_channels_reached", 400); }
    const q = upd ? db.from("shop_channels").update(patch).eq("id", row.id).select("id").single() : db.from("shop_channels").insert({ shop_id: shopId, is_active: true, fail_count: 0, filters: {}, ...patch }).select("id").single();
    const { data, error } = await q; if (error) return err("db_error", 500);
    await audit(upd ? "channel_updated" : "channel_created", { actor, detail: { id: data.id, shop_id: shopId, kind: patch.kind ?? null, fields: Object.keys(patch).filter((k) => k !== "url_enc") } });
    return json({ ok: true, id: data.id });
  }
  if (route === "POST /admin/channels/delete") {
    if (!mgr) return forbid();
    const row = (await sc(db.from("shop_channels").select("id,shop_id,name").eq("id", String(body.id ?? ""))).maybeSingle()).data; if (!row) return err("not_found", 404);
    await db.from("shop_channels").delete().eq("id", row.id);
    await audit("channel_deleted", { actor, detail: { id: row.id, shop_id: row.shop_id, name: row.name } });
    return json({ ok: true });
  }
  if (route === "POST /admin/channels/test") { // پیام آزمایشی ثابت؛ هیچ متن پیامکی نمی‌رود
    if (!mgr) return forbid();
    const row = (await sc(db.from("shop_channels").select("id,shop_id,kind,name,url_enc,fail_count").eq("id", String(body.id ?? ""))).maybeSingle()).data; if (!row) return err("not_found", 404);
    if (await hitDb(`chtest:${st.id}`, 3600, 20)) return err("rate_limited", 429);
    const r = await sendChannel(row, "✅ تست اتصال KING SMS — اگر این پیام را می‌بینید کانال درست کار می‌کند.", { test: true });
    await db.from("shop_channels").update({ last_status: r.ok ? "ok" : r.error, last_at: nowIso(), ...(r.ok ? { fail_count: 0 } : {}) }).eq("id", row.id);
    await audit("channel_test", { actor, detail: { id: row.id, ok: r.ok, error: r.error ?? null } });
    return json({ ok: true, delivered: r.ok, error: r.error ?? null, status: r.status ?? null });
  }

  if (route === "POST /admin/search") { // جستجو در متن پیامک‌ها: فقط مدیران؛ نیازمند تأیید مجدد هویت؛ همه‌ی نتایج ماسک‌شده و در ممیزی ثبت می‌شود
    if (!mgr) return forbid();
    if (await hitDb(`search:${st.id}`, 3600, 60)) return err("rate_limited", 429);
    const q = String(body.q ?? "").trim().slice(0, 80), limit = Math.min(Math.max(Number(body.limit) || 30, 1), 50), time = (v: unknown) => { const t = Date.parse(String(v ?? "")); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
    let qb = db.from("sms_messages").select(SMS_COLS + ",body_enc").order("received_at", { ascending: false }).limit(400);
    if (body.sender) qb = qb.eq("sender", String(body.sender).slice(0, 40));
    if (body.status) qb = qb.eq("status", String(body.status).slice(0, 20));
    if (body.card) qb = qb.eq("parsed_card_last4", String(body.card).replace(/\D/g, "").slice(-4));
    if (body.short_id) qb = qb.eq("short_id", String(body.short_id).slice(0, 12));
    if (body.min_amount) qb = qb.gte("parsed_amount", Number(body.min_amount)); if (body.max_amount) qb = qb.lte("parsed_amount", Number(body.max_amount));
    if (time(body.from)) qb = qb.gte("received_at", time(body.from)!); if (time(body.to)) qb = qb.lte("received_at", time(body.to)!);
    const { data } = await sc(qb), banks = await getSetting<unknown>("bank_names", {}), items: any[] = [];
    for (const r of (data ?? []) as any[]) {
      let text = ""; try { text = await decrypt(r.body_enc); } catch { text = ""; }
      const hidden = isOtp(text), shown = hidden ? "🔒 (رمز/کد امنیتی؛ متن نمایش داده نمی‌شود)" : maskCards(text);
      if (q && (hidden || !(textMatches(shown, q) || r.short_id === q.toLowerCase()))) continue;
      const { body_enc: _b, ...pub } = Object.fromEntries(SMS_COLS.split(",").map((k) => [k, r[k] ?? null])) as any;
      items.push({ ...pub, bank: bankName(r.sender, banks), text: shown.slice(0, 600), snippet: q ? snippet(shown, q) : shown.slice(0, 140) });
      if (items.length >= limit) break;
    }
    await audit("sms_search", { actor, detail: { count: items.length, has_q: !!q, filters: ["sender", "status", "card", "short_id", "min_amount", "max_amount", "from", "to"].filter((k) => body[k]), limit } });
    return json({ ok: true, items, scanned: (data ?? []).length, truncated: (data ?? []).length >= 400 });
  }
  if (route === "GET /admin/threads") { // گفتگوها: پیامک‌ها بر اساس فرستنده (بدون متن)
    const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 1), 90), banks = await getSetting<unknown>("bank_names", {});
    const { data } = await sc(db.from("sms_messages").select("sender,status,match_result,parsed_amount,received_at,direction").gte("received_at", new Date(Date.now() - days * 864e5).toISOString()).limit(5000));
    return json({ ok: true, days, items: groupThreads((data ?? []) as any[], (s2) => bankName(s2, banks)) });
  }
  if (route === "GET /admin/stats/compare") { // آمار مقایسه‌ای بانک‌ها، گوشی‌ها و (برای مالک) فروشگاه‌ها
    const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 7, 1), 90), banks = await getSetting<unknown>("bank_names", {});
    const { data } = await sc(db.from("sms_messages").select("sender,status,match_result,parsed_amount,received_at,server_received_at,direction,device_id,shop_id").gte("received_at", new Date(Date.now() - days * 864e5).toISOString()).limit(20000));
    const rows = (data ?? []) as any[], nm = async (q: any, c: string) => new Map<string, string>((((await q).data ?? []) as any[]).map((x) => [x.id, x[c]]));
    const [dn, sn] = await Promise.all([nm(sc(db.from("devices").select("id,name")), "name"), nm(db.from("shops").select("id,name"), "name")]);
    return json({ ok: true, days, total: rows.length,
      banks: compareStats(rows, (r) => bankName(r.sender, banks) ?? r.sender, (k) => k),
      devices: compareStats(rows, (r) => r.device_id, (k) => dn.get(k) ?? k.slice(0, 6)),
      shops: st.shop_id ? [] : compareStats(rows, (r) => r.shop_id, (k) => sn.get(k) ?? k.slice(0, 6)) });
  }
  if (route === "POST /admin/export/run") { // ارسال همین حالا‌ی خروجی CSV به تلگرام مدیران فروشگاه
    if (!mgr) return forbid();
    const shopId = st.shop_id ?? String(body.shop_id ?? ""); if (!shopId) return err("shop_id_required", 400);
    const sh = (await db.from("shops").select("id,name").eq("id", shopId).maybeSingle()).data; if (!sh) return err("not_found", 404);
    if (await hitDb(`exportrun:${st.id}`, 3600, 10)) return err("rate_limited", 429);
    const days = [1, 7, 30].includes(Number(body.days)) ? Number(body.days) : 1, n = await sendExport(sh, days);
    await audit("export_sent", { actor, detail: { shop_id: shopId, days, rows: n } });
    return json({ ok: true, rows: n });
  }

  if (route === "POST /admin/receipt/link") { // لینک/QR استعلام برای یک پرداخت تأییدشده (هر نقش staff؛ فقط وضعیت تأییدشده)
    if (await hitDb(`rlink:${st.id}`, 3600, 200)) return err("rate_limited", 429);
    const r = (await sc(db.from("sms_messages").select("id,status").eq("id", String(body.sms_id ?? ""))).maybeSingle()).data; if (!r) return err("not_found", 404);
    if (r.status !== "confirmed") return err("not_confirmed", 409);
    const token = await signReceipt(receiptSecret(), r.id), origin = env("DASHBOARD_ORIGIN");
    return json({ ok: true, token, url: origin ? `${origin.replace(/\/$/, "")}/verify.html?t=${token}` : `${url.origin}${url.pathname.replace(/\/admin\/.*$/, "")}/verify?t=${token}` });
  }
  if (route === "GET /admin/forwarded") { // پیامک‌هایی که (به‌صورت رویداد sms.received) به ربات فوروارد شده‌اند + وضعیت تحویل
    const f = qp("state"), st2 = ["delivered", "pending", "failed"].includes(String(f)) ? String(f) : "";
    let q = sc(db.from("order_events").select("id,shop_id,payload,attempts,last_status,last_error,delivered_at,failed_at,created_at,next_attempt_at").eq("event", "sms.received"));
    const { data } = await q.order("id", { ascending: false }).limit(1000);
    const stateOf = (e: any) => (e.delivered_at ? "delivered" : e.failed_at ? "failed" : "pending");
    const all = (data ?? []) as any[];
    const counts = { delivered: 0, pending: 0, failed: 0 };
    for (const e of all) counts[stateOf(e) as keyof typeof counts]++;
    const rows = all.filter((e) => !st2 || stateOf(e) === st2).slice(off, off + limit + 1);
    const items = rows.slice(0, limit).map((e) => { const x = e.payload?.sms ?? {}; return {
      id: e.id, shop_id: e.shop_id, created_at: e.created_at, state: stateOf(e), attempts: e.attempts, last_status: e.last_status ?? null, last_error: e.last_error ?? null,
      delivered_at: e.delivered_at ?? null, sms: { short_id: x.short_id ?? null, sender: x.sender ?? null, amount: x.amount ?? null, card_last4: x.card_last4 ?? null, status: x.status ?? null, match_result: x.match_result ?? null, order_id: x.order_id ?? null, received_at: x.received_at ?? null, late: !!x.late },
    }; });
    return json({ ok: true, items, has_more: rows.length > limit, counts });
  }
  if (route === "POST /admin/forwarded/retry") { // ارسال دوباره‌ی رویداد ناموفق به ربات
    if (!mgr) return forbid();
    const { data: e } = await sc(db.from("order_events").select("id,failed_at,delivered_at,event").eq("id", body.id)).maybeSingle();
    if (!e || e.event !== "sms.received") return err("not_found", 404);
    if (e.delivered_at) return err("already_delivered", 409);
    await db.from("order_events").update({ failed_at: null, attempts: 0, next_attempt_at: nowIso(), last_error: null }).eq("id", e.id);
    await audit("forward_retry", { actor, detail: { event_id: e.id } });
    await kickOutbox();
    return json({ ok: true });
  }

  if (route === "GET /admin/customers") { // مشتریان ربات = خریداران (ref سفارش)؛ جمع‌بندی سفارش‌ها و پرداخت‌ها
    const q0 = String(qp("q") ?? "").trim().toLowerCase().slice(0, 60);
    const { data } = await sc(db.from("orders").select("ref,customer,shop_id,expected_amount,status,card_last4,created_at,confirmed_at")).order("created_at", { ascending: false }).limit(5000);
    const by = new Map<string, any>();
    for (const o of (data ?? []) as any[]) {
      const idv = o.customer ?? o.ref; if (!idv) continue;
      const k = `${o.shop_id}|${o.customer ? "c" : "r"}|${idv}`; let c = by.get(k);
      if (!c) by.set(k, c = { ref: idv, by: o.customer ? "customer" : "ref", shop_id: o.shop_id, orders: 0, confirmed: 0, pending: 0, other: 0, confirmed_amount: 0, last_order_at: o.created_at, last_paid_at: null, first_order_at: o.created_at, cards: new Set<string>() });
      c.orders++;
      if (o.status === "confirmed") { c.confirmed++; c.confirmed_amount += Number(o.expected_amount) || 0; if (!c.last_paid_at || o.confirmed_at > c.last_paid_at) c.last_paid_at = o.confirmed_at; if (o.card_last4) c.cards.add(o.card_last4); }
      else if (o.status === "pending") c.pending++; else c.other++;
      if (o.created_at > c.last_order_at) c.last_order_at = o.created_at; if (o.created_at < c.first_order_at) c.first_order_at = o.created_at;
    }
    const nowMs = Date.now();
    let list = [...by.values()].map((c) => ({ ...c, cards: [...c.cards].slice(0, 5),
      trust: c.by === "customer" ? { ...trustScore({ confirmed: c.confirmed, cancelled: 0, expired: c.other, problems: 0, first_at: c.first_order_at, last_problem_at: null }, nowMs), approx: true } : null })); // فقط از روی سفارش‌ها (تقریبی)؛ دقیق در جزئیات
    if (q0) list = list.filter((c) => String(c.ref).toLowerCase().includes(q0));
    list.sort((a, b) => (a.last_order_at < b.last_order_at ? 1 : -1));
    return json({ ok: true, total: list.length, items: list.slice(off, off + limit), truncated: (data ?? []).length >= 5000 });
  }
  if (route === "GET /admin/customers/orders") {
    const ref = String(qp("ref") ?? ""); if (!ref || ref.length > 200) return err("bad_request", 400);
    const byCustomer = qp("by") === "customer";
    let q = sc(db.from("orders").select("id,short_id,shop_id,ref,customer,expected_amount,base_amount,card_last4,status,created_at,confirmed_at,confirmed_sms_id").eq(byCustomer ? "customer" : "ref", ref));
    if (qp("shop_id")) q = q.eq("shop_id", String(qp("shop_id")));
    const { data } = await q.order("created_at", { ascending: false }).limit(200);
    const ids = [...new Set((data ?? []).map((o: any) => o.confirmed_sms_id).filter(Boolean))];
    const sm = ids.length ? ((await db.from("sms_messages").select("id,short_id,sender,received_at").in("id", ids)).data ?? []) : [];
    const byId = Object.fromEntries(sm.map((m: any) => [m.id, m]));
    return json({ ok: true, items: (data ?? []).map((o: any) => ({ id: o.id, short_id: o.short_id, shop_id: o.shop_id, amount: Number(o.expected_amount), base_amount: Number(o.base_amount ?? o.expected_amount), card_last4: o.card_last4, status: o.status, created_at: o.created_at, confirmed_at: o.confirmed_at ?? null, sms: o.confirmed_sms_id ? { short_id: byId[o.confirmed_sms_id]?.short_id ?? null, sender: byId[o.confirmed_sms_id]?.sender ?? null, received_at: byId[o.confirmed_sms_id]?.received_at ?? null } : null })) , trust: byCustomer && data?.length ? await customerTrust((data as any[])[0].shop_id, ref).then((t) => ({ ...t, tier_fa: TIER_FA[t.tier] })) : null });
  }

  if (route === "GET /admin/shops") {
    let q = db.from("shops").select("id,name,is_active,webhook_url,webhook_secret_enc,api_key_hash,api_key_prefix,api_key_created_at,bot_username,forward_sms,forward_body,sales_mode,sales_paused,sales_pause_reason,created_at").order("created_at");
    if (st.shop_id) q = q.eq("id", st.shop_id);
    const { data } = await q;
    return json({ ok: true, items: (data ?? []).map(({ webhook_secret_enc, api_key_hash, ...s }: any) => ({ ...s, has_webhook_secret: !!webhook_secret_enc, has_api_key: !!api_key_hash })) });
  }
  if (route === "POST /admin/shops") { // ساخت فروشگاه (فقط مدیر کل)
    if (!mgr || st.role !== "owner" || st.shop_id) return forbid();
    const name = String(body.name ?? "").trim().slice(0, 60);
    if (!name) return err("bad_request", 400);
    let hook: string | null = null;
    if (body.webhook_url) { const e = webhookUrlError(body.webhook_url); if (e) return err(e, 400); hook = String(body.webhook_url); }
    const secret = hook ? newWebhookSecret() : null;
    const { data, error } = await db.from("shops").insert({ name, webhook_url: hook, webhook_secret_enc: secret ? await encrypt(secret) : null }).select("id,name").single();
    if (error) return err(error.code === "23505" ? "name_taken" : "create_failed", 409);
    await audit("shop_created", { actor, detail: { name, webhook: !!hook } });
    return json({ ok: true, shop: data, webhook_secret: secret }); // secret فقط همین یک‌بار نشان داده می‌شود
  }
  if (route === "POST /admin/shops/update") { // نام، فعال/غیرفعال، آدرس وب‌هوک، چرخش secret
    if (!mgr || st.role !== "owner" || st.shop_id) return forbid();
    const { data: sh } = await db.from("shops").select("id,name,is_active,webhook_url,webhook_secret_enc").eq("id", String(body.id)).maybeSingle();
    if (!sh) return err("not_found", 404);
    const patch: Record<string, any> = {};
    let secret: string | null = null;
    if (body.name !== undefined) { const n = String(body.name).trim().slice(0, 60); if (!n) return err("bad_request", 400); patch.name = n; }
    if (body.is_active !== undefined) { if (typeof body.is_active !== "boolean") return err("bad_request", 400); patch.is_active = body.is_active; }
    if (body.bot_username !== undefined) { // نام کاربری ربات این فروشگاه (نمایش در برنامه‌ها)؛ خالی = حذف
      if (body.bot_username === "" || body.bot_username === null) patch.bot_username = null;
      else if (botUsernameOk(body.bot_username)) patch.bot_username = cleanBotUsername(body.bot_username);
      else return err("bad_request", 400);
    }
    if (body.sales_mode !== undefined) { if (!SALES_MODES.includes(body.sales_mode)) return err("bad_request", 400); patch.sales_mode = body.sales_mode; }
    for (const k of ["forward_sms", "forward_body"]) if (body[k] !== undefined) { if (typeof body[k] !== "boolean") return err("bad_request", 400); patch[k] = body[k]; }
    if (body.webhook_url !== undefined) {
      if (!body.webhook_url) { patch.webhook_url = null; patch.webhook_secret_enc = null; } // خالی = حذف وب‌هوک
      else {
        const e = webhookUrlError(body.webhook_url); if (e) return err(e, 400);
        patch.webhook_url = String(body.webhook_url);
        if (!sh.webhook_secret_enc) { secret = newWebhookSecret(); patch.webhook_secret_enc = await encrypt(secret); }
      }
    }
    if (body.rotate_secret === true) {
      if (!("webhook_url" in patch ? patch.webhook_url : sh.webhook_url)) return err("no_webhook", 400);
      secret = newWebhookSecret(); patch.webhook_secret_enc = await encrypt(secret);
    }
    if (!Object.keys(patch).length) return err("bad_request", 400);
    const { error } = await db.from("shops").update(patch).eq("id", sh.id);
    if (error) return err(error.code === "23505" ? "name_taken" : "update_failed", 409);
    await audit("shop_updated", { actor, detail: { shop: sh.name, fields: Object.keys(patch).map((k) => (k === "webhook_secret_enc" ? "webhook_secret" : k)) } }); // مقدار secret هرگز ثبت نمی‌شود
    if (patch.sales_mode !== undefined) await refreshSales(sh.id);
    return json({ ok: true, webhook_secret: secret });
  }
  if (route === "POST /admin/shops/api-key") { // ساخت/چرخش یا ابطال کلید API فروشگاه (فقط مدیر کل؛ نیازمند تأیید مجدد هویت)
    if (!mgr || st.role !== "owner" || st.shop_id) return forbid();
    const { data: sh } = await db.from("shops").select("id,name").eq("id", String(body.id)).maybeSingle();
    if (!sh) return err("not_found", 404);
    if (body.action === "revoke") {
      await db.from("shops").update({ api_key_hash: null, api_key_prefix: null, api_key_created_at: null }).eq("id", sh.id);
      await audit("shop_api_key_revoked", { actor, detail: { shop: sh.name } });
      return json({ ok: true });
    }
    if (body.action !== "rotate") return err("bad_request", 400);
    const key = newShopApiKey();
    await db.from("shops").update({ api_key_hash: await sha256(key), api_key_prefix: key.slice(0, 10), api_key_created_at: nowIso() }).eq("id", sh.id);
    await audit("shop_api_key_rotated", { actor, detail: { shop: sh.name } }); // خود کلید هرگز ثبت نمی‌شود
    return json({ ok: true, api_key: key }); // فقط همین یک‌بار نشان داده می‌شود
  }
  if (route === "POST /admin/shops/delete") { // فقط فروشگاه «خالی»؛ در غیر این صورت غیرفعال کنید
    if (!mgr || st.role !== "owner" || st.shop_id) return forbid();
    const { data: sh } = await db.from("shops").select("id,name").eq("id", String(body.id)).maybeSingle();
    if (!sh) return err("not_found", 404);
    if (String(body.confirm_name ?? "") !== sh.name) return err("confirm_mismatch", 400);
    if (((await db.from("shops").select("id", { count: "exact", head: true })).count ?? 0) <= 1) return err("last_shop", 409);
    // staff/allowed_users با حذف فروشگاه shop_id=null می‌شوند که یعنی «همه‌ی فروشگاه‌ها»؛ پس باید خالی باشند (جلوگیری از ارتقای دسترسی)
    const used: Record<string, number> = {};
    for (const t of ["devices", "orders", "sms_messages", "staff", "allowed_users"]) {
      used[t] = (await db.from(t).select("*", { count: "exact", head: true }).eq("shop_id", sh.id)).count ?? 0;
    }
    if (Object.values(used).some((n) => n > 0)) return json({ ok: false, error: "shop_not_empty", used }, 409);
    await db.from("shops").delete().eq("id", sh.id);
    await audit("shop_deleted", { actor, detail: { name: sh.name } });
    return json({ ok: true });
  }
  if (route === "POST /admin/shops/test-webhook") { // یک رویداد «ping» امضاشده می‌فرستد (ذخیره نمی‌شود)
    if (!mgr) return forbid();
    if (st.shop_id && st.shop_id !== String(body.id)) return forbid();
    const { data: sh } = await db.from("shops").select("id,name,webhook_url,webhook_secret_enc").eq("id", String(body.id)).maybeSingle();
    if (!sh?.webhook_url) return err("no_webhook", 400);
    const r = await postWebhook(sh, "ping", "test", JSON.stringify({ id: 0, event: "ping", created_at: nowIso(), shop: sh.name }));
    await audit("webhook_test", { actor, detail: { shop: sh.name, ok: r.ok, status: r.status ?? null, error: r.error ?? null } });
    return json({ ok: true, delivered: r.ok, status: r.status ?? null, error: r.error ?? null });
  }

  if (route === "GET /admin/senders") {
    const { data } = await db.from("allowed_senders").select("sender,label").order("created_at");
    return json({ ok: true, items: data ?? [] });
  }
  if (route === "GET /admin/senders/candidates") { // فرستنده‌های دیده‌شده در گوشی‌ها/مودم‌ها که هنوز مجاز نشده‌اند
    const allowed = new Set((await getSenders()).map((s) => s.toUpperCase()));
    const { data } = await db.from("sender_candidates").select("sender,seen_count,last_seen").eq("dismissed", false).order("seen_count", { ascending: false }).limit(300);
    return json({ ok: true, items: (data ?? []).filter((c: any) => !allowed.has(c.sender)) });
  }
  if (route === "POST /admin/senders/bulk") { // «انتخاب همه»: افزودن چند فرستنده با هم
    if (!mgr) return forbid();
    const list = (Array.isArray(body.senders) ? body.senders : []).slice(0, 200);
    let added = 0, skipped = 0, limit_reached = false;
    for (const it of list) {
      const s = String(it?.sender ?? "").trim().toUpperCase();
      if (!s || s.length > 32) { skipped++; continue; }
      const { error } = await db.from("allowed_senders").insert({ sender: s, label: it?.label ? String(it.label).slice(0, 60) : null });
      if (!error) added++; else { skipped++; if (String(error.message).includes("max_senders")) { limit_reached = true; break; } }
    }
    if (added) await db.from("sender_candidates").update({ dismissed: true }).in("sender", list.map((i: any) => String(i?.sender ?? "").trim().toUpperCase()));
    await audit("senders_bulk_added", { actor, detail: { added, skipped, limit_reached } });
    return json({ ok: true, added, skipped, limit_reached });
  }
  if (route === "POST /admin/senders/dismiss") {
    if (!mgr) return forbid();
    await db.from("sender_candidates").update({ dismissed: true }).in("sender", (Array.isArray(body.senders) ? body.senders : []).map((s: any) => String(s).toUpperCase()));
    return json({ ok: true });
  }
  if (route === "POST /admin/senders") {
    if (!mgr) return forbid();
    const s = String(body.sender ?? "").trim().toUpperCase();
    if (!s || s.length > 32) return err("bad_request", 400);
    const label = body.label ? String(body.label).slice(0, 60) : null;
    const { error } = await db.from("allowed_senders").insert({ sender: s, label });
    if (error && error.code === "23505" && label) await db.from("allowed_senders").update({ label }).eq("sender", s); // ویرایش برچسب بانک
    else if (error) return err(error.message.includes("max_senders") ? "max_senders_reached" : "duplicate_or_error", 409);
    await audit("sender_added", { actor, detail: { sender: s, label } });
    return json({ ok: true });
  }
  if (route === "POST /admin/senders/delete") {
    if (!mgr) return forbid();
    const s = String(body.sender ?? "").trim().toUpperCase();
    await db.from("allowed_senders").delete().eq("sender", s);
    await audit("sender_removed", { actor, detail: { sender: s } });
    return json({ ok: true });
  }

  if (route === "GET /admin/audit") {
    if (!mgr || st.shop_id) return forbid(); // لاگ ممیزی فقط برای مدیر کل
    const { data } = await db.from("audit_log").select("id,type,actor,device_id,sms_id,order_id,detail,created_at")
      .order("id", { ascending: false }).range(off, off + limit);
    return json({ ok: true, ...page(data) });
  }

  if (route === "POST /admin/device") {
    if (!mgr) return forbid();
    const { data: d } = await sc(db.from("devices").select("id,revoked_at").eq("id", String(body.id))).maybeSingle();
    if (!d) return err("not_found", 404);
    if (body.action === "rename") {
      const nm = String(body.name ?? "").trim().slice(0, 60);
      if (!nm) return err("bad_request", 400);
      await db.from("devices").update({ name: nm }).eq("id", d.id);
      await audit("device_renamed", { actor, device_id: d.id, detail: { name: nm } });
      return json({ ok: true });
    }
    const patches: Record<string, any> = {
      disable: { is_active: false }, enable: { is_active: true }, revoke: { is_active: false, revoked_at: nowIso() },
      set_backup: { is_backup: true }, unset_backup: { is_backup: false },
    };
    const patch = patches[String(body.action)];
    if (!patch) return err("bad_request", 400);
    if (body.action === "enable" && d.revoked_at) return err("device_revoked", 409);
    await db.from("devices").update(patch).eq("id", d.id);
    await audit(`device_${body.action}`, { actor, device_id: d.id });
    return json({ ok: true });
  }

  if (route === "POST /admin/review") {
    if (!mgr) return forbid();
    const { data: s } = await sc(db.from("sms_messages").select("id,shop_id,status").eq("id", String(body.sms_id))).maybeSingle();
    if (!s) return err("not_found", 404);
    if (["confirmed", "duplicate"].includes(s.status)) return err("already_final", 409);
    if (body.action === "reject") {
      await db.from("sms_messages").update({ status: "rejected", match_result: "manual_reject", processed_at: nowIso() }).eq("id", s.id);
      await audit("manual_reject", { actor, sms_id: s.id });
      return json({ ok: true });
    }
    if (body.action === "confirm") {
      const { data: o } = await db.from("orders").select("id,shop_id").eq("id", String(body.order_id)).maybeSingle();
      if (!o || o.shop_id !== s.shop_id) return err("order_not_found", 404);
      const { data: ok, error } = await db.rpc("confirm_order", { p_order: o.id, p_sms: s.id });
      if (error || !ok) return err("order_not_pending", 409);
      await db.from("sms_messages").update({ status: "confirmed", match_result: "manual", order_id: o.id, processed_at: nowIso() }).eq("id", s.id);
      await audit("manual_confirm", { actor, sms_id: s.id, order_id: o.id });
      await emitOrderEvent(o.id, "order.confirmed");
      return json({ ok: true });
    }
    return err("bad_request", 400);
  }

  if (route === "POST /admin/raw") { // متن خام فقط برای نقش‌های مجاز و با ثبت در ممیزی
    if (!mgr) return forbid();
    const { data: s } = await sc(db.from("sms_messages").select("id,body_enc").eq("id", String(body.sms_id))).maybeSingle();
    if (!s) return err("not_found", 404);
    await audit("raw_viewed", { actor, sms_id: s.id });
    return json({ ok: true, body: await decrypt(s.body_enc) });
  }

  if (route === "POST /admin/newcode") {
    if (!mgr) return forbid();
    let q = db.from("shops").select("id,name,is_active");
    q = st.shop_id ? q.eq("id", st.shop_id) : body.shop_id ? q.eq("id", String(body.shop_id)) : q;
    const { data: shop } = await q.order("created_at").limit(1).maybeSingle();
    if (!shop) return err("shop_not_found", 404);
    if (shop.is_active === false) return err("shop_inactive", 409);
    const { code, row } = await newPairCode(shop.id, actor);
    await db.from("pairing_codes").insert(row);
    await audit("pair_code_created", { actor, detail: { shop: shop.name } });
    const base = url.origin + url.pathname.split("/admin")[0]; // آدرس همین سرویس برای QR
    return json({ ok: true, code, shop: shop.name, expires_in: 600, pair_uri: `kingsms://pair?server=${encodeURIComponent(base)}&code=${code}` });
  }
  if (route === "GET /admin/settings") {
    const { data } = await db.from("settings").select("key,value,updated_by,updated_at");
    return json({ ok: true, items: data });
  }
  if (route === "POST /admin/settings") { // تنظیمات حساس: فقط مدیر کل، با ثبت مقدار قبلی/جدید
    if (st.role !== "owner") return forbid();
    const k = String(body.key);
    const rules = settingRules();
    if (!rules[k]?.(body.value)) return err("bad_request", 400);
    const old = await getSetting<unknown>(k, null);
    const val = k === "sender_patterns" ? Object.fromEntries(Object.entries(body.value).map(([a, b]) => [a.trim().toUpperCase(), b])) : body.value;
    await db.from("settings").upsert({ key: k, value: val, updated_by: actor, updated_at: nowIso() });
    await audit("setting_changed", { actor, detail: { key: k, old, new: val } });
    return json({ ok: true });
  }

  if (route === "POST /admin/parser-test") { // تست پارسر روی نمونه پیامک؛ هیچ‌چیز ذخیره نمی‌شود
    if (!mgr) return forbid();
    const text = String(body.text ?? "").slice(0, 2000);
    let rules = body.rules;
    if (rules !== undefined && rules !== null) {
      const e = validateRules(rules);
      if (e) return err("invalid_rules", 400, e);
    } else rules = (await getSetting<Record<string, any>>("sender_patterns", {}))[String(body.sender ?? "").trim().toUpperCase()];
    return json({ ok: true, parsed: parseSms(text, rules), used_custom_rules: Object.keys(rules ?? {}).length > 0 });
  }

  if (route === "POST /admin/orders") {
    if (!mgr) return forbid();
    const amount = Number(body.amount);
    if (!Number.isInteger(amount) || amount <= 0) return err("bad_request", 400);
    if (body.card_last4 && !/^\d{4}$/.test(String(body.card_last4))) return err("bad_request", 400);
    let q = db.from("shops").select("id,is_active");
    q = st.shop_id ? q.eq("id", st.shop_id) : body.shop_id ? q.eq("id", String(body.shop_id)) : q;
    const { data: shop } = await q.order("created_at").limit(1).maybeSingle();
    if (!shop) return err("shop_not_found", 404);
    if (shop.is_active === false) return err("shop_inactive", 409);
    const ttl = Number(body.ttl_minutes) || (await getSetting("order_ttl_minutes", 30));
    const c = await createOrder({ shopId: shop.id, base: amount, ref: body.ref ? String(body.ref).slice(0, 64) : null, card: body.card_last4 ?? null, ttlMin: ttl, unique: body.unique_amount === false ? false : undefined });
    if (!c.ok) return err(c.error === "no_free_amount" ? "no_free_amount" : "create_failed", 409);
    if (!c.duplicate) await audit("order_created", { actor, order_id: c.order.id });
    return json({ ok: true, order: createdOut(c), ...(c.duplicate ? { duplicate: true } : {}) });
  }
  if (route === "POST /admin/orders/cancel") {
    if (!mgr) return forbid();
    const { data } = await sc(db.from("orders").update({ status: "cancelled" }).eq("id", String(body.order_id)).eq("status", "pending").select("id")).maybeSingle();
    if (data) { await audit("order_cancelled", { actor, order_id: data.id }); await emitOrderEvent(data.id, "order.cancelled"); }
    return json({ ok: !!data });
  }

  if (route === "GET /admin/reports/devices") { // عملکرد دستگاه‌ها / مودم
    const f = parseTs(qp("from")), t = parseTs(qp("to"));
    if (f === undefined || t === undefined) return err("bad_request", 400);
    const since = f ?? dayStart();
    let sq = sc(db.from("sms_messages").select("device_id,status,received_at,server_received_at,processed_at").gte("created_at", since));
    if (t) sq = sq.lt("created_at", t);
    const [{ data: devs }, { data: sms }] = await Promise.all([
      sc(db.from("devices").select("id,short_id,name,platform,is_active,last_seen_at,queue_size,modem_status,signal,last_error,heartbeat_interval_sec,modem_info")),
      sq.limit(5000),
    ]);
    const items = (devs ?? []).map((d: any) => {
      const mine = (sms ?? []).filter((x: any) => x.device_id === d.id);
      const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
      const er = errorRate(mine); // همان تعریف هشدار نرخ خطا
      return {
        ...d, online: online(d), sms_count: mine.length,
        confirmed: mine.filter((x: any) => x.status === "confirmed").length,
        needs_review: mine.filter((x: any) => x.status === "needs_review").length,
        error_rate: er.rate,
        avg_delivery_sec: avg(mine.map((x: any) => (+new Date(x.server_received_at) - +new Date(x.received_at)) / 1000)),
        avg_processing_ms: avg(mine.filter((x: any) => x.processed_at).map((x: any) => +new Date(x.processed_at) - +new Date(x.server_received_at))),
      };
    });
    return json({ ok: true, since, to: t, items });
  }

  if (route === "GET /admin/reports/exceptions") { // استثناها: لغوشده، منقضی، واریز اضافه، کارت نامنطبق
    const ef = parseTs(qp("from")), et = parseTs(qp("to"));
    if (ef === undefined || et === undefined) return err("bad_request", 400);
    const since = ef ?? dayStart(), CATS = ["order_cancelled", "order_expired", "overpaid", "card_mismatch"];
    let q = sc(db.from("sms_messages").select("id,short_id,order_id,device_id,sender,parsed_amount,parsed_card_last4,status,match_result,received_at")
      .in("match_result", CATS).gte("created_at", since).order("received_at", { ascending: false }).limit(1000));
    if (et) q = q.lte("created_at", et);
    const { data: rows } = await q;
    const oids = [...new Set((rows ?? []).map((x: any) => x.order_id).filter(Boolean))];
    const { data: ords } = oids.length ? await db.from("orders").select("id,short_id,ref,expected_amount,status").in("id", oids) : { data: [] as any[] };
    const om = Object.fromEntries((ords ?? []).map((o: any) => [o.id, o]));
    const counts: Record<string, number> = Object.fromEntries(CATS.map((c) => [c, 0])), items: Record<string, any[]> = Object.fromEntries(CATS.map((c) => [c, []]));
    for (const r of rows ?? []) {
      counts[r.match_result]++;
      const o = om[r.order_id] ?? null;
      if (items[r.match_result].length < 100) {
        items[r.match_result].push({ ...r, order: o ? { short_id: o.short_id, ref: o.ref, amount: Number(o.expected_amount), status: o.status } : null,
          surplus: r.match_result === "overpaid" && o ? Number(r.parsed_amount) - Number(o.expected_amount) : null });
      }
    }
    return json({ ok: true, since, counts, items });
  }

  if (route === "GET /admin/reports/confirmations") { // گزارش تأیید پرداخت (فقط نتیجه معتبر سرور)
    const cf = parseTs(qp("from")), ct = parseTs(qp("to"));
    if (cf === undefined || ct === undefined) return err("bad_request", 400);
    let cq = sc(db.from("sms_messages").select("id,short_id,order_id,device_id,sender,parsed_amount,parsed_card_last4,match_result,received_at,processed_at").eq("status", "confirmed"));
    if (cf) cq = cq.gte("processed_at", cf);
    if (ct) cq = cq.lt("processed_at", ct);
    const { data: sms } = await cq.order("processed_at", { ascending: false }).limit(limit);
    const oids = [...new Set((sms ?? []).map((x: any) => x.order_id).filter(Boolean))];
    const dids = [...new Set((sms ?? []).map((x: any) => x.device_id).filter(Boolean))];
    const [{ data: ords }, { data: devs }] = await Promise.all([
      oids.length ? db.from("orders").select("id,short_id,ref").in("id", oids) : Promise.resolve({ data: [] as any[] }),
      dids.length ? db.from("devices").select("id,name").in("id", dids) : Promise.resolve({ data: [] as any[] }),
    ]);
    const om = Object.fromEntries((ords ?? []).map((o: any) => [o.id, o])), dm = Object.fromEntries((devs ?? []).map((d: any) => [d.id, d.name]));
    return json({ ok: true, items: (sms ?? []).map((x: any) => ({ ...x, order: om[x.order_id] ?? null, device: dm[x.device_id] ?? null })) });
  }

  if (route === "GET /admin/events") { // زنجیره رویدادهای یک پیامک از دریافت تا نتیجه نهایی
    if (!mgr) return forbid();
    const id = qp("sms_id");
    if (!id) return err("bad_request", 400);
    const { data: s } = await sc(db.from("sms_messages").select("id").eq("id", id)).maybeSingle();
    if (!s) return err("not_found", 404);
    const { data } = await db.from("audit_log").select("id,type,actor,device_id,order_id,detail,created_at").eq("sms_id", id).order("id");
    return json({ ok: true, items: data });
  }

  if (route === "GET /admin/staff") {
    if (st.role !== "owner") return forbid();
    const [{ data: rows }, { data: us }] = await Promise.all([
      db.from("staff").select("user_id,role,shop_id,created_at"), db.auth.admin.listUsers({ perPage: 200 }),
    ]);
    const em = Object.fromEntries((us?.users ?? []).map((u: any) => [u.id, u.email]));
    return json({ ok: true, items: (rows ?? []).map((r: any) => ({ ...r, email: em[r.user_id] ?? null })) });
  }
  if (route === "POST /admin/staff") {
    if (st.role !== "owner") return forbid();
    const email = String(body.email ?? "").trim().toLowerCase(), pw = String(body.password ?? "");
    if (!/^\S+@\S+\.\S+$/.test(email) || pw.length < 10 || !["owner", "shop_admin", "operator", "viewer"].includes(body.role)) return err("bad_request", 400);
    const { data: u, error } = await db.auth.admin.createUser({ email, password: pw, email_confirm: true });
    if (error || !u.user) return err("create_failed", 409, error?.message);
    await db.from("staff").insert({ user_id: u.user.id, role: body.role, shop_id: body.shop_id ?? null });
    await audit("staff_created", { actor, detail: { email, role: body.role } });
    return json({ ok: true });
  }
  if (route === "POST /admin/staff/delete") {
    if (st.role !== "owner") return forbid();
    if (body.user_id === st.id) return err("cannot_delete_self", 409);
    await db.auth.admin.deleteUser(String(body.user_id));
    await audit("staff_deleted", { actor, detail: { user_id: body.user_id } });
    return json({ ok: true });
  }
  return err("not_found", 404);
}

// ---------------------------------------------------------------------
// Router اصلی
// ---------------------------------------------------------------------
Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const path = (url.pathname.split("/king-sms-server")[1] ?? "/").replace(/\/+$/, "") || "/";

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (path.startsWith("/admin")) {
      if (await hitDb(`adm:${clientIp(req)}`, 60, 300)) return withCors(err("rate_limited", 429));
      return withCors(await handleAdmin(req, path, url));
    }

    if (path === "/telegram" && req.method === "POST") {
      if (!(await safeEqual(req.headers.get("x-telegram-bot-api-secret-token") ?? "", env("TELEGRAM_WEBHOOK_SECRET")))) {
        return err("unauthorized", 401);
      }
      if (!botReady) { await bot.init(); botReady = true; }
      return tgHandler(req); // تلگرام باید سریع 200 بگیرد؛ همه دستورات سبک‌اند
    }
    if (path === "/verify" && req.method === "GET") return withCors(await handleVerify(url, req));
    if (path === "/pair" && req.method === "POST") {
      if (await pairLimited(clientIp(req))) return err("rate_limited", 429); // مقابله با حدس کد جفت‌سازی
      return handlePair(req);
    }
    if (path === "/cron" && req.method === "POST") return handleCron(req);
    if (path.startsWith("/orders")) {
      if (await hitDb(`ord:${clientIp(req)}`, 60, 600)) return err("rate_limited", 429);
      return handleOrders(req, path, url);
    }

    if (["/config", "/heartbeat", "/sms", "/rotate", "/senders/suggest", "/report", "/receipts", "/receipts/decide", "/selftest", "/subscription"].includes(path)) {
      if (await hitDb(`dev:${clientIp(req)}`, 60, 600)) return err("rate_limited", 429);
      const dev = await authDevice(req);
      if (!dev) return err("unauthorized", 401);
      const tstate: TokenState = tokenState(dev.token_issued_at ?? dev.registered_at, Date.now(), await getSetting("device_token_max_age_days", 0));
      if (tstate === "dead" || (tstate === "grace" && path !== "/rotate")) return err("token_expired", 401); // فقط /rotate در مهلت؛ وگرنه جفت‌سازی دوباره
      dev.token_rotate_due = tstate === "due" || tstate === "grace";
      if (path === "/config" && req.method === "GET") {
        const min = await getSetting<string>("min_client_version", "0");
        return json({
          ok: true, server_version: SERVER_VERSION, allowed_senders: await getSenders(),
          min_client_version: min, update_required: versionLt(dev.app_version, min), token_rotate_due: !!dev.token_rotate_due,
        });
      }
      if (path === "/subscription" && req.method === "GET") return json({ ok: true, subscription: await getSetting<unknown>("subscription", null) });
      if (path === "/report" && req.method === "GET") return handleReport(url, dev);
      if (req.method === "POST") {
        if (path === "/heartbeat") return handleHeartbeat(req, dev);
        if (path === "/sms") return handleSms(req, dev);
        if (path === "/rotate") return handleRotate(dev);
        if (path === "/selftest") { // مسیر کامل گوشی تا سرور و رمزنگاری؛ چیزی ثبت نمی‌شود
          const b = await req.json().catch(() => null);
          const sample = String(b?.body ?? "").slice(0, 200);
          return json({ ok: !!sample && (await decrypt(await encrypt(sample))) === sample });
        }
        if (path === "/receipts" || path === "/receipts/decide") return handleReceipts(path, req, dev);
        if (path === "/senders/suggest") return handleSuggest(req, dev);
      }
    }
    return err("not_found", 404);
  } catch (e) {
    console.error("server_error", String((e as Error)?.message ?? e)); // بدون چاپ بدنه/توکن
    return withCors(err("internal_error", 500));
  }
});
