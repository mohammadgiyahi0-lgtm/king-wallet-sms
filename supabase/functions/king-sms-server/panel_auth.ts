// ورود مدیران پنل با «شماره موبایل + کد مدیر» — ماژول خالص (بدون دیتابیس) و قابل‌تست.
// کد مدیر هرگز ذخیره نمی‌شود؛ فقط PBKDF2-SHA256 با salt اختصاصی. نشست = توکن امضاشده با HMAC (قالب در makeSession).
import { hmacHex } from "./webhook.ts";

export const ITERATIONS = 150_000;
export const SESSION_TTL_SEC = 12 * 3600;
export const MAX_FAILS = 5;
export const LOCK_MINUTES = 15;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // بدون حروف شبیه (I, L, O, 0, 1)
export const ROLES = ["owner", "shop_admin", "operator", "viewer"] as const;
const te = new TextEncoder();
const toHex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));

/** شماره ایرانی (ارقام فارسی/عربی، +98، 0098، فاصله و خط‌تیره) → 09xxxxxxxxx یا null. */
export function normalizePhone(raw: unknown): string | null {
  let s = String(raw ?? "").trim()
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\s\-().]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("0098")) s = s.slice(4); else if (s.startsWith("98")) s = s.slice(2);
  if (/^9\d{9}$/.test(s)) s = "0" + s;
  return /^09\d{9}$/.test(s) ? s : null;
}

export function maskPhone(p: string): string { return p.length === 11 ? p.slice(0, 4) + "***" + p.slice(7) : "***"; }

/** کد ساخته‌شده: AD-XXXX-XXXX-XXXX (۱۲ نویسه‌ی تصادفی، ≈۶۰ بیت). rand برای تست تزریق می‌شود. */
export function genAdminCode(rand: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  let c = ""; while (c.length < 12) for (const b of rand(24)) { if (b < 248 && c.length < 12) c += ALPHABET[b % ALPHABET.length]; } // 248 = 31×8 → بدون سوگیری
  return `AD-${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`;
}

/** شکل استاندارد کد برای هش: کد ساخته‌شده بدون حساسیت به حروف/خط‌تیره؛ کد دلخواه دقیقاً همان‌که هست. */
export function canonCode(raw: unknown): string {
  const s = String(raw ?? "").trim();
  const n = s.toUpperCase().replace(/[\s-]/g, "");
  return new RegExp(`^AD[${ALPHABET}]{12}$`).test(n) ? n : s;
}

/** کد دلخواه مدیر: ۱۰ تا ۶۴ نویسه و دست‌کم ۶ نویسه‌ی متفاوت. */
export function customCodeOk(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const s = raw.trim();
  return s.length >= 10 && s.length <= 64 && new Set(s).size >= 6;
}

async function pbkdf2(secret: string, salt: Uint8Array, iterations: number): Promise<string> {
  const k = await crypto.subtle.importKey("raw", te.encode(secret), "PBKDF2", false, ["deriveBits"]);
  return toHex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, k, 256));
}

export async function hashCode(raw: unknown, salt: Uint8Array = crypto.getRandomValues(new Uint8Array(16)), iterations = ITERATIONS): Promise<string> {
  return `pbkdf2$${iterations}$${toHex(salt)}$${await pbkdf2(canonCode(raw), salt, iterations)}`;
}

/** مقایسه‌ی زمان‌ثابت. قالب نامعتبر = false. */
export async function verifyCode(raw: unknown, stored: string | null | undefined): Promise<boolean> {
  const p = String(stored ?? "").split("$");
  if (p.length !== 4 || p[0] !== "pbkdf2") return false;
  const it = Number(p[1]); if (!Number.isInteger(it) || it < 1000 || it > 1_000_000) return false;
  const got = await pbkdf2(canonCode(raw), fromHex(p[2]), it);
  if (got.length !== p[3].length) return false;
  let d = 0; for (let i = 0; i < got.length; i++) d |= got.charCodeAt(i) ^ p[3].charCodeAt(i);
  return d === 0;
}

/** برای یکسان‌کردن زمان پاسخ وقتی شماره‌ای وجود ندارد (جلوگیری از شمارش شماره‌های مدیر). */
export const DUMMY_HASH = `pbkdf2$${ITERATIONS}$${"00".repeat(16)}$${"00".repeat(32)}`;

/** نسخه‌ی کد = ۸ نویسه از هش؛ با تغییر کد، همه‌ی نشست‌های قبلی باطل می‌شوند. */
export const codeVersion = (stored: string): string => (stored.split("$")[3] ?? "").slice(0, 8);

/** قالب: ps1.<adminId>.<exp>.<cv>.<hmac>   (adminId = uuid) */
export async function makeSession(key: string, adminId: string, cv: string, nowMs = Date.now(), ttlSec = SESSION_TTL_SEC): Promise<string> {
  const body = `ps1.${adminId}.${Math.floor(nowMs / 1000) + ttlSec}.${cv}`;
  return `${body}.${await hmacHex(key, "panel|" + body)}`;
}

export async function parseSession(key: string, token: string, nowMs = Date.now()): Promise<{ adminId: string; cv: string } | null> {
  const p = String(token ?? "").split(".");
  if (p.length !== 5 || p[0] !== "ps1") return null;
  const exp = Number(p[2]); if (!Number.isFinite(exp) || exp * 1000 < nowMs) return null;
  const want = await hmacHex(key, `panel|${p[0]}.${p[1]}.${p[2]}.${p[3]}`);
  if (want.length !== p[4].length) return null;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ p[4].charCodeAt(i);
  return d === 0 ? { adminId: p[1], cv: p[3] } : null;
}

/** قفل موقت پس از MAX_FAILS شکست پشت‌سرهم. */
export function lockState(row: { failed_count?: number | null; locked_until?: string | null }, nowMs = Date.now()): { locked: boolean; retryMin: number } {
  const t = row.locked_until ? Date.parse(row.locked_until) : 0;
  return t > nowMs ? { locked: true, retryMin: Math.ceil((t - nowMs) / 60000) } : { locked: false, retryMin: 0 };
}
/** وضعیت بعد از یک شکست جدید. */
export function afterFail(row: { failed_count?: number | null }, nowMs = Date.now()): { failed_count: number; locked_until: string | null } {
  const n = (Number(row.failed_count) || 0) + 1;
  return n >= MAX_FAILS ? { failed_count: 0, locked_until: new Date(nowMs + LOCK_MINUTES * 60000).toISOString() } : { failed_count: n, locked_until: null };
}
