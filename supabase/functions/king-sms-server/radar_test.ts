import { classify, silenceCause, silenceVerdict, summarize, typicalGapSec } from "./radar.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const NOW = Date.parse("2026-12-04T12:00:00Z");
const every = (sec: number, n: number, endAgoSec = 0) => Array.from({ length: n }, (_, i) => NOW - (endAgoSec + (n - 1 - i) * sec) * 1000);

Deno.test("ریتم معمول: میانه‌ی فاصله‌ها و نادیده‌گرفتن استراحت شبانه", () => {
  eq(typicalGapSec(every(120, 12)), 120);
  eq(typicalGapSec([...every(120, 10, 40000), ...every(120, 10)]), 120, "شکاف بلند شب در ریتم نمی‌آید");
  eq(typicalGapSec(every(120, 4)), null, "داده کم");
});
Deno.test("سکوت: هر ۲ دقیقه می‌آمد و ۲۰ دقیقه ساکت شد → هشدار", () => {
  const v = silenceVerdict({ times: every(120, 20, 20 * 60), nowMs: NOW });
  eq(v.silent, true); eq(v.typicalSec, 120);
});
Deno.test("سکوت: مکث عادی هشدار نمی‌دهد", () => {
  eq(silenceVerdict({ times: every(120, 20, 5 * 60), nowMs: NOW }).silent, false);
  eq(silenceVerdict({ times: every(120, 20, 11 * 60), nowMs: NOW }).silent, false, "کمتر از ۶ برابر ریتم و زیر کف ۱۰ دقیقه");
});
Deno.test("سکوت: فروشگاه کم‌تراکم یا بی‌داده پیش‌بینی نمی‌شود", () => {
  eq(silenceVerdict({ times: every(3600, 12, 5 * 3600), nowMs: NOW }).silent, false);
  eq(silenceVerdict({ times: every(120, 5, 3600), nowMs: NOW }).silent, false);
});
Deno.test("علت سکوت از سلامت گوشی", () => {
  const h = (o: object) => ({ battery: null, charging: null, net: null, sms_perm: null, battery_opt: null, notif_perm: null, ...o });
  eq(silenceCause({ online: true, health: h({ sms_perm: false }) }).code, "no_sms_perm");
  eq(silenceCause({ online: true, health: h({ net: false }) }).code, "no_net");
  eq(silenceCause({ online: true, health: h({ battery: 3, charging: false }) }).code, "battery");
  eq(silenceCause({ online: false, health: null }).code, "offline");
  eq(silenceCause({ online: true, health: h({ battery_opt: true }) }).code, "battery_opt");
  eq(silenceCause({ online: true, health: null }).code, "unknown_online");
});
Deno.test("رادار: طبقه‌بندی پیامک‌ها", () => {
  const at = (minAgo: number) => new Date(NOW - minAgo * 60000).toISOString();
  const base = { match_result: null, order_id: null, created_at: at(1) };
  eq(classify({ ...base, status: "confirmed", order_id: "o1" }, NOW).level, "ok");
  eq(classify({ ...base, status: "error" }, NOW).level, "bad");
  eq(classify({ ...base, status: "recorded", match_result: "suspicious" }, NOW).code, "suspicious");
  eq(classify({ ...base, status: "needs_review", created_at: at(3) }, NOW).level, "warn");
  eq(classify({ ...base, status: "needs_review", created_at: at(12) }, NOW).code, "stuck_review");
  eq(classify({ ...base, status: "confirmed", order_id: "o1", fw_state: "failed" }, NOW).code, "fw_failed");
  eq(classify({ ...base, status: "received", created_at: at(5) }, NOW).code, "unprocessed");
  eq(classify({ ...base, status: "recorded", match_result: "unmatched" }, NOW).code, "no_order");
  eq(summarize([{ level: "ok", code: "", why_fa: "" }, { level: "bad", code: "", why_fa: "" }]), { ok: 1, warn: 0, bad: 1 });
});
