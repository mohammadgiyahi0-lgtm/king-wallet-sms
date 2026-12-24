// تشخیص پیامک بانکی مشکوک/جعلی (ماژول خالص). پیامک واریز واقعی بانک لینک، درخواست رمز یا تهدید ندارد.
// نتیجه‌ی «مشکوک» هرگز خودکار تأیید نمی‌شود و برای بررسی دستی می‌رود (match_result = suspicious).
export const SUSPICIOUS_REASONS = ["contains_link", "asks_secret", "scam_words", "hidden_chars"] as const;
export type SuspiciousReason = (typeof SUSPICIOUS_REASONS)[number];

export const REASON_FA: Record<SuspiciousReason, string> = {
  contains_link: "لینک یا آدرس وب دارد", asks_secret: "رمز/کد امنیتی می‌خواهد", scam_words: "عبارت‌های کلاهبرداری (مسدود، جایزه، …)", hidden_chars: "نویسه‌های پنهان/جهت‌دهنده",
};

const TLDS = "ir|com|net|org|info|xyz|top|ly|cc|me|link|click|app|site|online|shop|club|co|io|tk|ml|ga|cf";
const URL_RE = new RegExp(`(https?:\\/\\/[^\\s/]+|www\\.[^\\s/]+|\\bt\\.me\\b|\\bbit\\.ly\\b|\\b(?:[a-z0-9][a-z0-9-]*\\.)+(?:${TLDS})\\b)`, "gi");
const SECRET_WORDS = /(رمز\s*(دوم|پویا|اینترنتی|کارت)|cvv2?|cvc|پین\s*(کارت)?|کد\s*(امنیتی|تایید|تأیید|فعال\s*سازی|فعالسازی))/i;
const ASK_VERBS = /(وارد\s*کنید|ارسال\s*کنید|بفرستید|اعلام\s*کنید|ثبت\s*کنید|تایید\s*کنید|تأیید\s*کنید|send|enter|reply)/i;
const SCAM_WORDS = /(مسدود|بلوکه|برنده|جایزه|غیرفعال\s*(می|خواهد)|تکمیل\s*اطلاعات|احراز\s*هویت|بروزرسانی\s*حساب|به\s*روزرسانی\s*حساب|یارانه|وام\s*فوری)/i;
// ZWNJ (200C) در فارسی عادی است؛ بقیه‌ی نویسه‌های نامرئی/جهت‌دهنده مشکوک‌اند
const HIDDEN = /[​‍‎‏‪-‮⁦-⁩﻿­]/;

/** دامنه‌ی مجاز: خودش یا زیردامنه‌اش (مثلاً bmi.ir ← my.bmi.ir). */
export function domainTrusted(host: string, trusted: string[]): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  return trusted.some((t) => { const d = t.toLowerCase().trim().replace(/^www\./, ""); return !!d && (h === d || h.endsWith("." + d)); });
}

export function assessSms(body: string, opts: { trustedDomains?: string[] } = {}): { suspicious: boolean; reasons: SuspiciousReason[] } {
  const r: SuspiciousReason[] = [], trusted = opts.trustedDomains ?? [];
  const links = [...body.matchAll(URL_RE)].map((m) => m[0].replace(/^https?:\/\//i, "").replace(/\/.*$/, ""));
  if (links.some((l) => !domainTrusted(l, trusted))) r.push("contains_link");
  if (SECRET_WORDS.test(body) && ASK_VERBS.test(body)) r.push("asks_secret");
  if (SCAM_WORDS.test(body)) r.push("scam_words");
  if (HIDDEN.test(body)) r.push("hidden_chars");
  return { suspicious: r.length > 0, reasons: r };
}
