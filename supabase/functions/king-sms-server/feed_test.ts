import { buildFeed, isOtp, maskCards } from "./feed.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const base = { sender: "BANKNAME", at: new Date("2026-11-22T10:15:00Z"), shortId: "a1b2c3d4" };

Deno.test("تشخیص رمز یکبارمصرف/CVV2", () => {
  for (const t of ["رمز یکبار مصرف شما 123456", "رمز یک‌بارمصرف: 4455", "رمز پویا 8899", "کد تایید 5566", "کد تأیید شما", "رمز دوم کارت", "OTP: 1234", "CVV2 است", "Your verification code is 1"]) eq(isOtp(t), true, t);
  for (const t of ["واریز 1,500,000 ریال", "برداشت 200,000 ریال مانده 9,000,000", "کارت ****1234 خرید"]) eq(isOtp(t), false, t);
});
Deno.test("ماسک شماره کارت", () => {
  eq(maskCards("کارت 6037-9912-3456-1234 واریز"), "کارت ••••-••••-••••-1234 واریز");
  eq(maskCards("6037991234561234"), "••••-••••-••••-1234");
  eq(maskCards("کارت ****1234 مانده 9,500,000"), "کارت ****1234 مانده 9,500,000", "ماسک‌شده و مبلغ دست نخورد");
});
Deno.test("فید: واریز تأییدشده بدون دکمه", () => {
  const f = buildFeed({ ...base, body: "واریز 1,500,000 ریال", status: "confirmed", result: "matched", amount: 1500000 });
  eq(f.markup, undefined); eq(f.text.includes("<pre>واریز 1,500,000 ریال</pre>"), true); eq(f.text.includes("✅ تأیید خودکار"), true);
});
Deno.test("فید: نیازمند بررسی دکمه تأیید/رد دارد", () => {
  const f = buildFeed({ ...base, body: "واریز 750,000 ریال", status: "needs_review", result: "balance_check_failed" });
  eq(f.markup!.inline_keyboard[0].map((b: any) => b.callback_data), ["pk:a1b2c3d4", "rj:a1b2c3d4"]); eq(f.text.includes("کنترل مانده ناموفق"), true);
});
Deno.test("فید: پیام OTP پیش‌فرض پنهان؛ با showOtp نمایش", () => {
  const hide = buildFeed({ ...base, body: "رمز یکبار مصرف شما 123456", status: "recorded" });
  eq(hide.text.includes("123456"), false, "نباید رمز در متن باشد"); eq(hide.text.includes("🔒"), true);
  eq(buildFeed({ ...base, body: "رمز یکبار مصرف شما 123456", status: "recorded", showOtp: true }).text.includes("123456"), true);
});
Deno.test("فید: HTML امن و شماره کارت ماسک", () => {
  const f = buildFeed({ ...base, body: "<b>x</b> 6037991234561234", status: "recorded" });
  eq(f.text.includes("<b>x</b>"), false); eq(f.text.includes("&lt;b&gt;"), true); eq(f.text.includes("6037991234561234"), false);
});
