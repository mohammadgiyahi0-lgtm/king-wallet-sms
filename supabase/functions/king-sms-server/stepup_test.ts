// اجرا:  deno test stepup_test.ts
import { makeStepupToken, verifyStepupToken } from "./stepup.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

Deno.test("توکن Step-up: معتبر برای همان کاربر تا انقضا", async () => {
  const t0 = 1_700_000_000_000, t = await makeStepupToken("K", "u1", t0, 600);
  eq(await verifyStepupToken("K", t, "u1", t0 + 1000), true);
  eq(await verifyStepupToken("K", t, "u1", t0 + 599_000), true);
  eq(await verifyStepupToken("K", t, "u1", t0 + 601_000), false); // منقضی
});
Deno.test("توکن Step-up: کاربر دیگر، کلید دیگر و دستکاری رد می‌شود", async () => {
  const t0 = 1_700_000_000_000, t = await makeStepupToken("K", "u1", t0);
  eq(await verifyStepupToken("K", t, "u2", t0), false);
  eq(await verifyStepupToken("OTHER", t, "u1", t0), false);
  const p = t.split("."); p[1] = String(Number(p[1]) + 99999);
  eq(await verifyStepupToken("K", p.join("."), "u1", t0), false);
  eq(await verifyStepupToken("K", "garbage", "u1", t0), false);
  eq(await verifyStepupToken("K", "", "u1", t0), false);
});
