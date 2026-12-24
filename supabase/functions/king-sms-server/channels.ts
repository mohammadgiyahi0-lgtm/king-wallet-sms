// کانال‌های خروجی (Slack، Bark، وب‌هوک عمومی)، قالب پیام و فیلتر — ماژول خالص و قابل‌تست.
// اصل امنیتی: پیش‌فرض قالب «بدون متن پیامک» است؛ فقط اگر مدیر {{body}} را بنویسد، متن (با کارت ماسک‌شده و بدون رمز یک‌بارمصرف) می‌رود.
import { webhookUrlError } from "./webhook.ts";

export const CHANNEL_KINDS = ["slack", "bark", "webhook"] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];
export const DEFAULT_TEMPLATE = "{{status}} {{amount}} از {{sender}} · {{time}}{{sim}}";
export const PLACEHOLDERS = ["sender", "amount", "card", "time", "date", "body", "device", "sim", "status", "result", "id", "order", "bank", "direction", "balance", "shop"] as const;

export const STATUS_FA: Record<string, string> = {
  confirmed: "✅ تأیید شد", needs_review: "⚠️ نیازمند بررسی", recorded: "📝 ثبت شد", rejected: "❌ رد شد", duplicate: "🔁 تکراری", received: "📥 دریافت شد", error: "🚨 خطا",
};
export const RESULT_FA: Record<string, string> = {
  matched: "تطبیق خودکار", manual: "تأیید دستی", unmatched: "سفارش مطابق یافت نشد", ambiguous_orders: "چند سفارش هم‌مبلغ", card_mismatch: "کارت نامنطبق",
  suspicious: "مشکوک/جعلی", trust_review: "مشتری پرخطر", trust_limit: "بالاتر از سقف هوشمند مشتری", overpaid: "واریز اضافه", amount_over_limit: "بالاتر از سقف خودکار",
};
export const STATUSES = Object.keys(STATUS_FA);

export type Ctx = { sender: string; body: string; amount: number | null; card: string; at: Date; device: string; sim: number | null; status: string; result: string | null; id: string; order: string; bank?: string | null; direction?: string | null; balance?: number | null; shop?: string | null };

/** خطای قالب (یا null): طول و فقط جانگهدارهای شناخته‌شده. */
export function templateError(tpl: unknown): string | null {
  if (tpl === null || tpl === undefined || tpl === "") return null;
  if (typeof tpl !== "string" || tpl.length > 500) return "template_too_long";
  for (const m of tpl.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)) if (!(PLACEHOLDERS as readonly string[]).includes(m[1])) return "unknown_placeholder";
  if (/\{\{[^}]*$/.test(tpl.replace(/\{\{\s*[^{}]*?\s*\}\}/g, ""))) return "bad_placeholder";
  return null;
}

const fmtTime = (d: Date) => d.toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });
const fmtDate = (d: Date) => d.toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" });

export function renderTemplate(tpl: string | null | undefined, c: Ctx): string {
  const v: Record<string, string> = {
    sender: c.sender, amount: c.amount ? `${Number(c.amount).toLocaleString("en-US")} ریال` : "—", card: c.card ? `…${c.card}` : "",
    time: fmtTime(c.at), date: fmtDate(c.at), body: c.body, device: c.device, sim: c.sim ? ` · 📶 سیم ${c.sim}` : "",
    status: STATUS_FA[c.status] ?? c.status, result: c.result ? (RESULT_FA[c.result] ?? c.result) : "", id: c.id, order: c.order,
    bank: c.bank ?? "", direction: c.direction === "credit" ? "واریز" : c.direction === "debit" ? "برداشت" : "", balance: c.balance != null ? `${Number(c.balance).toLocaleString("en-US")} ریال` : "", shop: c.shop ?? "",
  };
  return (tpl || DEFAULT_TEMPLATE).replace(/\{\{\s*([^{}]*?)\s*\}\}/g, (_m, k: string) => v[k] ?? "").trim().slice(0, 1500);
}

// ---------------- فیلترها ----------------
export type Filters = { senders?: string[]; statuses?: string[]; include?: string[]; exclude?: string[]; sims?: number[]; min_amount?: number; hours?: { from: number; to: number } };
const strs = (a: unknown, n = 20, max = 40, up = false) => (Array.isArray(a) ? a : []).map((x) => String(x ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, max)).filter(Boolean).map((x) => (up ? x.toUpperCase() : x)).slice(0, n);

export function cleanFilters(raw: unknown): Filters {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, f: Filters = {};
  const senders = strs(r.senders, 20, 32, true); if (senders.length) f.senders = senders;
  const st = strs(r.statuses).filter((s) => STATUSES.includes(s)); if (st.length) f.statuses = st;
  const inc = strs(r.include); if (inc.length) f.include = inc;
  const exc = strs(r.exclude); if (exc.length) f.exclude = exc;
  const sims = (Array.isArray(r.sims) ? r.sims : []).map(Number).filter((n) => n === 1 || n === 2); if (sims.length) f.sims = [...new Set(sims)];
  const ma = Number(r.min_amount); if (Number.isFinite(ma) && ma > 0) f.min_amount = Math.min(ma, 1e12);
  const h = r.hours as { from?: unknown; to?: unknown } | undefined;
  if (h && Number.isInteger(Number(h.from)) && Number.isInteger(Number(h.to)) && Number(h.from) >= 0 && Number(h.from) <= 23 && Number(h.to) >= 0 && Number(h.to) <= 23 && Number(h.from) !== Number(h.to)) f.hours = { from: Number(h.from), to: Number(h.to) };
  return f;
}

export function matchChannel(raw: unknown, c: Ctx): boolean {
  const f = cleanFilters(raw), body = c.body.toLowerCase();
  if (f.senders && !f.senders.includes(c.sender.toUpperCase())) return false;
  if (f.statuses && !f.statuses.includes(c.status)) return false;
  if (f.sims && (c.sim === null || !f.sims.includes(c.sim))) return false;
  if (f.min_amount && !(Number(c.amount ?? 0) >= f.min_amount)) return false;
  if (f.include && !f.include.some((k) => body.includes(k.toLowerCase()))) return false;
  if (f.exclude && f.exclude.some((k) => body.includes(k.toLowerCase()))) return false;
  if (f.hours) { // ساعت تهران؛ بازه‌ی شبانه (مثلاً ۲۲ تا ۶) پشتیبانی می‌شود
    const h = Number(c.at.toLocaleString("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hour12: false })) % 24;
    const ok = f.hours.from < f.hours.to ? h >= f.hours.from && h < f.hours.to : h >= f.hours.from || h < f.hours.to;
    if (!ok) return false;
  }
  return true;
}

// ---------------- آدرس و درخواست ----------------
export function channelUrlError(kind: unknown, raw: unknown): string | null {
  if (!(CHANNEL_KINDS as readonly unknown[]).includes(kind)) return "invalid_kind";
  const bad = webhookUrlError(raw); if (bad) return bad;
  if (kind === "slack") { const u = new URL(String(raw)); if (u.hostname !== "hooks.slack.com" || !u.pathname.startsWith("/services/")) return "slack_url_required"; }
  return null;
}
export const hostOf = (raw: string) => { try { return new URL(raw).hostname; } catch { return ""; } };

/** بدنه‌ی درخواست هر کانال. وب‌هوک عمومی فقط فراداده‌ی بدون متن پیامک می‌گیرد؛ متن همان رندر قالب است. */
export function buildChannelRequest(kind: ChannelKind, url: string, text: string, meta: Record<string, unknown>) {
  const json = (o: unknown) => ({ method: "POST", headers: { "content-type": "application/json", "user-agent": "KingSMS-Channel/1" }, body: JSON.stringify(o) });
  if (kind === "slack") return { url, init: json({ text }) };
  if (kind === "bark") return { url, init: json({ title: "KING SMS", body: text, group: "king-sms" }) };
  return { url, init: json({ event: "sms.received", text, ...meta }) };
}
