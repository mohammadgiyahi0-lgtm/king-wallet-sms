// عمر توکن دستگاه — منطق خالص.
//  ok    : سالم
//  due   : از ۸۰٪ عمر گذشته؛ کلاینت باید خودش /rotate بزند (سرور در پاسخ‌های config/heartbeat اعلام می‌کند)
//  grace : عمر تمام شده ولی تا GRACE_DAYS فقط /rotate پذیرفته می‌شود (کلاینتی که مدتی خاموش بوده خودش را نجات دهد)
//  dead  : بیش از آن؛ فقط جفت‌سازی دوباره
export type TokenState = "ok" | "due" | "grace" | "dead";
export const GRACE_DAYS = 7;
export const DUE_FRACTION = 0.8;
export const maxAgeOk = (v: unknown) => Number.isInteger(v) && ((v as number) === 0 || ((v as number) >= 7 && (v as number) <= 3650));

export function tokenState(issuedAt: string | null | undefined, nowMs: number, maxDays: number): TokenState {
  if (!maxDays || maxDays <= 0 || !issuedAt) return "ok"; // خاموش، یا تاریخ ناشناخته (هرگز بی‌دلیل قفل نکن)
  const t = Date.parse(issuedAt);
  if (isNaN(t)) return "ok";
  const ageDays = (nowMs - t) / 86400e3;
  if (ageDays > maxDays + GRACE_DAYS) return "dead";
  if (ageDays > maxDays) return "grace";
  if (ageDays >= maxDays * DUE_FRACTION) return "due";
  return "ok";
}
