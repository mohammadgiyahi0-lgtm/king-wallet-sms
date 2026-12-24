import { assessSms, domainTrusted } from "./sms_trust.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
Deno.test("پیامک واریز واقعی مشکوک نیست", () => {
  eq(assessSms("واریز 7,780,000 ریال به کارت 6037****1234\nمانده: 12,000,000 ریال\n1405/09/12 10:30").suspicious, false);
  eq(assessSms("بانک ملی\nواریز:7780000\nمانده:9000000").suspicious, false);
  eq(assessSms("سلام‌علیکم واریز 1000 ریال").suspicious, false); // ZWNJ مجاز
});
Deno.test("لینک: مشکوک مگر دامنه مجاز", () => {
  eq(assessSms("واریز 1000 ریال https://evil-bank.xyz/login").reasons, ["contains_link"]);
  eq(assessSms("واریز 1000 ریال www.bmi-ir.top").reasons, ["contains_link"]);
  eq(assessSms("واریز 1000 ریال bit.ly/abc").suspicious, true);
  eq(assessSms("واریز 1000 ریال https://my.bmi.ir/x", { trustedDomains: ["bmi.ir"] }).suspicious, false);
  eq(assessSms("واریز 1000 ریال https://bmi.ir.evil.com/x", { trustedDomains: ["bmi.ir"] }).suspicious, true);
  eq(domainTrusted("evilbmi.ir", ["bmi.ir"]), false);
});
Deno.test("درخواست رمز و کلمات کلاهبرداری و نویسه‌ی پنهان", () => {
  eq(assessSms("واریز 1000 ریال. رمز دوم کارت را وارد کنید").reasons, ["asks_secret"]);
  eq(assessSms("حساب شما مسدود می‌شود").reasons, ["scam_words"]);
  eq(assessSms("واریز‮ 1000 ریال").reasons, ["hidden_chars"]);
  eq(assessSms("CVV2 خود را send کنید").suspicious, true);
  eq(assessSms("رمز پویا 123456 برای خرید").suspicious, false); // OTP عادی، بدون درخواست
});
