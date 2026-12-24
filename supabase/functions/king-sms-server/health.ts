// منطق خالص سلامت دستگاه‌ها: آستانه‌ی آفلاین و نرخ خطا.

/**
 * آستانه‌ی «آفلاین» (ثانیه) برای هر دستگاه.
 * کلاینت فاصله‌ی ارسال heartbeat خود را اعلام می‌کند؛ آستانه = ۲ برابر فاصله + ۱۲۰ ثانیه (حداقل ۵ دقیقه، حداکثر ۶ ساعت).
 * اندروید بدون «حالت پایدار» فقط هر ۱۵ دقیقه (یا دیرتر در Doze) همگام می‌شود؛ پس بدون اعلام فاصله، پیش‌فرض آن ۹۰۰ ثانیه است.
 */
export function offlineThresholdSec(platform: string | null | undefined, intervalSec: number | null | undefined): number {
  const def = platform === "android" ? 900 : 60;
  const iv = Number.isFinite(Number(intervalSec)) && Number(intervalSec) > 0 ? Number(intervalSec) : def;
  return Math.min(Math.max(300, Math.round(iv * 2 + 120)), 6 * 3600);
}

export function isOnline(d: { last_seen_at?: string | null; platform?: string | null; heartbeat_interval_sec?: number | null }, nowMs = Date.now()): boolean {
  if (!d.last_seen_at) return false;
  return nowMs - +new Date(d.last_seen_at) < offlineThresholdSec(d.platform, d.heartbeat_interval_sec) * 1000;
}

export const clampInterval = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.max(Math.round(n), 30), 21600) : null;
};

/** پیامک «بد» = خطا یا ردشده. (همان تعریف ستون «نرخ خطا» در گزارش؛ ردِ دستی هم شمرده می‌شود.) */
export const isBad = (status: string) => status === "error" || status === "rejected";

export function errorRate(rows: { status: string }[]): { total: number; bad: number; rate: number } {
  const bad = rows.filter((r) => isBad(r.status)).length;
  return { total: rows.length, bad, rate: rows.length ? +(bad / rows.length).toFixed(3) : 0 };
}

/** آیا هشدار نرخ خطا لازم است؟ threshold=0 یعنی خاموش. حداقل minSamples پیامک لازم است تا یک خطا هشدار نسازد. */
export function shouldAlertErrorRate(total: number, bad: number, threshold: number, minSamples = 5): boolean {
  return threshold > 0 && total >= minSamples && bad / total >= threshold;
}

// ---------------------------------------------------------------------
// نگهبان سلامت گوشی: کلاینت وضعیت خودش را در heartbeat می‌فرستد؛ سرور آن را پاک‌سازی و ارزیابی می‌کند.
// ---------------------------------------------------------------------
export type Health = { battery: number | null; charging: boolean | null; net: boolean | null; sms_perm: boolean | null; battery_opt: boolean | null; notif_perm: boolean | null };
export type HealthStatus = "unknown" | "ok" | "warn" | "bad";
export const HEALTH_ISSUES = ["no_net", "no_sms_perm", "battery_critical", "battery_low", "battery_opt", "no_notif_perm"] as const;
export type HealthIssue = (typeof HEALTH_ISSUES)[number];

const b3 = (v: unknown): boolean | null => (v === true || v === false ? v : null);

/** ورودی نامطمئن کلاینت → ساختار ثابت. null = «نمی‌دانم» (مثلاً ویندوز باتری ندارد). */
export function cleanHealth(raw: unknown): Health | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const bat = Number(r.battery);
  return {
    battery: r.battery != null && Number.isFinite(bat) && bat >= 0 && bat <= 100 ? Math.round(bat) : null,
    charging: b3(r.charging), net: b3(r.net), sms_perm: b3(r.sms_perm), battery_opt: b3(r.battery_opt), notif_perm: b3(r.notif_perm),
  };
}

/** bad = پیامک عملاً نمی‌رسد/نمی‌رود؛ warn = احتمال قطع شدن بی‌صدا. */
export function evalHealth(h: Health | null): { status: HealthStatus; issues: HealthIssue[] } {
  if (!h) return { status: "unknown", issues: [] };
  const bad: HealthIssue[] = [], warn: HealthIssue[] = [];
  if (h.sms_perm === false) bad.push("no_sms_perm");
  if (h.net === false) bad.push("no_net");
  if (h.battery !== null && h.battery <= 5 && h.charging !== true) bad.push("battery_critical");
  else if (h.battery !== null && h.battery <= 15 && h.charging !== true) warn.push("battery_low");
  if (h.battery_opt === true) warn.push("battery_opt"); // بهینه‌ساز باتری فعال است = اندروید برنامه را می‌بندد
  if (h.notif_perm === false) warn.push("no_notif_perm");
  return { status: bad.length ? "bad" : warn.length ? "warn" : "ok", issues: [...bad, ...warn] };
}

/** فقط عبور به/از وضعیت «bad» اعلان دارد تا هشدار تکراری نیاید. */
export function healthTransition(prev: string | null | undefined, next: HealthStatus): "alert" | "recovered" | null {
  const was = prev === "bad";
  if (next === "bad" && !was) return "alert";
  if (next !== "bad" && next !== "unknown" && was) return "recovered";
  return null;
}

export const ISSUE_TEXT_FA: Record<HealthIssue, string> = {
  no_net: "اینترنت ندارد", no_sms_perm: "دسترسی خواندن پیامک قطع است", battery_critical: "باتری تقریباً خالی است",
  battery_low: "باتری کم است", battery_opt: "بهینه‌ساز باتری فعال است", no_notif_perm: "دسترسی اعلان بسته است",
};
