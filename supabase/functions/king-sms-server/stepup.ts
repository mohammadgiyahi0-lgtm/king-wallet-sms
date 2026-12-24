// توکن کوتاه‌مدت «تأیید مجدد هویت» (Step-up) برای عملیات حساس داشبورد — بدون ذخیره در دیتابیس (امضاشده با HMAC).
// قالب: <userId>.<exp(ثانیه)>.<nonce>.<hmac-hex>
import { hmacHex } from "./webhook.ts";

export const STEPUP_TTL_SEC = 600;

export async function makeStepupToken(key: string, userId: string, nowMs = Date.now(), ttlSec = STEPUP_TTL_SEC): Promise<string> {
  const nonce = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const body = `${userId}.${Math.floor(nowMs / 1000) + ttlSec}.${nonce}`;
  return `${body}.${await hmacHex(key, "stepup|" + body)}`;
}

/** درست و متعلق به همین کاربر و منقضی‌نشده؟ */
export async function verifyStepupToken(key: string, token: string, userId: string, nowMs = Date.now()): Promise<boolean> {
  const p = String(token ?? "").split(".");
  if (p.length !== 4 || p[0] !== userId) return false;
  const exp = Number(p[1]);
  if (!Number.isFinite(exp) || exp * 1000 < nowMs) return false;
  const want = await hmacHex(key, `stepup|${p[0]}.${p[1]}.${p[2]}`);
  if (want.length !== p[3].length) return false;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ p[3].charCodeAt(i);
  return d === 0;
}
