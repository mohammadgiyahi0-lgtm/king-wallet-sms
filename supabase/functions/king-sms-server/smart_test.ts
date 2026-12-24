import { explain, failoverState, healthScore, isNightHour, medals, nearestOrder } from "./smart.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const ok = (c: unknown, m: string) => { if (!c) throw new Error(m); };
const O = (id: string, amt: number) => ({ id, short_id: "S" + id, expected_amount: amt });

Deno.test("راهنمای هوشمند: نزدیک‌ترین سفارش و محدودیت ۲۰٪", () => {
  eq(nearestOrder(1000000, [O("a", 1500000), O("b", 1010000)])?.order.id, "b");
  eq(nearestOrder(1000000, [O("a", 1500000)]), null, "اختلاف بیش از ۲۰٪");
  eq(nearestOrder(null, [O("a", 1)]), null);
});
Deno.test("راهنمای هوشمند: توضیح هر وضعیت", () => {
  const e = explain({ status: "needs_review", match_result: "unmatched", code: "stuck_review", parsed_amount: 1000000 }, [O("b", 1010000)])!;
  ok(e.reason_fa.includes("Sb") && e.suggest_order?.id === "b" && e.suggest_order.diff === 10000, "سفارش پیشنهادی");
  ok(explain({ status: "needs_review", match_result: "unmatched", code: "needs_review", parsed_amount: 5 }, [])!.reason_fa.includes("هیچ سفارش"), "بدون سفارش");
  eq(explain({ status: "recorded", match_result: "suspicious", code: "suspicious", parsed_amount: 1 }, [])!.title_fa, "پیامک مشکوک/جعلی");
  eq(explain({ status: "confirmed", match_result: "matched", code: "fw_failed", parsed_amount: 1 }, [])!.title_fa, "به ربات نرسید");
  eq(explain({ status: "recorded", match_result: "card_mismatch", code: "needs_review", parsed_amount: 1000 }, [])!.title_fa, "کارت نامنطبق");
  eq(explain({ status: "confirmed", match_result: "matched", code: "ok", parsed_amount: 1 }, []), null, "سالم = null");
});
Deno.test("نمره‌ی سلامت", () => {
  eq(healthScore({ active: 2, online: 2, bad_health: 0, auto_rate: 100, review_stuck: 0 }), { score: 100, grade_fa: "عالی 🏆" });
  eq(healthScore({ active: 2, online: 1, bad_health: 0, auto_rate: 80, review_stuck: 1 }).score, 20 + 32 + 13);
  eq(healthScore({ active: 0, online: 0, bad_health: 0, auto_rate: null, review_stuck: 0 }).score, 60, "بدون گوشی: فقط آنلاین صفر");
  ok(healthScore({ active: 1, online: 0, bad_health: 1, auto_rate: 0, review_stuck: 5 }).grade_fa.includes("بحرانی"), "بحرانی");
});
Deno.test("مدال‌ها", () => {
  const base = { confirmed_total: 0, age_days: 0, silence_alerts_30d: 0, auto_rate: null, week_sms: 0, score: 50 };
  eq(medals(base), []);
  eq(medals({ ...base, confirmed_total: 1500, age_days: 40, auto_rate: 97, week_sms: 30, score: 92 }), ["🏅 ۱۰۰۰ پرداخت موفق", "🛡 ۳۰ روز بدون سکوت", "🎯 تطبیق خودکار ۹۵٪+", "👑 نمره‌ی سلامت ۹۰+"]);
  eq(medals({ ...base, age_days: 40, silence_alerts_30d: 1 }), [], "سکوت داشته → مدال ندارد");
  eq(medals({ ...base, auto_rate: 99, week_sms: 5 }), [], "نمونه‌ی کم → مدال تطبیق ندارد");
});
Deno.test("شب‌پاس و گوشی پشتیبان", () => {
  eq([22, 23, 0, 6, 7].map(isNightHour), [false, true, true, true, false]);
  const d = (id: string, o: object) => ({ id, name: id, is_backup: false, is_active: true, online: true, silent: false, health_status: "ok", ...o });
  eq(failoverState([d("p", {}), d("b", { is_backup: true })]).active, false, "اصلی سالم");
  const st = failoverState([d("p", { silent: true }), d("b", { is_backup: true })]);
  ok(st.active && st.backup?.id === "b" && st.down.length === 1, "اصلی ساکت → failover");
  eq(failoverState([d("p", { online: false }), d("b", { is_backup: true, online: false })]).active, false, "پشتیبان هم افتاده");
  eq(failoverState([d("p", { silent: true }), d("p2", {}), d("b", { is_backup: true })]).active, false, "یکی از اصلی‌ها سالم است");
  eq(failoverState([d("p", { silent: true })]).active, false, "بدون پشتیبان");
});
