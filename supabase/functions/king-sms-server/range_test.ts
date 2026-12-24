import { addDays, parseTs, reportRange, safeUpdateUrl, sha256SettingOk, updateUrlOk, versionSettingOk } from "./range.ts";
const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
Deno.test("بازه‌های گزارش به وقت تهران", () => {
  const now = Date.parse("2026-11-28T10:00:00Z"); // ۱۳:۳۰ تهران
  const t = reportRange("today", now)!, y = reportRange("yesterday", now)!, w = reportRange("7d", now)!, m = reportRange("30d", now)!;
  eq([t.from, t.to, t.days], ["2026-11-27T20:30:00.000Z", "2026-11-28T10:00:00.000Z", ["2026-11-28"]]);
  eq([y.from, y.to, y.days], ["2026-11-26T20:30:00.000Z", "2026-11-27T20:30:00.000Z", ["2026-11-27"]]);
  eq([w.days.length, w.days[0], m.days.length], [7, "2026-11-22", 30]);
  eq(reportRange("1y", now), null);
  eq(addDays("2026-12-31", 1), "2027-01-01");
});
Deno.test("پارامتر زمان و تنظیمات به‌روزرسانی", () => {
  eq(parseTs(null), null); eq(parseTs("zzz"), undefined); eq(parseTs("2026-11-28T00:00:00 03:30"), "2026-11-27T20:30:00.000Z");
  eq([updateUrlOk(""), updateUrlOk("https://x.ir/a.exe"), updateUrlOk("http://x.ir/a"), updateUrlOk("https://u:p@x.ir/"), updateUrlOk("javascript:alert(1)")], [true, true, false, false, false]);
  eq([sha256SettingOk("a".repeat(64)), sha256SettingOk("a".repeat(63)), sha256SettingOk("")], [true, false, true]);
  eq([versionSettingOk("1.2.3"), versionSettingOk("v1"), versionSettingOk("")], [true, false, true]);
  eq(safeUpdateUrl("http://x.ir"), "");
});
