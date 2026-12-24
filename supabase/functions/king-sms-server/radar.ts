// منطق خالص «رادار پشتیبانی» و «پیش‌بینی سکوت دستگاه» (بدون دیتابیس؛ قابل تست).
import type { Health } from "./health.ts";

// ---------------------------------------------------------------------
// ۱) پیش‌بینی سکوت: ریتم معمول رسیدن پیامک هر دستگاه را از تاریخچه یاد می‌گیریم؛
//    اگر مکثِ فعلی چند برابر ریتم معمول شد، قبل از شکایت مشتری هشدار می‌دهیم.
// ---------------------------------------------------------------------
const IDLE_GAP_SEC = 3 * 3600; // فاصله‌های بلندتر از این «استراحت» حساب می‌شوند (شب/تعطیلی) و در ریتم نمی‌آیند

/** میانه‌ی فاصله‌ی پیامک‌های پشت‌سرهم (ثانیه)؛ null اگر داده کافی نیست. times: میلی‌ثانیه، هر ترتیبی. */
export function typicalGapSec(times: number[], minGaps = 5): number | null {
  const t = [...times].filter(Number.isFinite).sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < t.length; i++) { const g = (t[i] - t[i - 1]) / 1000; if (g > 0 && g <= IDLE_GAP_SEC) gaps.push(g); }
  if (gaps.length < minGaps) return null;
  gaps.sort((a, b) => a - b);
  const m = gaps.length >> 1;
  return gaps.length % 2 ? gaps[m] : (gaps[m - 1] + gaps[m]) / 2;
}

export type SilenceVerdict = { silent: boolean; typicalSec: number | null; sinceSec: number | null; thresholdSec: number | null };

/**
 * silent = مکثِ فعلی > max(factor × ریتم معمول, floorSec).
 * فروشگاه‌های کم‌تراکم (ریتم معمول > maxTypicalSec) پیش‌بینی نمی‌شوند تا هشدار الکی نیاید.
 */
export function silenceVerdict(o: { times: number[]; nowMs: number; factor?: number; floorSec?: number; maxTypicalSec?: number; minSamples?: number }): SilenceVerdict {
  const factor = o.factor ?? 6, floor = o.floorSec ?? 600, maxTyp = o.maxTypicalSec ?? 1800, minSamples = o.minSamples ?? 8;
  const none: SilenceVerdict = { silent: false, typicalSec: null, sinceSec: null, thresholdSec: null };
  if (o.times.length < minSamples) return none;
  const typical = typicalGapSec(o.times);
  if (typical === null) return none;
  const last = Math.max(...o.times), since = Math.max(0, (o.nowMs - last) / 1000);
  if (typical > maxTyp) return { ...none, typicalSec: typical, sinceSec: since };
  const threshold = Math.max(typical * factor, floor);
  return { silent: since > threshold, typicalSec: typical, sinceSec: since, thresholdSec: threshold };
}

export type SilenceCause = { code: "offline" | "no_net" | "no_sms_perm" | "battery" | "battery_opt" | "unknown_online"; text_fa: string };

/** علت محتمل سکوت از روی وضعیت آنلاین بودن و «نگهبان سلامت» گوشی. */
export function silenceCause(d: { online: boolean; health: Health | null }): SilenceCause {
  const h = d.health;
  if (h?.sms_perm === false) return { code: "no_sms_perm", text_fa: "دسترسی خواندن پیامک برنامه قطع شده است" };
  if (h?.net === false) return { code: "no_net", text_fa: "گوشی اینترنت ندارد" };
  if (h?.battery != null && h.battery <= 5 && h.charging !== true) return { code: "battery", text_fa: "باتری گوشی تقریباً تمام شده" };
  if (!d.online) return { code: "offline", text_fa: "گوشی آفلاین است (خاموش؟ بسته‌شدن برنامه؟ قطع اینترنت؟)" };
  if (h?.battery_opt === true) return { code: "battery_opt", text_fa: "گوشی آنلاین است ولی بهینه‌ساز باتری ممکن است برنامه را بی‌صدا بسته باشد" };
  return { code: "unknown_online", text_fa: "گوشی آنلاین است ولی پیامکی نمی‌رسد؛ بررسی کنید پیامک بانک واقعاً می‌آید یا نه" };
}

export const fmtDur = (sec: number): string => sec < 90 ? `${Math.round(sec)} ثانیه` : sec < 5400 ? `${Math.round(sec / 60)} دقیقه` : `${Math.round(sec / 3600)} ساعت`;

// ---------------------------------------------------------------------
// ۲) رادار: هر پیامک یک «سلامت» دارد (ok/warn/bad)؛ bad در داشبورد قرمز چشمک می‌زند.
// ---------------------------------------------------------------------
export type RadarInput = { status: string; match_result: string | null; order_id: string | null; created_at: string; fw_state?: "delivered" | "pending" | "failed" | null };
export type Verdict = { level: "ok" | "warn" | "bad"; code: string; why_fa: string };

export function classify(r: RadarInput, nowMs: number, stuckMin = 10): Verdict {
  const ageMin = (nowMs - +new Date(r.created_at)) / 60000;
  if (r.status === "error") return { level: "bad", code: "error", why_fa: "خطا در پردازش پیامک" };
  if (r.match_result === "suspicious") return { level: "bad", code: "suspicious", why_fa: "پیامک مشکوک/جعلی" };
  if (r.fw_state === "failed") return { level: "bad", code: "fw_failed", why_fa: "ارسال به ربات ناموفق ماند" };
  if (r.status === "needs_review") {
    return ageMin >= stuckMin
      ? { level: "bad", code: "stuck_review", why_fa: `بیش از ${fmtDur(ageMin * 60)} بدون تعیین‌تکلیف` }
      : { level: "warn", code: "needs_review", why_fa: "منتظر بررسی دستی" };
  }
  if (r.status === "received" && ageMin > 2) return { level: "warn", code: "unprocessed", why_fa: "هنوز پردازش نشده" };
  if (r.fw_state === "pending" && ageMin > 5) return { level: "warn", code: "fw_pending", why_fa: "تحویل به ربات در صف/تلاش مجدد" };
  if (r.status !== "confirmed" && r.status !== "duplicate" && r.status !== "rejected" && !r.order_id && r.match_result === "unmatched") return { level: "warn", code: "no_order", why_fa: "به هیچ سفارشی نخورد" };
  return { level: "ok", code: "ok", why_fa: "" };
}

export const summarize = (vs: Verdict[]) => ({ ok: vs.filter((v) => v.level === "ok").length, warn: vs.filter((v) => v.level === "warn").length, bad: vs.filter((v) => v.level === "bad").length });
