import { buildChannelRequest, channelUrlError, cleanFilters, Ctx, matchChannel, renderTemplate, templateError } from "./channels.ts";
import { cleanSims, pushHist } from "./devinfo.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const at = new Date("2026-12-05T10:00:00Z"); // ۱۳:۳۰ تهران
const c: Ctx = { sender: "BANKNAME", body: "واریز 1,000,000 ریال کارت ••••-1234", amount: 1000000, card: "1234", at, device: "گوشی-اصلی", sim: 2, status: "confirmed", result: "matched", id: "abcd1234", order: "ord1" };

Deno.test("قالب: پیش‌فرض بدون متن پیامک است", () => {
  const t = renderTemplate(null, c);
  eq(t.includes("1,000,000 ریال") && t.includes("BANKNAME") && t.includes("سیم 2") && t.includes("✅"), true);
  eq(t.includes("واریز"), false, "متن پیامک نباید در قالب پیش‌فرض بیاید");
});
Deno.test("قالب: جانگهدارها، ناشناخته‌ها و طول", () => {
  eq(renderTemplate("{{sender}}|{{ card }}|{{id}}|{{device}}", c), "BANKNAME|…1234|abcd1234|گوشی-اصلی");
  eq(templateError("{{sender}} {{body}}"), null);
  eq(templateError("{{evil}}"), "unknown_placeholder");
  eq(templateError("سلام {{sender"), "bad_placeholder");
  eq(templateError("x".repeat(501)), "template_too_long");
  eq(templateError(""), null);
  eq(renderTemplate("{{body}}".repeat(400), c).length <= 1500, true);
});
Deno.test("فیلترها: فرستنده/وضعیت/سیم/مبلغ/کلیدواژه", () => {
  eq(matchChannel({}, c), true);
  eq(matchChannel({ senders: ["bankname"] }, c), true);
  eq(matchChannel({ senders: ["OTHER"] }, c), false);
  eq(matchChannel({ statuses: ["needs_review"] }, c), false);
  eq(matchChannel({ sims: [1] }, c), false);
  eq(matchChannel({ sims: [2] }, c), true);
  eq(matchChannel({ sims: [1] }, { ...c, sim: null }), false, "سیم نامشخص با فیلتر سیم رد می‌شود");
  eq(matchChannel({ min_amount: 2000000 }, c), false);
  eq(matchChannel({ include: ["برداشت", "واریز"] }, c), true);
  eq(matchChannel({ exclude: ["واریز"] }, c), false);
});
Deno.test("فیلتر ساعت (تهران) با بازه‌ی شبانه", () => {
  eq(matchChannel({ hours: { from: 9, to: 17 } }, c), true); // ۱۳:۳۰
  eq(matchChannel({ hours: { from: 14, to: 18 } }, c), false);
  eq(matchChannel({ hours: { from: 22, to: 6 } }, c), false);
  eq(matchChannel({ hours: { from: 12, to: 2 } }, c), true, "بازه‌ی شبانه ۱۲ تا ۲ بامداد");
});
Deno.test("فیلتر: ورودی مخرب پاک‌سازی می‌شود", () => {
  const f = cleanFilters({ senders: ["a".repeat(100), "\u0000x"], statuses: ["confirmed", "hack"], sims: [1, 3, "2"], min_amount: -5, hours: { from: 5, to: 5 }, include: Array(50).fill("k") });
  eq(f.senders?.[0].length, 32); eq(f.statuses, ["confirmed"]); eq(f.sims, [1, 2]); eq(f.min_amount, undefined); eq(f.hours, undefined); eq(f.include?.length, 20);
});
Deno.test("آدرس کانال: https عمومی؛ Slack فقط hooks.slack.com", () => {
  eq(channelUrlError("slack", "https://hooks.slack.com/services/T/B/x"), null);
  eq(channelUrlError("slack", "https://evil.com/services/T/B/x"), "slack_url_required");
  eq(channelUrlError("bark", "https://api.day.app/KEY"), null);
  eq(channelUrlError("webhook", "http://example.com/x"), "https_required");
  eq(channelUrlError("webhook", "https://127.0.0.1/x"), "private_host");
  eq(channelUrlError("webhook", "https://192.168.1.5/x"), "private_host");
  eq(channelUrlError("telegram", "https://example.com"), "invalid_kind");
});
Deno.test("درخواست کانال‌ها", () => {
  eq(JSON.parse(buildChannelRequest("slack", "https://hooks.slack.com/services/a", "hi", {}).init.body).text, "hi");
  const b = JSON.parse(buildChannelRequest("bark", "https://api.day.app/K", "hi", {}).init.body); eq([b.title, b.body], ["KING SMS", "hi"]);
  const w = JSON.parse(buildChannelRequest("webhook", "https://x.ir/h", "hi", { sms: { id: "a" } }).init.body); eq([w.event, w.text, w.sms.id], ["sms.received", "hi", "a"]);
});
Deno.test("سیم‌کارت‌ها: پاک‌سازی", () => {
  eq(cleanSims("x"), null); eq(cleanSims(undefined), null);
  eq(cleanSims([{ slot: 2, label: "<b>شخصی</b>", carrier: "همراه اول" }, { slot: 1, label: "فروشگاه" }, { slot: 1 }, { slot: 3 }]), [{ slot: 1, label: "فروشگاه", carrier: "" }, { slot: 2, label: "bشخصی/b", carrier: "همراه اول" }]);
});
Deno.test("تاریخچه‌ی باتری: فاصله‌ی حداقلی و سقف", () => {
  const T = 1_800_000_000_000;
  let h = pushHist(null, { battery: 80, net: true }, T);
  eq(h.length, 1); eq(h[0].b, 80); eq(h[0].n, 1);
  eq(pushHist(h, { battery: 79, net: true }, T + 5 * 60000).length, 1, "زیر ۱۰ دقیقه ثبت نمی‌شود");
  h = pushHist(h, { battery: 70.4, net: false }, T + 11 * 60000); eq(h.length, 2); eq([h[1].b, h[1].n], [70, 0]);
  eq(pushHist(h, null, T + 99 * 60000).length, 2, "بدون health چیزی اضافه نمی‌شود");
  let big: any = null; for (let i = 0; i < 80; i++) big = pushHist(big, { battery: 50, net: true }, T + i * 11 * 60000);
  eq(big.length, 48); eq(pushHist(null, { battery: 500, net: null }, T)[0].b, 100);
});
