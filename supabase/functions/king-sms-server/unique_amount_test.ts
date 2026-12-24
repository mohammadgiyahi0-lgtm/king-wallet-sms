import { candidates, DEFAULT_MAX_STEPS, DEFAULT_STEP, maxStepsOk, modeOk, normalizeCfg, pickPayable, stepOk } from "./unique_amount.ts";
const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
Deno.test("مبلغ یکتا: off همیشه مبلغ اصلی (حتی اگر پر باشد)", () => {
  eq(pickPayable(1000, new Set([1000]), "off", 10, 20), 1000);
});
Deno.test("مبلغ یکتا: conflict فقط هنگام تداخل پله اضافه می‌کند", () => {
  eq(pickPayable(1000, new Set(), "conflict", 10, 20), 1000);
  eq(pickPayable(1000, new Set([1000]), "conflict", 10, 20), 1010);
  eq(pickPayable(1000, new Set([1000, 1010, 1030]), "conflict", 10, 20), 1020); // اولین جای خالی
});
Deno.test("مبلغ یکتا: always هرگز مبلغ اصلی را برنمی‌گرداند", () => {
  eq(pickPayable(1000, new Set(), "always", 10, 20), 1010);
  eq(pickPayable(1000, new Set([1010, 1020]), "always", 10, 20), 1030);
  eq(pickPayable(1000, new Set([1000]), "always", 10, 20), 1010); // اشغال‌بودن مبلغ اصلی اثری ندارد
});
Deno.test("مبلغ یکتا: پر شدن پله‌ها → null و سقف دقیقاً maxSteps", () => {
  const all = new Set(candidates(1000, 10, 3));
  eq(pickPayable(1000, all, "always", 10, 3), null);
  eq(pickPayable(1000, all, "conflict", 10, 3), null);
  eq(pickPayable(1000, new Set([1010, 1020]), "always", 10, 3), 1030); // آخرین پله مجاز
  eq(candidates(1000, 10, 3), [1000, 1010, 1020, 1030]);
});
Deno.test("مبلغ یکتا: تداخل با مبلغ سفارش دیگری که مبلغ اصلی‌اش همین پله است", () => {
  // سفارش A: اصلی ۱۰۱۰ بدون تغییر؛ سفارش B با اصلی ۱۰۰۰ نباید روی ۱۰۱۰ بنشیند
  eq(pickPayable(1000, new Set([1010]), "always", 10, 20), 1020);
});
Deno.test("مبلغ یکتا: اعتبارسنجی و پیش‌فرض‌های امن", () => {
  eq([modeOk("always"), modeOk("x"), modeOk(1), stepOk(10), stepOk(0), stepOk(1001), stepOk(2.5), maxStepsOk(99), maxStepsOk(100), maxStepsOk("5")], [true, false, false, true, false, false, false, true, false, false]);
  eq(normalizeCfg("always", 50, 5), { mode: "always", step: 50, maxSteps: 5 });
  eq(normalizeCfg("junk", -1, "x"), { mode: "off", step: DEFAULT_STEP, maxSteps: DEFAULT_MAX_STEPS });
  eq(normalizeCfg(undefined, undefined, undefined).mode, "off");
});
