import { maxAgeOk, tokenState } from "./token_age.ts";
const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const NOW = Date.parse("2026-06-01T00:00:00Z"), ago = (d: number) => new Date(NOW - d * 86400e3).toISOString();
Deno.test("عمر توکن: خاموش یا تاریخ نامعلوم هرگز قفل نمی‌کند", () => {
  eq(tokenState(ago(9999), NOW, 0), "ok"); eq(tokenState(null, NOW, 30), "ok"); eq(tokenState("junk", NOW, 30), "ok"); eq(tokenState(undefined, NOW, 30), "ok");
});
Deno.test("عمر توکن: مرزهای ok/due/grace/dead (۳۰ روز)", () => {
  eq([tokenState(ago(10), NOW, 30), tokenState(ago(23), NOW, 30), tokenState(ago(24), NOW, 30), tokenState(ago(30), NOW, 30)], ["ok", "ok", "due", "due"]);
  eq([tokenState(ago(30.5), NOW, 30), tokenState(ago(37), NOW, 30), tokenState(ago(37.5), NOW, 30)], ["grace", "grace", "dead"]);
});
Deno.test("عمر توکن: اعتبارسنجی تنظیم", () => {
  eq([maxAgeOk(0), maxAgeOk(7), maxAgeOk(3650), maxAgeOk(6), maxAgeOk(3651), maxAgeOk(30.5), maxAgeOk("30")], [true, true, true, false, false, false, false]);
});
