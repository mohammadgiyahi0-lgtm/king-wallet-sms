// اجرا:  deno test reconcile_logic_test.ts
import { decide, type SmsLike } from "./reconcile_logic.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const sms = (o: Partial<SmsLike> = {}): SmsLike => ({ direction: "credit", parsed_amount: 1000000, parsed_card_last4: "1234", parsed_balance: 5000000, ...o });
const ord = (id = "o1", card: string | null = null) => ({ id, card_last4: card });
const R = (d: any) => [d.status, d.result, d.confirm];

Deno.test("تطبیق کامل با مانده معتبر → تأیید", () => eq(R(decide(sms(), [ord()], [], 4000000, true)), ["confirmed", "matched", true]));
Deno.test("بدون کنترل مانده → تأیید", () => eq(R(decide(sms({ parsed_balance: null }), [ord()], [], null, false)), ["confirmed", "matched", true]));
Deno.test("مانده ناسازگار → بررسی دستی", () => eq(R(decide(sms(), [ord()], [], 3000000, true)), ["needs_review", "balance_check_failed", false]));
Deno.test("مانده قبلی ناشناخته → بررسی دستی", () => eq(R(decide(sms(), [ord()], [], null, true)), ["needs_review", "balance_check_failed", false]));
Deno.test("پیامک بدون مانده وقتی کنترل روشن است → بررسی دستی", () => eq(R(decide(sms({ parsed_balance: null }), [ord()], [], 4000000, true)), ["needs_review", "balance_check_failed", false]));
Deno.test("کارت سفارش مشخص، کارت پیامک متفاوت", () => eq(R(decide(sms(), [ord("o1", "9999")], [], 4000000, true)), ["needs_review", "card_mismatch", false]));
Deno.test("کارت سفارش مشخص، پیامک بدون کارت", () => eq(R(decide(sms({ parsed_card_last4: null }), [ord("o1", "1234")], [], 4000000, true)), ["needs_review", "card_unverifiable", false]));
Deno.test("کارت سفارش و پیامک یکسان → تأیید", () => eq(R(decide(sms(), [ord("o1", "1234")], [], 4000000, true)), ["confirmed", "matched", true]));
Deno.test("چند سفارش هم‌مبلغ → ابهام", () => eq(R(decide(sms(), [ord("a"), ord("b")], [], 4000000, true)), ["needs_review", "ambiguous_orders", false]));
Deno.test("بدون سفارش → unmatched", () => eq(R(decide(sms(), [], [], null, true)), ["needs_review", "unmatched", false]));
Deno.test("سفارش لغوشده/منقضی/پرداخت‌شده قبلی", () => {
  eq(decide(sms(), [], ["cancelled"], null, true).result, "order_cancelled");
  eq(decide(sms(), [], ["expired"], null, true).result, "order_expired");
  eq(decide(sms(), [], ["cancelled", "confirmed"], null, true).result, "possible_duplicate_payment");
});
Deno.test("برداشت → فقط ثبت، هرگز تأیید", () => eq(R(decide(sms({ direction: "debit" }), [ord()], [], 4000000, false)), ["recorded", "not_credit", false]));
Deno.test("جهت یا مبلغ نامشخص → بررسی دستی", () => {
  eq(R(decide(sms({ direction: "unknown" }), [ord()], [], 4000000, false)), ["needs_review", "unparsed", false]);
  eq(R(decide(sms({ parsed_amount: null }), [ord()], [], 4000000, false)), ["needs_review", "unparsed", false]);
});

Deno.test("سقف تأیید خودکار: مبلغ بالاتر → دستی، مساوی یا کمتر → خودکار، ۰ = بدون سقف", () => {
  eq(R(decide(sms(), [ord()], [], 4000000, true, 999999)), ["needs_review", "amount_over_limit", false]);
  eq(R(decide(sms(), [ord()], [], 4000000, true, 1000000)), ["confirmed", "matched", true]);
  eq(R(decide(sms(), [ord()], [], 4000000, true, 0)), ["confirmed", "matched", true]);
});

Deno.test("واریز اضافه: یک سفارش با مبلغ کمتر و همان کارت → overpaid با شناسه‌ی سفارش، هرگز تأیید خودکار", () => {
  const d = decide(sms(), [], [], null, true, 0, [ord("o9", "1234")]);
  eq([d.status, d.result, d.orderId, d.confirm], ["needs_review", "overpaid", "o9", false]);
});
Deno.test("واریز اضافه: چند سفارش کاندید → ابهام نمی‌سازد، unmatched می‌ماند", () => {
  eq(decide(sms(), [], [], null, true, 0, [ord("a", "1234"), ord("b", "1234")]).result, "unmatched");
});
Deno.test("واریز اضافه: پرداخت تکراری قبلی اولویت دارد", () => {
  eq(decide(sms(), [], ["confirmed"], null, true, 0, [ord("a", "1234")]).result, "possible_duplicate_payment");
});
Deno.test("واریز اضافه: سفارش هم‌مبلغ در انتظار وجود دارد → تطبیق عادی (overCandidates نادیده)", () => {
  eq(R(decide(sms(), [ord()], [], 4000000, true, 0, [ord("x", "1234")])), ["confirmed", "matched", true]);
});

Deno.test("امتیاز اعتماد: مشتری پرخطر همیشه بررسی دستی (حتی بدون سقف)", () => eq(R(decide(sms(), [ord()], [], 4000000, true, 0, [], { review: true, limitResult: "amount_over_limit" })), ["needs_review", "trust_review", false]));
Deno.test("امتیاز اعتماد: سقف هوشمند نتیجه‌ی trust_limit می‌دهد، بدون trust همان amount_over_limit", () => {
  eq(R(decide(sms(), [ord()], [], 4000000, true, 500000, [], { review: false, limitResult: "trust_limit" })), ["needs_review", "trust_limit", false]);
  eq(R(decide(sms(), [ord()], [], 4000000, true, 500000)), ["needs_review", "amount_over_limit", false]);
  eq(R(decide(sms(), [ord()], [], 4000000, true, 2000000, [], { review: false, limitResult: "trust_limit" })), ["confirmed", "matched", true], "مشتری قابل‌اعتماد با سقف بالاتر تأیید می‌شود");
});
