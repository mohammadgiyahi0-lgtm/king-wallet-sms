// امتیاز اعتماد مشتری و «سقف تأیید هوشمند» (ماژول خالص). مشتری = فیلد اختیاری `customer` سفارش (شناسه‌ی پایدار از ربات فروش).
// کاملاً اختیاری و پیش‌فرض خاموش (تنظیم smart_trust)؛ هر تصمیم قابل‌توضیح است (reasons).
export const TRUST_PROBLEMS = ["card_mismatch", "card_unverifiable", "possible_duplicate_payment", "suspicious", "overpaid", "balance_check_failed"];
export type TrustIn = { confirmed: number; cancelled: number; expired: number; problems: number; first_at: string | null; last_problem_at: string | null };
export type Tier = "new" | "building" | "trusted" | "risky";
export type TrustOut = { score: number; tier: Tier; reasons: string[] };

export function trustScore(h: TrustIn, nowMs: number): TrustOut {
  const R: string[] = [];
  if (h.confirmed === 0 && h.problems === 0) return { score: 40, tier: "new", reasons: ["مشتری جدید؛ هنوز سابقه‌ی پرداخت تأییدشده ندارد"] };
  let s = 40;
  const clean = Math.min(h.confirmed, 10) * 4; if (clean) { s += clean; R.push(`${h.confirmed} پرداخت تأییدشده (+${clean})`); }
  const days = h.first_at ? (nowMs - +new Date(h.first_at)) / 864e5 : 0;
  if (days >= 30 && h.confirmed >= 3) { s += 10; R.push("سابقه‌ی بیش از ۳۰ روز (+۱۰)"); }
  if (h.problems) { s -= 15 * h.problems; R.push(`${h.problems} مورد مشکل‌دار (−${15 * h.problems})`); }
  const abandoned = h.cancelled + h.expired; if (abandoned > 2) { const p = Math.min((abandoned - 2) * 5, 20); s -= p; R.push(`${abandoned} سفارش لغو/منقضی (−${p})`); }
  const recent = h.last_problem_at ? (nowMs - +new Date(h.last_problem_at)) / 864e5 <= 14 : false;
  if (recent) { s -= 20; R.push("مشکل در ۱۴ روز اخیر (−۲۰)"); }
  const score = Math.max(0, Math.min(100, Math.round(s)));
  const tier: Tier = h.problems >= 2 || score < 35 ? "risky" : score >= 80 && h.confirmed >= 5 && !recent && h.problems === 0 ? "trusted" : "building";
  return { score, tier, reasons: R };
}

export type Policy = { cap: number; review: boolean; limitResult: "amount_over_limit" | "trust_limit" };
/** سیاست تأیید خودکار: base = سقف عمومی (۰ = بدون سقف). جدید ×۰٫۵ ، قابل‌اعتماد ×۲ ، پرخطر = همیشه بررسی دستی؛ بدون سقف عمومی فقط «پرخطر» اثر دارد. */
export function trustPolicy(base: number, tier: Tier): Policy {
  if (tier === "risky") return { cap: base, review: true, limitResult: "amount_over_limit" };
  if (base <= 0) return { cap: 0, review: false, limitResult: "amount_over_limit" };
  if (tier === "new") return { cap: Math.floor(base * 0.5), review: false, limitResult: "trust_limit" };
  if (tier === "trusted") return { cap: base * 2, review: false, limitResult: "trust_limit" };
  return { cap: base, review: false, limitResult: "amount_over_limit" };
}
export const TIER_FA: Record<Tier, string> = { new: "🆕 جدید", building: "🌱 در حال ساخت اعتماد", trusted: "🏅 قابل‌اعتماد", risky: "⚠️ پرخطر" };
