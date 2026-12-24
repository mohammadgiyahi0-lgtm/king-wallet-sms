// وب‌هوک نتیجه‌ی سفارش به سیستم فروشگاه — ماژول خالص (بدون دیتابیس) و قابل‌تست.
// امضا: HMAC-SHA256 روی «timestamp.body» با secret اختصاصی هر فروشگاه (هدر x-kingsms-signature: sha256=<hex>).

const te = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function hmacHex(secret: string, message: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", te.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, te.encode(message)));
}

/** مقدار هدر امضا: sha256=<hex(HMAC(secret, `${timestamp}.${body}`))> */
export async function signWebhook(secret: string, timestamp: string, body: string): Promise<string> {
  return "sha256=" + await hmacHex(secret, `${timestamp}.${body}`);
}

/** تأیید امضا سمت فروشگاه (برای مستند و تست). timestamp بیش از toleranceSec ثانیه قدیمی/جلوتر باشد رد می‌شود. */
export async function verifyWebhook(
  secret: string, timestamp: string, body: string, signature: string, nowSec = Date.now() / 1000, toleranceSec = 300,
): Promise<boolean> {
  const t = Number(timestamp);
  if (!Number.isFinite(t) || Math.abs(nowSec - t) > toleranceSec) return false;
  const want = await signWebhook(secret, timestamp, body);
  if (want.length !== signature.length) return false;
  let d = 0;
  for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ signature.charCodeAt(i);
  return d === 0;
}

/** فاصله‌ی تلاش‌های مجدد (ثانیه) پس از شکست n‌ام (n از ۱). */
export const RETRY_DELAYS = [30, 120, 600, 1800, 7200, 21600, 43200];
export const MAX_ATTEMPTS = RETRY_DELAYS.length + 1; // بعد از این تعداد تلاش، «ناموفق نهایی»
export const backoffSec = (failedAttempts: number) => RETRY_DELAYS[Math.min(Math.max(failedAttempts, 1), RETRY_DELAYS.length) - 1];

function privateIPv4(h: string): boolean {
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}

/**
 * آدرس وب‌هوک باید https و عمومی باشد (جلوگیری از SSRF به شبکه‌ی داخلی).
 * خروجی: null یعنی معتبر؛ در غیر این صورت کد خطا.
 * توجه: تبدیل نام دامنه به IP داخلی (DNS rebinding) در Edge Function قابل بررسی نیست؛ ریدایرکت هم دنبال نمی‌شود.
 */
export function webhookUrlError(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw || raw.length > 500) return "invalid_url";
  let u: URL;
  try { u = new URL(raw); } catch { return "invalid_url"; }
  if (u.protocol !== "https:") return "https_required";
  if (u.username || u.password) return "credentials_not_allowed";
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!h || h.startsWith("[") || h.includes(":")) return "ip_literal_not_allowed"; // IPv6
  if (h === "localhost" || /\.(localhost|local|internal|lan|home|corp|intranet)$/.test(h) || !h.includes(".")) return "private_host";
  if (privateIPv4(h)) return "private_host";
  return null;
}

export const EVENTS = ["order.confirmed", "order.cancelled", "order.expired", "sms.received", "device.activated", "device.revoked", "device.offline", "device.online", "device.health"] as const;
export type OrderEvent = (typeof EVENTS)[number];
