// اجرا:  deno test webhook_test.ts
import { backoffSec, MAX_ATTEMPTS, signWebhook, verifyWebhook, webhookUrlError } from "./webhook.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

Deno.test("امضا: ثابت و وابسته به secret، زمان و بدنه", async () => {
  const a = await signWebhook("s1", "1700000000", '{"x":1}');
  eq(a.startsWith("sha256=") && a.length === 71, true);
  eq(a, await signWebhook("s1", "1700000000", '{"x":1}'));
  eq(a === await signWebhook("s2", "1700000000", '{"x":1}'), false);
  eq(a === await signWebhook("s1", "1700000001", '{"x":1}'), false);
  eq(a === await signWebhook("s1", "1700000000", '{"x":2}'), false);
});
Deno.test("امضا: بردار شناخته‌شده‌ی HMAC-SHA256 (RFC 4231 مورد ۲ با پیام «ts.body» هم‌خوان با پیاده‌سازی مستقل)", async () => {
  // HMAC-SHA256(key="Jefe", "what do ya want for nothing?") = 5bdcc146...ec3843 (RFC 4231) → تابع پایه را مستقیم می‌سنجیم
  const { hmacHex } = await import("./webhook.ts");
  eq(await hmacHex("Jefe", "what do ya want for nothing?"), "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
});
Deno.test("تأیید امضا: صحیح، دستکاری‌شده و منقضی", async () => {
  const ts = "1700000000", body = '{"event":"order.confirmed"}', sig = await signWebhook("k", ts, body);
  eq(await verifyWebhook("k", ts, body, sig, 1700000100), true);
  eq(await verifyWebhook("k", ts, body + " ", sig, 1700000100), false);
  eq(await verifyWebhook("bad", ts, body, sig, 1700000100), false);
  eq(await verifyWebhook("k", ts, body, sig, 1700009999), false); // بیش از ۵ دقیقه
});
Deno.test("آدرس وب‌هوک: فقط https عمومی (ضد SSRF)", () => {
  eq(webhookUrlError("https://shop.example.ir/hooks/pay"), null);
  eq(webhookUrlError("http://shop.example.ir/x"), "https_required");
  for (const u of ["https://localhost/x", "https://127.0.0.1/x", "https://10.0.0.5/x", "https://192.168.1.2/x", "https://172.20.0.1/x", "https://169.254.169.254/latest",
    "https://0.0.0.0/x", "https://100.64.0.1/x", "https://2130706433/x", "https://printer.local/x", "https://db.internal/x", "https://intranet/x"]) {
    eq(webhookUrlError(u), "private_host", u);
  }
  eq(webhookUrlError("https://[::1]/x"), "ip_literal_not_allowed");
  eq(webhookUrlError("https://user:pw@shop.example.ir/x"), "credentials_not_allowed");
  eq(webhookUrlError("not a url"), "invalid_url");
  eq(webhookUrlError(""), "invalid_url");
  eq(webhookUrlError("https://" + "a".repeat(600) + ".ir"), "invalid_url");
  eq(webhookUrlError("https://8.8.8.8/x"), null); // IP عمومی مجاز است
  eq(webhookUrlError("https://172.32.0.1/x"), null); // بیرون از 172.16/12
});
Deno.test("backoff: افزایشی و محدود", () => {
  eq([1, 2, 3, 4, 5, 6, 7, 99].map(backoffSec), [30, 120, 600, 1800, 7200, 21600, 43200, 43200]);
  eq(MAX_ATTEMPTS, 8);
});
