// کد فعال‌سازی اختصاصی ربات — منطق خالص (بدون دیتابیس).
// قالب: KS-XXXX-XXXX-XXXX (۱۲ نویسه‌ی تصادفی از الفبای بدون حروف مبهم ≈ ۶۰ بیت). فقط هش (SHA-256) نگه‌داری می‌شود.
export const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // ۳۱ نویسه؛ بدون 0 O 1 I L
export const CODE_LEN = 12;
export const DEFAULT_TTL_HOURS = 72;
export const TTL_MAX_HOURS = 720;

/** تولید کد؛ rand برای تست تزریق می‌شود (باید Uint8Array تصادفی پر کند). */
export function genActivationCode(rand: (a: Uint8Array) => Uint8Array = (a) => crypto.getRandomValues(a)): string {
  let s = "";
  while (s.length < CODE_LEN) {
    for (const b of rand(new Uint8Array(32))) {
      if (b < 248 && s.length < CODE_LEN) s += ALPHABET[b % 31]; // 248 = 31×8 → بدون سوگیری
    }
  }
  return formatCode(s);
}

export const formatCode = (raw12: string) => `KS-${raw12.slice(0, 4)}-${raw12.slice(4, 8)}-${raw12.slice(8, 12)}`;

/** ورودی کاربر → شکل کانونی «KS»+۱۲ نویسه (برای هش)، یا null اگر کد فعال‌سازی نیست. فاصله، خط‌تیره و حروف کوچک مجازند. */
export function normalizeActivation(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  let s = input.toUpperCase().replace(/[\s\-_]/g, "");
  if (s.length === CODE_LEN) s = "KS" + s; // بدون پیشوند هم پذیرفته می‌شود
  if (s.length !== CODE_LEN + 2 || !s.startsWith("KS")) return null;
  for (const ch of s.slice(2)) if (!ALPHABET.includes(ch)) return null;
  return s;
}

export const ttlHoursOk = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= TTL_MAX_HOURS;
export const botUsernameOk = (v: unknown) => typeof v === "string" && /^@?[A-Za-z0-9_]{5,32}$/.test(v);
export const cleanBotUsername = (v: string) => v.replace(/^@/, "");
/** برچسب مشتری/سفارش که ربات می‌دهد: کوتاه و بدون نویسه‌ی کنترلی. */
export const labelOk = (v: unknown) => typeof v === "string" && v.length >= 1 && v.length <= 80 && !/[\u0000-\u001f\u007f]/.test(v);

export type CodeState = "unused" | "used" | "expired" | "revoked";
export function codeState(row: { used_at?: string | null; revoked_at?: string | null; expires_at: string }, nowMs: number): CodeState {
  if (row.revoked_at) return "revoked";
  if (row.used_at) return "used";
  return Date.parse(row.expires_at) > nowMs ? "unused" : "expired";
}
