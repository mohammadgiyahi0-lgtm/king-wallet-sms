// TOTP (RFC 6238، HMAC-SHA1، ۶ رقم، گام ۳۰ ثانیه) برای احراز هویت دومرحله‌ای داشبورد — ماژول خالص.
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(b: Uint8Array): string {
  let bits = 0, val = 0, out = "";
  for (const x of b) { val = (val << 8) | x; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
export function base32Decode(s: string): Uint8Array {
  const clean = s.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0, val = 0; const out: number[] = [];
  for (const c of clean) {
    const i = B32.indexOf(c); if (i < 0) throw new Error("bad_base32");
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Uint8Array.from(out);
}

export const newTotpSecret = () => base32Encode(crypto.getRandomValues(new Uint8Array(20)));

export async function hotp(secret: Uint8Array, counter: number): Promise<string> {
  const msg = new Uint8Array(8); let c = counter;
  for (let i = 7; i >= 0; i--) { msg[i] = c % 256; c = Math.floor(c / 256); }
  const k = await crypto.subtle.importKey("raw", secret as BufferSource, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", k, msg));
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

export const totpStep = (nowMs: number) => Math.floor(nowMs / 30000);

/**
 * بررسی کد. خروجی: شماره‌ی گام تطبیق‌یافته یا null.
 * lastStep: آخرین گام مصرف‌شده؛ گام‌های ≤ آن رد می‌شوند (جلوگیری از استفاده‌ی مجدد یک کد).
 * window: تحمل اختلاف ساعت (±گام).
 */
export async function verifyTotp(secretB32: string, code: string, nowMs = Date.now(), lastStep = 0, window = 1): Promise<number | null> {
  const c = String(code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const key = base32Decode(secretB32), cur = totpStep(nowMs);
  for (let s = cur - window; s <= cur + window; s++) {
    if (s <= lastStep) continue;
    const want = await hotp(key, s);
    let d = 0; for (let i = 0; i < 6; i++) d |= want.charCodeAt(i) ^ c.charCodeAt(i);
    if (d === 0) return s;
  }
  return null;
}

export const otpauthUri = (issuer: string, account: string, secretB32: string) =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
