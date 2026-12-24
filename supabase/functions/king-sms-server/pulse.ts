// «نبض فروش»: تعداد پرداخت‌های تأییدشده‌ی ساعت اخیر را با همان بازه در هفته‌های قبل مقایسه می‌کند (ماژول خالص).
export type PulseStatus = "ok" | "drop" | "spike" | "learning" | "quiet";
export type PulseOut = { status: PulseStatus; observed: number; expected: number | null; ratio: number | null };
const WEEK = 7 * 864e5;

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** observed = رویدادهای [now−window, now]؛ samples = شمارش همان بازه در k هفته‌ی قبل (k=1..weeks). */
export function windowCounts(timesMs: number[], nowMs: number, windowMs = 3600e3, weeks = 6) {
  const cnt = (end: number) => timesMs.filter((t) => t > end - windowMs && t <= end).length;
  return { observed: cnt(nowMs), samples: Array.from({ length: weeks }, (_, i) => cnt(nowMs - (i + 1) * WEEK)) };
}

/** افت: انتظار ≥ ۵ و مشاهده ≤ ۳۰٪ انتظار. جهش: مشاهده ≥ max(۱۰، ۳× انتظار). کمتر از ۳ هفته داده = در حال یادگیری؛ ساعت‌های کم‌تراکم = ساکت. */
export function pulseVerdict(observed: number, samples: number[]): PulseOut {
  const real = samples.filter((n) => Number.isFinite(n)), nonEmptyWeeks = real.filter((n) => n > 0).length;
  if (real.length < 3 || nonEmptyWeeks < 3) return { status: "learning", observed, expected: null, ratio: null };
  const expected = Math.round(median(real) * 10) / 10, ratio = expected > 0 ? Math.round((observed / expected) * 100) / 100 : null;
  if (expected >= 5 && observed <= expected * 0.3) return { status: "drop", observed, expected, ratio };
  if (observed >= Math.max(10, expected * 3)) return { status: "spike", observed, expected, ratio };
  if (expected < 5 && observed < 10) return { status: "quiet", observed, expected, ratio };
  return { status: "ok", observed, expected, ratio };
}
