// ساخت پیام «فید بانک» برای ربات تلگرام (ماژول خالص و قابل‌تست)
// ● هر پیامی که فرستنده‌ی انتخاب‌شده می‌فرستد (واریز، برداشت، مانده، …) به ربات فوروارد می‌شود.
// ● شماره کارت کامل ماسک می‌شود. پیام‌های رمز یکبارمصرف/CVV2 پیش‌فرض بدون متن ارسال می‌شوند.

const esc = (s: unknown) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
const money = (n: number) => `${Number(n).toLocaleString("en-US")} ریال`;
const Z = "[\\s\\u200c]*"; // فاصله و نیم‌فاصله
export const OTP_RE = new RegExp(
  `(رمز${Z}(یک${Z}بار${Z}مصرف|پویا|دوم|اینترنتی)|کد${Z}(تایید|تأیید|فعال${Z}سازی|ورود|امنیتی|احراز)|\\botp\\b|\\bcvv2?\\b|verification${Z}code|one${Z}time${Z}password)`, "i");
export const isOtp = (t: string) => OTP_RE.test(t);

/** شماره کارت ۱۶رقمی (با/بدون فاصله و خط) و هر رشته‌ی ≥۱۲رقمی را به «••••-••••-••••-1234» تبدیل می‌کند. */
export function maskCards(t: string) {
  const m = (s: string) => `••••-••••-••••-${s.replace(/\D/g, "").slice(-4)}`;
  return t.replace(/\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}\b/g, m).replace(/\b\d{12,}\b/g, m);
}

const STATUS: Record<string, string> = {
  confirmed: "✅ تأیید خودکار پرداخت", needs_review: "⚠️ نیازمند بررسی", recorded: "📝 ثبت شد (واریز نیست)",
  rejected: "❌ رد شد", duplicate: "🔁 تکراری", received: "📥 دریافت شد",
};
const REASON: Record<string, string> = {
  unmatched: "سفارش مطابق یافت نشد", ambiguous_orders: "چند سفارش هم‌مبلغ", card_mismatch: "کارت نامنطبق", suspicious: "🚨 مشکوک/جعلی", card_unverifiable: "کارت پیامک قابل‌تشخیص نیست",
  balance_check_failed: "کنترل مانده ناموفق", order_cancelled: "سفارش لغوشده", order_expired: "سفارش منقضی", possible_duplicate_payment: "احتمال پرداخت تکراری",
  order_not_pending: "سفارش دیگر در انتظار نیست", unparsed: "پیامک قابل‌تفسیر نیست", amount_over_limit: "مبلغ بالاتر از سقف تأیید خودکار", trust_review: "مشتری پرخطر (امتیاز اعتماد پایین)", trust_limit: "بالاتر از سقف هوشمند این مشتری", overpaid: "واریز بیشتر از مبلغ سفارش (واریز اضافه)",
};

export const DEFAULT_BRAND = "👑 کینگ ولت پیامک";
const faMoney = (n: number) => `${Number(n).toLocaleString("fa-IR")} ریال`;
const jalali = (d: Date) => d.toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" });
const DIR: Record<string, string> = { credit: "واریز", debit: "برداشت" };

export type FeedIn = {
  sender: string; body: string; at: Date; source?: string; status: string; result?: string | null; amount?: number | null; shortId: string; showOtp?: boolean; hideBody?: boolean; sim?: number | null;
  brand?: string | null; bank?: string | null; direction?: string | null; card?: string | null; balance?: number | null; order?: string | null; shop?: string | null; device?: string | null;
};
/** پیام فید ربات: عنوان برند، بانک، وضعیت، مبلغ و نوع، کارت، موجودی (فقط اگر balance داده شود)، تاریخ شمسی و ساعت، سفارش/فروشگاه، گوشی/سیم، متن (ماسک‌شده) و کد پیگیری. */
export function buildFeed(f: FeedIn) {
  const time = f.at.toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });
  const srcIcon = f.source === "modem" ? " 📡" : f.source === "manual" ? " ✍️" : "";
  const otp = isOtp(f.body) && !f.showOtp;
  const shown = otp ? "🔒 این پیام حاوی رمز/کد امنیتی بود؛ متن آن به‌دلیل امنیت ارسال نشد." : maskCards(f.body).slice(0, 1500);
  const review = f.status === "needs_review";
  const L: string[] = [];
  if (f.brand) L.push(`<b>${esc(f.brand)}</b>`, "━━━━━━━━━━━━━━");
  L.push(`🏦 <b>${esc(f.bank ?? f.sender)}</b>${f.bank ? ` <code>${esc(f.sender)}</code>` : ""}${srcIcon}`);
  L.push(`${STATUS[f.status] ?? f.status}${review && f.result ? ` — ${REASON[f.result] ?? esc(f.result)}` : ""}`);
  if (f.amount) L.push(`${f.direction === "debit" ? "💸" : "💰"} ${DIR[f.direction ?? ""] ?? "مبلغ"} ${faMoney(f.amount)}`);
  if (f.card) L.push(`💳 کارت …${esc(f.card)}`);
  if (f.balance !== null && f.balance !== undefined) L.push(`📊 موجودی: ${faMoney(f.balance)}`);
  L.push(`📅 ${jalali(f.at)} · ⏰ ${time}`);
  const os = [f.order ? `🧾 سفارش ${esc(f.order)}` : "", f.shop ? `🏪 ${esc(f.shop)}` : ""].filter(Boolean).join(" · "); if (os) L.push(os);
  const dv = [f.device ? `📱 ${esc(f.device)}` : "", f.sim ? `📶 سیم ${f.sim}` : ""].filter(Boolean).join(" · "); if (dv) L.push(dv);
  if (!f.hideBody) L.push(otp ? esc(shown) : `<pre>${esc(shown)}</pre>`);
  L.push(`🆔 <code>${f.shortId}</code>`);
  const markup = review && !f.hideBody ? { inline_keyboard: [[{ text: "✅ تأیید با سفارش…", callback_data: `pk:${f.shortId}` }, { text: "❌ رد", callback_data: `rj:${f.shortId}` }]] } : undefined;
  return { text: L.join("\n"), markup };
}
