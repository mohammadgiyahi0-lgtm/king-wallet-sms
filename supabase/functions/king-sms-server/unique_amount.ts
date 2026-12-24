// مبلغ یکتا برای سفارش‌ها — ماژول خالص (بدون دیتابیس) و قابل‌تست.
// هدف: دو سفارش هم‌زمانِ هم‌مبلغ در یک فروشگاه «چند سفارش هم‌مبلغ» (بررسی دستی) نشوند. به مبلغ اصلی چند «پله» (step ریال) اضافه می‌شود.
//  off      : بدون تغییر (رفتار قدیمی).
//  conflict : اگر مبلغ اصلی آزاد بود همان؛ وگرنه اولین پله‌ی آزاد. (کم‌ضررترین برای مشتری، ولی ریسک: مشتریِ سفارش بعدی اگر مبلغ اصلی را بزند با سفارش قبلی تطبیق می‌خورد.)
//  always   : همیشه حداقل یک پله اضافه می‌شود تا هیچ سفارشی با «مبلغ اصلی» تطبیق نخورد (امن‌تر؛ پیشنهادی).

export type UniqueMode = "off" | "conflict" | "always";
export const UNIQUE_MODES: UniqueMode[] = ["off", "conflict", "always"];
export const DEFAULT_STEP = 10; // ریال = ۱ تومان
export const DEFAULT_MAX_STEPS = 20;
export const STEP_MAX = 1000, MAX_STEPS_MAX = 99;

export const modeOk = (v: unknown): v is UniqueMode => typeof v === "string" && (UNIQUE_MODES as string[]).includes(v);
export const stepOk = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= STEP_MAX;
export const maxStepsOk = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_STEPS_MAX;

/** تنظیم‌های خام (هر مقدار نامعتبر → پیش‌فرض امن). */
export function normalizeCfg(mode: unknown, step: unknown, maxSteps: unknown) {
  return { mode: modeOk(mode) ? mode : "off" as UniqueMode, step: stepOk(step) ? step as number : DEFAULT_STEP, maxSteps: maxStepsOk(maxSteps) ? maxSteps as number : DEFAULT_MAX_STEPS };
}

/** مبلغ‌های ممکن: base، base+step، … ، base+maxSteps*step */
export function candidates(base: number, step: number, maxSteps: number): number[] {
  return Array.from({ length: maxSteps + 1 }, (_, k) => base + k * step);
}

/** taken = مبلغ‌های قابل پرداختِ سفارش‌های زنده‌ی در انتظار همان فروشگاه. null = جایی نمانده. */
export function pickPayable(base: number, taken: Set<number>, mode: UniqueMode, step: number, maxSteps: number): number | null {
  if (mode === "off") return base;
  for (let k = mode === "conflict" ? 0 : 1; k <= maxSteps; k++) {
    const a = base + k * step;
    if (!taken.has(a)) return a;
  }
  return null;
}
