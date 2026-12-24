import { ALPHABET, botUsernameOk, cleanBotUsername, codeState, formatCode, genActivationCode, labelOk, normalizeActivation, ttlHoursOk } from "./activation.ts";
const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
Deno.test("کد فعال‌سازی: قالب و الفبا", () => {
  for (let i = 0; i < 200; i++) {
    const c = genActivationCode();
    if (!/^KS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c)) throw new Error(c);
    for (const ch of c.slice(3).replace(/-/g, "")) if (!ALPHABET.includes(ch)) throw new Error("bad char " + ch);
  }
  eq(formatCode("ABCDEFGHJKMN"), "KS-ABCD-EFGH-JKMN");
});
Deno.test("کد فعال‌سازی: بدون سوگیری و یکتا", () => {
  const seen = new Set<string>(); for (let i = 0; i < 500; i++) seen.add(genActivationCode());
  eq(seen.size, 500);
  // بایت‌های ≥۲۴۸ دور ریخته می‌شوند
  let n = 0; const fake = (a: Uint8Array) => { a.fill(n++ % 2 ? 7 : 255); return a; };
  eq(genActivationCode(fake), "KS-HHHH-HHHH-HHHH");
});
Deno.test("کد فعال‌سازی: نرمال‌سازی ورودی کاربر", () => {
  eq(normalizeActivation("ks-abcd-efgh-jkmn"), "KSABCDEFGHJKMN");
  eq(normalizeActivation("  KS ABCD EFGH JKMN "), "KSABCDEFGHJKMN");
  eq(normalizeActivation("abcdefghjkmn"), "KSABCDEFGHJKMN"); // بدون پیشوند
  for (const bad of ["", "KS-ABCD-EFGH", "KS-ABCD-EFGH-JKM0", "KS-ABCD-EFGH-JKMNN", "XX-ABCD-EFGH-JKMN", null, 5, "A".repeat(100), "KS-ABCD-EFGH-JKMI"]) eq(normalizeActivation(bad as unknown), null);
});
Deno.test("کد فعال‌سازی: اعتبارسنجی‌ها", () => {
  eq([ttlHoursOk(1), ttlHoursOk(720), ttlHoursOk(0), ttlHoursOk(721), ttlHoursOk(1.5), ttlHoursOk("5")], [true, true, false, false, false, false]);
  eq([botUsernameOk("@Kingvppnbot"), botUsernameOk("KINGRobattbot"), botUsernameOk("a"), botUsernameOk("bad name"), botUsernameOk(5)], [true, true, false, false, false]);
  eq(cleanBotUsername("@Kingvppnbot"), "Kingvppnbot");
  eq([labelOk("order-123"), labelOk("مشتری ۱"), labelOk(""), labelOk("x".repeat(81)), labelOk("a\nb"), labelOk(3)], [true, true, false, false, false, false]);
});
Deno.test("کد فعال‌سازی: وضعیت", () => {
  const now = Date.parse("2026-06-01T00:00:00Z"), fut = "2026-06-02T00:00:00Z", past = "2026-05-31T00:00:00Z";
  eq([codeState({ expires_at: fut }, now), codeState({ expires_at: past }, now), codeState({ expires_at: fut, used_at: past }, now), codeState({ expires_at: fut, revoked_at: past, used_at: past }, now)], ["unused", "expired", "used", "revoked"]);
});
