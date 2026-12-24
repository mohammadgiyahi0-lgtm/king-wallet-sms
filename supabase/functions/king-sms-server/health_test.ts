// اجرا:  deno test health_test.ts
import { clampInterval, errorRate, isOnline, offlineThresholdSec, shouldAlertErrorRate } from "./health.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

Deno.test("آستانه آفلاین: ویندوز ۵ دقیقه، اندروید ≥ ۳۲ دقیقه (۲×۹۰۰+۱۲۰)", () => {
  eq(offlineThresholdSec("windows", 60), 300);
  eq(offlineThresholdSec("windows", null), 300);
  eq(offlineThresholdSec("android", null), 1920);
  eq(offlineThresholdSec("android", 300), 720); // حالت پایدار (۵ دقیقه)
  eq(offlineThresholdSec("android", 900), 1920);
  eq(offlineThresholdSec("android", 10_000_000), 21600); // سقف ۶ ساعت
});
Deno.test("اندروید با همگام‌سازی ۱۵ دقیقه‌ای دیگر آفلاین کاذب نمی‌شود، ویندوز می‌شود", () => {
  const now = Date.now(), ago = (min: number) => new Date(now - min * 60e3).toISOString();
  eq(isOnline({ last_seen_at: ago(16), platform: "android", heartbeat_interval_sec: 900 }, now), true);
  eq(isOnline({ last_seen_at: ago(16), platform: "android" }, now), true); // کلاینت قدیمی بدون اعلام فاصله
  eq(isOnline({ last_seen_at: ago(40), platform: "android", heartbeat_interval_sec: 900 }, now), false);
  eq(isOnline({ last_seen_at: ago(16), platform: "windows", heartbeat_interval_sec: 60 }, now), false);
  eq(isOnline({ last_seen_at: ago(2), platform: "windows", heartbeat_interval_sec: 60 }, now), true);
  eq(isOnline({ last_seen_at: null, platform: "windows" }, now), false);
});
Deno.test("clampInterval", () => {
  eq([clampInterval(900), clampInterval(5), clampInterval(1e9), clampInterval("x"), clampInterval(0), clampInterval(null)], [900, 30, 21600, null, null, null]);
});
Deno.test("نرخ خطا و هشدار", () => {
  eq(errorRate([{ status: "confirmed" }, { status: "error" }, { status: "rejected" }, { status: "recorded" }]), { total: 4, bad: 2, rate: 0.5 });
  eq(errorRate([]), { total: 0, bad: 0, rate: 0 });
  eq(shouldAlertErrorRate(10, 3, 0.3), true);
  eq(shouldAlertErrorRate(10, 2, 0.3), false);
  eq(shouldAlertErrorRate(4, 4, 0.3), false); // نمونه‌ی کم
  eq(shouldAlertErrorRate(100, 100, 0), false); // خاموش
});

import { cleanHealth, evalHealth, healthTransition } from "./health.ts";
Deno.test("health: cleanHealth و evalHealth", () => {
  eq(cleanHealth(null), null); eq(cleanHealth([1]), null);
  const h = cleanHealth({ battery: 250, charging: "x", net: false, sms_perm: true, junk: 1 })!;
  eq(h.battery, null); eq(h.charging, null); eq(h.net, false);
  eq(evalHealth(h).status, "bad"); eq(evalHealth(h).issues, ["no_net"]);
  eq(evalHealth(null).status, "unknown");
  eq(evalHealth(cleanHealth({ battery: 4, charging: false, net: true, sms_perm: true })).issues, ["battery_critical"]);
  eq(evalHealth(cleanHealth({ battery: 4, charging: true, net: true, sms_perm: true })).status, "ok");
  eq(evalHealth(cleanHealth({ battery: 10, charging: false, net: true, sms_perm: true, battery_opt: true })).status, "warn");
  eq(evalHealth(cleanHealth({ battery: 80, net: true, sms_perm: false })).issues, ["no_sms_perm"]);
});
Deno.test("health: healthTransition", () => {
  eq(healthTransition("ok", "bad"), "alert"); eq(healthTransition("bad", "bad"), null);
  eq(healthTransition("bad", "ok"), "recovered"); eq(healthTransition("bad", "unknown"), null);
  eq(healthTransition("unknown", "warn"), null); eq(healthTransition(undefined, "bad"), "alert");
});
