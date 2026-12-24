// «پاسخ خودکار» برای ربات فروش: متن آماده‌ی فارسی برای هر نتیجه که در وب‌هوک (reply_text) می‌آید و ربات خودش به مشتری می‌فرستد.
// سرور خودش پیامکی به مشتری نمی‌فرستد (شماره‌ی پرداخت‌کننده در پیامک بانکی نیست و ارسال خودکار پیامک سطح سوءاستفاده می‌سازد).
export const REPLY_KEYS = ["confirmed", "needs_review", "unmatched", "card_mismatch", "ambiguous", "overpaid", "failed"] as const;
export type ReplyKey = (typeof REPLY_KEYS)[number];
export const DEFAULT_REPLIES: Record<ReplyKey, string> = {
  confirmed: "✅ پرداخت شما به مبلغ {amount} با موفقیت تأیید شد{order}. ممنون از خرید شما 🙏",
  needs_review: "⏳ پرداخت {amount} شما دریافت شد و در حال بررسی است؛ به‌محض تأیید به شما اطلاع می‌دهیم.",
  unmatched: "پرداخت {amount} دریافت شد اما به سفارشی وصل نشد. لطفاً شماره سفارش و ۴ رقم آخر کارت را بفرستید.",
  card_mismatch: "کارت پرداخت‌کننده با کارت ثبت‌شده در سفارش یکی نیست. لطفاً ۴ رقم آخر کارتی که با آن پرداخت کرده‌اید را بفرستید.",
  ambiguous: "چند سفارش هم‌مبلغ داریم؛ لطفاً شماره سفارش خود را بفرستید تا پرداخت {amount} را تأیید کنیم.",
  overpaid: "مبلغ پرداختی ({amount}) بیشتر از مبلغ سفارش است؛ پشتیبانی برای تعیین‌تکلیف با شما تماس می‌گیرد.",
  failed: "پرداخت {amount} هنوز قابل تأیید نیست. لطفاً تصویر رسید را برای پشتیبانی بفرستید.",
};
const PH = ["amount", "order", "time"];
/** قالب سفارشی: فقط {amount} {order} {time}؛ هر کلید ≤۳۰۰ نویسه. */
export function cleanReplies(raw: unknown): Partial<Record<ReplyKey, string>> {
  const out: Partial<Record<ReplyKey, string>> = {}; if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const k of REPLY_KEYS) {
    const v = (raw as Record<string, unknown>)[k]; if (typeof v !== "string" || !v.trim()) continue;
    const t = v.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 300);
    if ([...t.matchAll(/\{([^{}]*)\}/g)].every((m) => PH.includes(m[1]))) out[k] = t;
  }
  return out;
}
export const repliesError = (raw: unknown): string | null => {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return "invalid_replies";
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(REPLY_KEYS as readonly string[]).includes(k)) return "unknown_reply_key";
    if (typeof v !== "string" || v.length > 300) return "reply_too_long";
    if ([...v.matchAll(/\{([^{}]*)\}/g)].some((m) => !PH.includes(m[1]))) return "unknown_placeholder";
  }
  return null;
};
/** کلید پاسخ مناسب برای نتیجه‌ی پردازش یک پیامک (null = پاسخی لازم نیست: برداشت، رمز، تکراری…). */
export function replyKeyFor(r: { status: string; match_result?: string | null; direction?: string | null }): ReplyKey | null {
  if (r.direction && r.direction !== "credit") return null;
  if (r.status === "confirmed") return "confirmed";
  if (r.status === "duplicate" || r.status === "recorded") return null;
  if (r.status === "rejected" || r.status === "error") return "failed";
  switch (r.match_result) { case "card_mismatch": return "card_mismatch"; case "ambiguous_orders": return "ambiguous"; case "overpaid": return "overpaid"; case "unmatched": return "unmatched"; }
  return r.status === "needs_review" ? "needs_review" : null;
}
export function renderReply(key: ReplyKey, v: { amount?: number | null; order?: string | null; at?: Date }, custom?: unknown): string {
  const tpl = cleanReplies(custom)[key] ?? DEFAULT_REPLIES[key];
  const fa = (n: number) => Number(n).toLocaleString("fa-IR");
  return tpl.replace(/\{(amount|order|time)\}/g, (_m, k: string) => k === "amount" ? (v.amount ? `${fa(v.amount)} ریال` : "") : k === "order" ? (v.order ? ` (سفارش ${v.order})` : "") : (v.at ?? new Date()).toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" })).replace(/\s{2,}/g, " ").trim();
}
