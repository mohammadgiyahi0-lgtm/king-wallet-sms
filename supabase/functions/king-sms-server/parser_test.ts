// اجرا:  deno test parser_test.ts
import { parseSms, validateRules } from "./parser.ts";
const eq = (a: unknown, b: unknown, msg = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

Deno.test("واریز ساده با کارت و مانده", () => {
  eq(parseSms("واریز 1,500,000 ریال کارت ****1234 مانده 9,500,000"), { direction: "credit", amount: 1500000, balance: 9500000, cardLast4: "1234" });
});
Deno.test("ارقام فارسی", () => {
  const p = parseSms("واریز ۲,۵۰۰,۰۰۰ ریال به کارت ****۴۴۵۵ مانده: ۱۰,۰۰۰,۰۰۰");
  eq([p.amount, p.balance, p.cardLast4], [2500000, 10000000, "4455"]);
});
Deno.test("تاریخ و ساعت نباید مبلغ شوند", () => {
  const p = parseSms("1405/08/28 14:30 واریز 750,000 ریال مانده 5,000,000");
  eq([p.amount, p.balance], [750000, 5000000]);
});
Deno.test("تومان به ریال تبدیل می‌شود", () => eq(parseSms("واریز 150,000 تومان").amount, 1500000));
Deno.test("برداشت = debit", () => eq(parseSms("برداشت 200,000 ریال مانده 1,000,000").direction, "debit"));
Deno.test("علامت + و -", () => {
  eq(parseSms("+500,000 مانده 2,000,000").direction, "credit");
  eq(parseSms("-300,000 مانده 2,000,000").direction, "debit");
});
Deno.test("واریز و برداشت همزمان = unknown", () => eq(parseSms("واریز 100,000 برداشت 100,000").direction, "unknown"));
Deno.test("شماره کارت قطعه‌قطعه قبل از مبلغ", () => {
  const p = parseSms("کارت 6037-9912-****-1234 واریز 750,000 ریال");
  eq([p.amount, p.cardLast4], [750000, "1234"]);
});
Deno.test("کلمه کارت دور از مبلغ، مبلغ را حذف نمی‌کند", () => {
  eq(parseSms("کارت واریز 500,000 ریال").amount, 500000);
});
Deno.test("متن بی‌ربط → مبهم", () => {
  const p = parseSms("کد تایید شما 123456 است");
  eq(p.direction, "unknown");
});

const BANK = { credit: "واریز به حساب", debit: "برداشت از حساب", amount: "مبلغ[:\\s]*([\\d.,]+)", balance: "موجودی[:\\s]*([\\d.,]+)", card: "[*•]{2,}(\\d{4})(?!\\d)" };
Deno.test("قوانین اختصاصی بانک (نقطه به‌عنوان جداکننده هزارگان)", () => {
  const p = parseSms("واریز به حساب\nمبلغ: 2.500.000\nموجودی: 12.000.000\nکارت: 6037****9876", BANK);
  eq(p, { direction: "credit", amount: 2500000, balance: 12000000, cardLast4: "9876" });
});
Deno.test("قوانین: عدم تطابق مبلغ → null (بدون حدس)", () => {
  eq(parseSms("واریز به حساب 500,000", BANK).amount, null);
});
Deno.test("قوانین: برداشت و تومان", () => {
  const p = parseSms("برداشت از حساب مبلغ: 100,000 تومان", { ...BANK, toman: "تومان" });
  eq([p.direction, p.amount], ["debit", 1000000]);
});
Deno.test("قوانین: واریز و برداشت همزمان → unknown", () => eq(parseSms("واریز به حساب و برداشت از حساب", BANK).direction, "unknown"));
Deno.test("اعتبارسنجی قوانین", () => {
  eq(validateRules(BANK), null);
  eq(validateRules({ amount: "(" }) !== null, true);
  eq(validateRules({ foo: "x" }) !== null, true);
  eq(validateRules({ amount: "a".repeat(201) }) !== null, true);
  eq(validateRules([]) !== null, true);
});
