// منطق خالص بازه‌های گزارش (به وقت تهران، UTC+3:30 ثابت مثل dayStart در index.ts) و اعتبارسنجی تنظیمات به‌روزرسانی.

export type RangeName = "today" | "yesterday" | "7d" | "30d";
export const RANGES: RangeName[] = ["today", "yesterday", "7d", "30d"];

/** تاریخ تهران به‌صورت YYYY-MM-DD */
export const tehranDate = (ms: number): string => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
/** شروع روز تهران (ISO UTC) برای رشته‌ی YYYY-MM-DD */
export const dayStartOf = (d: string): string => new Date(`${d}T00:00:00+03:30`).toISOString();
export function addDays(d: string, n: number): string {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
}

/** بازه‌ی نام‌دار → {from, to، فهرست روزها}. today/7d/30d تا «اکنون»، yesterday تا شروع امروز. */
export function reportRange(range: string, nowMs = Date.now()): { range: RangeName; from: string; to: string; days: string[] } | null {
  if (!RANGES.includes(range as RangeName)) return null;
  const today = tehranDate(nowMs);
  const first = range === "today" ? today : range === "yesterday" ? addDays(today, -1) : range === "7d" ? addDays(today, -6) : addDays(today, -29);
  const last = range === "yesterday" ? first : today;
  const days: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
  return { range: range as RangeName, from: dayStartOf(first), to: range === "yesterday" ? dayStartOf(today) : new Date(nowMs).toISOString(), days };
}

/** پارامتر زمان query (ISO). «+» در URL گاهی به فاصله تبدیل می‌شود؛ ترمیم می‌شود. null = خالی، undefined = نامعتبر. */
export function parseTs(v: string | null): string | null | undefined {
  if (!v) return null;
  const d = new Date(v.trim().replace(/ (\d\d:\d\d)$/, "+$1"));
  return isNaN(+d) ? undefined : d.toISOString();
}

/** نسخه‌ی منتشرشده: خالی یا x.y.z */
export const versionSettingOk = (v: unknown) => typeof v === "string" && (v === "" || /^\d+(\.\d+){0,2}$/.test(v));
/** آدرس دانلود به‌روزرسانی: خالی یا فقط https (بدون user:pass) */
export function updateUrlOk(v: unknown): boolean {
  if (typeof v !== "string") return false;
  if (v === "") return true;
  if (v.length > 500 || /\s/.test(v)) return false;
  try { const u = new URL(v); return u.protocol === "https:" && !u.username && !u.password && !!u.hostname; } catch { return false; }
}
export const sha256SettingOk = (v: unknown) => typeof v === "string" && (v === "" || /^[0-9a-fA-F]{64}$/.test(v));
/** فقط https برمی‌گردد؛ در غیر این صورت رشته‌ی خالی */
export const safeUpdateUrl = (v: unknown): string => (typeof v === "string" && v !== "" && updateUrlOk(v) ? v : "");
