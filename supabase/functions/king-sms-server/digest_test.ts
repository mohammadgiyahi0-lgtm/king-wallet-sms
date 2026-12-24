import { autoMatchRate, buildDigest, DigestStats, peakHours } from "./digest.ts";
const money = (n: number) => `${Math.round(n)} ریال`;
const base: DigestStats = { name: "فروشگاه <1>", kind: "daily", money, sms: { total: 10, confirmed: 4, confirmed_amount: 4000, needs_review: 0, duplicate: 1, suspicious: 0, unmatched: 2 },
  orders: { created: 6, confirmed: 4, expired: 1, cancelled: 0, pending: 1 }, review_total: 0, devices: { active: 2, offline: 0, bad_health: 0 } };
const has = (t: string, x: string) => { if (!t.includes(x)) throw new Error(`missing «${x}» in:\n${t}`); };
const no = (t: string, x: string) => { if (t.includes(x)) throw new Error(`unexpected «${x}»`); };
Deno.test("گزارش روزانه: سالم", () => {
  const t = buildDigest(base);
  has(t, "گزارش روزانه"); has(t, "4000 ریال"); has(t, "نرخ پرداخت ۸۰٪"); has(t, "هیچ مشکلی ثبت نشده"); has(t, "فروشگاه &lt;1&gt;"); no(t, "🚨");
});
Deno.test("گزارش: هشدارها", () => {
  const t = buildDigest({ ...base, sms: { ...base.sms, suspicious: 2 }, review_total: 3, devices: { active: 2, offline: 1, bad_health: 1 } });
  has(t, "۲ پیامک مشکوک"); has(t, "۳ مورد نیازمند"); has(t, "۱ از ۲ گوشی آفلاین"); has(t, "مشکل سلامت"); no(t, "هیچ مشکلی");
});
Deno.test("گزارش هفتگی: بهترین روز و میانگین", () => {
  const t = buildDigest({ ...base, kind: "weekly", days: [{ date: "2026-12-01", confirmed_amount: 100, confirmed: 1 }, { date: "2026-12-02", confirmed_amount: 300, confirmed: 3 }] });
  has(t, "گزارش هفتگی"); has(t, "میانگین روزانه: 200 ریال"); has(t, "2026-12-02");
  no(buildDigest({ ...base, kind: "weekly", days: [{ date: "d", confirmed_amount: 0, confirmed: 0 }] }), "بهترین روز");
});
Deno.test("گزارش: بدون سفارش بسته‌شده نرخ نمی‌دهد", () => {
  no(buildDigest({ ...base, orders: { created: 0, confirmed: 0, expired: 0, cancelled: 0, pending: 0 } }), "نرخ پرداخت");
});
Deno.test("گزارش هفتگی: ساعات اوج، تطبیق خودکار و مقایسه با هفته‌ی قبل", () => {
  const hours = Array(24).fill(0); hours[21] = 12; hours[20] = 7; hours[9] = 3; hours[3] = 1;
  const t = buildDigest({ ...base, kind: "weekly", sms: { ...base.sms, matched: 9, manual: 1, needs_review: 0, unmatched: 0 }, hours, prev_amount: 2000 });
  has(t, "ساعات اوج پرداخت: ۲۱:۰۰–۲۲:۰۰ (۱۲)"); has(t, "۲۰:۰۰–۲۱:۰۰ (۷)"); has(t, "درصد تطبیق خودکار: <b>۹۰٪</b>"); has(t, "+۱۰۰٪");
});
Deno.test("گزارش: بدون داده‌ی ساعت/تطبیق خط اضافه نمی‌آید", () => {
  const t = buildDigest(base); no(t, "ساعات اوج"); no(t, "تطبیق خودکار"); no(t, "هفته‌ی قبل");
  if (peakHours(Array(24).fill(0)).length) throw new Error("باید خالی باشد");
  if (autoMatchRate({ ...base.sms }) !== null) throw new Error("matched نامشخص = null");
});
Deno.test("گزارش: نمره‌ی سلامت و مدال‌ها (مدال فقط هفتگی)", () => {
  const w = buildDigest({ ...base, kind: "weekly", score: 87, score_grade: "خوب", medals: ["🏅 ۱۰۰ پرداخت موفق", "🛡 ۳۰ روز بدون سکوت"] });
  has(w, "نمره‌ی سلامت فروشگاه: <b>۸۷ از ۱۰۰</b> (خوب)"); has(w, "🏅 مدال‌ها: 🏅 ۱۰۰ پرداخت موفق · 🛡 ۳۰ روز بدون سکوت");
  const d = buildDigest({ ...base, score: 87, score_grade: "خوب", medals: ["x"] }); has(d, "نمره‌ی سلامت"); no(d, "مدال‌ها");
});
