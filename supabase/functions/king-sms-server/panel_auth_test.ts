import { afterFail, canonCode, codeVersion, customCodeOk, genAdminCode, hashCode, lockState, makeSession, maskPhone, normalizePhone, parseSession, verifyCode } from "./panel_auth.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

Deno.test("شماره: قالب‌های مختلف به 09xxxxxxxxx", () => {
  for (const x of ["09146584153", "9146584153", "+989146584153", "00989146584153", "۰۹۱۴۶۵۸۴۱۵۳", "0914 658-4153", "٠٩١٤٦٥٨٤١٥٣"]) eq(normalizePhone(x), "09146584153", x);
  for (const x of ["0914658415", "091465841533", "08146584153", "", null, "abc", "0914658415a"]) eq(normalizePhone(x), null, String(x));
  eq(maskPhone("09146584153"), "0914***4153");
});
Deno.test("کد ساخته‌شده: قالب، حروف مجاز، یکتا", () => {
  const a = genAdminCode(), b = genAdminCode();
  if (!/^AD-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/.test(a)) throw new Error(a);
  if (a === b) throw new Error("dup");
});
Deno.test("کد: بدون حساسیت به حروف/خط‌تیره؛ کد دلخواه دقیق", async () => {
  const h = await hashCode("AD-ABCD-EFGH-JKMN");
  eq(await verifyCode("ad abcd efgh jkmn", h), true); eq(await verifyCode("ADABCDEFGHJKMN", h), true); eq(await verifyCode("AD-ABCD-EFGH-JKMP", h), false);
  const c = await hashCode("MySecret#2026"); eq(await verifyCode("MySecret#2026", c), true); eq(await verifyCode("mysecret#2026", c), false);
  eq(canonCode("  AD-abcd-efgh-jkmn "), "ADABCDEFGHJKMN");
});
Deno.test("هش: salt متفاوت، قالب خراب رد می‌شود", async () => {
  const a = await hashCode("x".repeat(12)), b = await hashCode("x".repeat(12));
  if (a === b) throw new Error("same salt");
  for (const bad of [null, "", "abc", "pbkdf2$1$aa$bb", "md5$150000$aa$bb", "pbkdf2$150000$00$"]) eq(await verifyCode("x".repeat(12), bad as string), false);
});
Deno.test("کد دلخواه: طول و تنوع", () => {
  eq(customCodeOk("short"), false); eq(customCodeOk("aaaaaaaaaaaa"), false); eq(customCodeOk("abcdefghij"), true); eq(customCodeOk("x".repeat(65) + "abcdef"), false); eq(customCodeOk(12345678901), false);
});
Deno.test("نشست: درست، منقضی، دستکاری، نسخه‌ی کد", async () => {
  const now = 1_700_000_000_000, t = await makeSession("k", "id-1", "abcd1234", now, 60);
  eq(await parseSession("k", t, now + 1000), { adminId: "id-1", cv: "abcd1234" });
  eq(await parseSession("k", t, now + 61_000), null); eq(await parseSession("other", t, now), null);
  eq(await parseSession("k", t.replace("id-1", "id-2"), now), null); eq(await parseSession("k", "ps1.a.b", now), null); eq(await parseSession("k", "", now), null);
  eq(codeVersion("pbkdf2$1$aa$0123456789abcdef"), "01234567");
});
Deno.test("قفل: پنج شکست → ۱۵ دقیقه", () => {
  let r: any = { failed_count: 0 };
  for (let i = 0; i < 4; i++) { r = afterFail(r, 0); eq(r.locked_until, null); }
  r = afterFail(r, 0); eq(r.failed_count, 0); eq(lockState(r, 1000).locked, true); eq(lockState(r, 1000).retryMin, 15); eq(lockState(r, 16 * 60000).locked, false);
});
