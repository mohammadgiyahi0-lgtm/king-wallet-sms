import { bankName, cleanBankMap } from "./banks.ts";
import { cleanReplies, renderReply, replyKeyFor, repliesError } from "./replies.ts";
import { compareStats, csvCell, groupThreads, normQ, snippet, textMatches, toCsv } from "./insights.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };

Deno.test("نام بانک: جدول پیش‌فرض، نگاشت مدیر و اولویت", () => {
  eq(bankName("BANKMELLAT"), "بانک ملت"); eq(bankName("Bank-Melli"), "بانک ملی"); eq(bankName("BANKNAME"), null);
  eq(bankName("9830001", { "9830001": "بانک من" }), "بانک من"); eq(bankName("MELLAT", { MELLAT: "ملت ویژه" }), "ملت ویژه", "نگاشت مدیر برتر است");
  eq(cleanBankMap({ "a b!": "<x>نام</x>", "": "x", ok: "" }), { AB: "xنام/x" }, "پاک‌سازی"); eq(cleanBankMap("x"), {});
});
Deno.test("پاسخ خودکار: انتخاب کلید و رندر", () => {
  eq(replyKeyFor({ status: "confirmed", direction: "credit" }), "confirmed"); eq(replyKeyFor({ status: "confirmed", direction: "debit" }), null, "برداشت پاسخ ندارد");
  eq(replyKeyFor({ status: "needs_review", match_result: "card_mismatch", direction: "credit" }), "card_mismatch"); eq(replyKeyFor({ status: "needs_review", match_result: "balance_check_failed", direction: "credit" }), "needs_review");
  eq(replyKeyFor({ status: "duplicate" }), null);
  const t = renderReply("confirmed", { amount: 1500000, order: "ord1" }); eq(t.includes("۱٬۵۰۰٬۰۰۰ ریال") && t.includes("(سفارش ord1)"), true);
  eq(renderReply("confirmed", { amount: 5 }, { confirmed: "ممنون {amount}!" }), "ممنون ۵ ریال!");
  eq(cleanReplies({ confirmed: "x {hack}", needs_review: "ok {amount}", zzz: "a" }), { needs_review: "ok {amount}" });
  eq(repliesError({ confirmed: "{bad}" }), "unknown_placeholder"); eq(repliesError({ nope: "a" }), "unknown_reply_key"); eq(repliesError({ confirmed: "a".repeat(301) }), "reply_too_long"); eq(repliesError(null), null);
});
Deno.test("جستجو: یکسان‌سازی ارقام، جداکننده و برش", () => {
  eq(normQ("۱٬۵۰۰٬۰۰۰ ریال"), "1 500 000 ریال");
  eq(textMatches("واریز 1,500,000 ریال", "۱۵۰۰۰۰۰"), true, "ارقام پیوسته"); eq(textMatches("واریز 1,550,000 ریال", "55000"), false, "تکه‌ای از عدد دیگر نیست"); eq(textMatches("کارت ••••-7890 واریز", "7890"), true, "۴ رقم کارت"); eq(textMatches("واریز 55,731 ریال", "55 731"), true); eq(textMatches("واریز 1,500,000 ریال", "1,500,000"), true); eq(textMatches("واریز 200 ریال", "999"), false); eq(textMatches("x", ""), true);
  eq(snippet("a".repeat(200) + "واریز" + "b".repeat(200), "واریز", 10), "…aaaaaaaaaaواریزbbbbbbbbbb…");
});
Deno.test("CSV امن: تزریق فرمول و کاما", () => {
  eq(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)"); eq(csvCell("+1"), "'+1"); eq(csvCell('a,"b"'), '"a,""b"""'); eq(csvCell(null), ""); eq(csvCell(12), "12");
  eq(toCsv(["a", "b"], [[1, "x,y"]]), "\uFEFFa,b\r\n1,\"x,y\"\r\n");
});
const R = (o: object) => ({ sender: "MELLAT", status: "confirmed", match_result: "matched", parsed_amount: 1000, received_at: "2026-12-05T10:00:00Z", server_received_at: "2026-12-05T10:00:10Z", direction: "credit", ...o });
Deno.test("گفتگوها: گروه‌بندی بر اساس فرستنده", () => {
  const g = groupThreads([R({}), R({ received_at: "2026-12-05T11:00:00Z" }), R({ sender: "mellat" }), R({ sender: "SAMAN", status: "needs_review" })], (s) => (s.toUpperCase() === "MELLAT" ? "بانک ملت" : null));
  eq(g.map((x) => [x.bank, x.count, x.confirmed_amount, x.review]), [["بانک ملت", 3, 3000, 0], [null, 1, 0, 1]].sort((a, b) => 0)); eq(g[0].last_at, "2026-12-05T11:00:00Z");
});
Deno.test("آمار مقایسه: تطبیق خودکار و تأخیر", () => {
  const s = compareStats([R({}), R({ match_result: "manual", server_received_at: "2026-12-05T10:00:30Z" }), R({ status: "needs_review", match_result: "unmatched", parsed_amount: 5 }), R({ sender: "SAMAN", server_received_at: "2026-12-05T13:00:00Z" })], (r) => r.sender, (k) => k);
  const m = s.find((x) => x.key === "MELLAT")!; eq([m.count, m.confirmed, m.confirmed_amount, m.auto_rate, m.review, m.avg_lag_sec], [3, 2, 2000, 33.3, 1, 17]);
  eq(s.find((x) => x.key === "SAMAN")!.avg_lag_sec, null, "تأخیر بیش از ۱ ساعت (صف آفلاین) حساب نمی‌شود"); eq(s[0].key, "MELLAT", "مرتب بر اساس تعداد");
});
