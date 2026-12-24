import { trustPolicy, trustScore } from "./trust.ts";
import { pulseVerdict, windowCounts } from "./pulse.ts";
import { signReceipt, verifyReceipt } from "./receipt.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const NOW = Date.parse("2026-12-07T12:00:00Z"), ago = (d: number) => new Date(NOW - d * 864e5).toISOString();
const H = (o: object) => ({ confirmed: 0, cancelled: 0, expired: 0, problems: 0, first_at: null, last_problem_at: null, ...o });

Deno.test("امتیاز اعتماد: جدید، در حال ساخت، قابل‌اعتماد، پرخطر", () => {
  eq(trustScore(H({}), NOW).tier, "new"); eq(trustScore(H({}), NOW).score, 40);
  eq(trustScore(H({ confirmed: 2, first_at: ago(3) }), NOW).tier, "building");
  const t = trustScore(H({ confirmed: 10, first_at: ago(90) }), NOW); eq([t.tier, t.score], ["trusted", 90]);
  eq(trustScore(H({ confirmed: 12, first_at: ago(90), problems: 1, last_problem_at: ago(2) }), NOW).tier, "building", "یک مشکل اخیر اعتماد کامل را می‌گیرد");
  eq(trustScore(H({ confirmed: 2, problems: 2, first_at: ago(5), last_problem_at: ago(1) }), NOW).tier, "risky");
  eq(trustScore(H({ confirmed: 1, cancelled: 9, first_at: ago(5) }), NOW).score >= 0, true);
  eq(trustScore(H({ confirmed: 3, expired: 6, first_at: ago(40) }), NOW).reasons.some((r) => r.includes("لغو/منقضی")), true);
});
Deno.test("سیاست سقف هوشمند", () => {
  eq(trustPolicy(10_000_000, "new"), { cap: 5_000_000, review: false, limitResult: "trust_limit" });
  eq(trustPolicy(10_000_000, "trusted"), { cap: 20_000_000, review: false, limitResult: "trust_limit" });
  eq(trustPolicy(10_000_000, "building"), { cap: 10_000_000, review: false, limitResult: "amount_over_limit" });
  eq(trustPolicy(10_000_000, "risky").review, true);
  eq(trustPolicy(0, "trusted"), { cap: 0, review: false, limitResult: "amount_over_limit" }, "بدون سقف عمومی فقط پرخطر اثر دارد");
  eq(trustPolicy(0, "risky").review, true);
});
const WEEK = 7 * 864e5, mk = (n: number, end: number) => Array.from({ length: n }, (_, i) => end - 60_000 * (i + 1));
Deno.test("نبض فروش: شمارش بازه‌ها و تصمیم", () => {
  const times = [...mk(2, NOW), ...[1, 2, 3, 4, 5, 6].flatMap((w) => mk(8, NOW - w * WEEK))];
  const { observed, samples } = windowCounts(times, NOW); eq(observed, 2); eq(samples, [8, 8, 8, 8, 8, 8]);
  eq(pulseVerdict(observed, samples).status, "drop"); eq(pulseVerdict(7, samples).status, "ok"); eq(pulseVerdict(30, samples).status, "spike");
  eq(pulseVerdict(2, [8, 8]).status, "learning", "کمتر از ۳ هفته"); eq(pulseVerdict(0, [0, 0, 0, 0]).status, "learning", "هفته‌های خالی داده نیست");
  eq(pulseVerdict(0, [1, 2, 1, 1, 0, 2]).status, "quiet", "ساعت کم‌تراکم هشدار نمی‌دهد");
  eq(pulseVerdict(1, [8, 8, 10, 9, 7, 8]).expected, 8);
});
Deno.test("رسید قابل استعلام: امضا و دست‌کاری", async () => {
  const id = "d6832b22-3f68-48bc-9fdc-e149c83c5c56", t = await signReceipt("s3cret", id);
  eq(await verifyReceipt("s3cret", t), id); eq(t.length, 36 + 1 + 22);
  eq(await verifyReceipt("other", t), null, "کلید دیگر"); eq(await verifyReceipt("s3cret", t.replace(/.$/, (c) => (c === "A" ? "B" : "A"))), null, "امضای دست‌کاری‌شده");
  eq(await verifyReceipt("s3cret", "d6832b22-3f68-48bc-9fdc-e149c83c5c57." + t.split(".")[1]), null, "شناسه‌ی دیگر");
  for (const bad of [null, "", "x", "a.b.c", "../etc.passwd", "x".repeat(200), 5]) eq(await verifyReceipt("s3cret", bad), null);
});
