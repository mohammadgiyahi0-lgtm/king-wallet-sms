// اجرا:  deno test totp_test.ts
import { base32Decode, base32Encode, hotp, newTotpSecret, otpauthUri, verifyTotp } from "./totp.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const SECRET = base32Encode(new TextEncoder().encode("12345678901234567890")); // بردار آزمون RFC 6238 (SHA-1)

Deno.test("base32 رفت‌وبرگشت و بردار RFC 4648", () => {
  eq(base32Encode(new TextEncoder().encode("foobar")), "MZXW6YTBOI");
  eq(new TextDecoder().decode(base32Decode("MZXW6YTBOI======")), "foobar");
  const s = newTotpSecret(); eq(new TextDecoder("latin1").decode(base32Decode(s)).length, 20);
});
Deno.test("RFC 6238: کدهای شناخته‌شده (۶ رقم آخر مقدار ۸رقمی)", async () => {
  const k = base32Decode(SECRET);
  for (const [t, code] of [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"]] as const) {
    eq(await hotp(k, Math.floor(t / 30)), code, String(t));
  }
});
Deno.test("verifyTotp: تحمل ±۱ گام، رد کد غلط و ضد استفاده‌ی مجدد", async () => {
  const now = 1234567890 * 1000, step = Math.floor(now / 30000);
  eq(await verifyTotp(SECRET, "005924", now), step);
  eq(await verifyTotp(SECRET, "005924", now + 30000), step); // یک گام جلوتر هنوز پذیرفته
  eq(await verifyTotp(SECRET, "005924", now + 90000), null); // دو گام فاصله
  eq(await verifyTotp(SECRET, "000000", now), null);
  eq(await verifyTotp(SECRET, "12345", now), null);
  eq(await verifyTotp(SECRET, "abcdef", now), null);
  eq(await verifyTotp(SECRET, "005924", now, step), null); // همان گام قبلاً مصرف شده
  eq(await verifyTotp(SECRET, " 005 924 ", now), step); // فاصله نادیده گرفته می‌شود
});
Deno.test("otpauth URI", () => {
  const u = otpauthUri("KING SMS", "a@b.ir", "ABC");
  eq(u, "otpauth://totp/KING%20SMS:a%40b.ir?secret=ABC&issuer=KING%20SMS&algorithm=SHA1&digits=6&period=30");
});
