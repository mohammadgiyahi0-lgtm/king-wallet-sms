// نام بانک از روی «فرستنده‌ی پیامک» (ماژول خالص). جدول پیش‌فرض تقریبی است؛ مدیر در تنظیمات هر فرستنده را به نام دلخواه نگاشت می‌کند.
export const DEFAULT_BANKS: [string, string][] = [
  ["MELLAT", "بانک ملت"], ["MELLI", "بانک ملی"], ["SEPAH", "بانک سپه"], ["SADERAT", "بانک صادرات"], ["TEJARAT", "بانک تجارت"],
  ["PARSIAN", "بانک پارسیان"], ["PASARGAD", "بانک پاسارگاد"], ["SAMAN", "بانک سامان"], ["KESHAVARZI", "بانک کشاورزی"], ["REFAH", "بانک رفاه"],
  ["MASKAN", "بانک مسکن"], ["SINA", "بانک سینا"], ["KARAFARIN", "بانک کارآفرین"], ["SHAHR", "بانک شهر"], ["AYANDEH", "بانک آینده"],
  ["DEY", "بانک دی"], ["RESALAT", "بانک قرض‌الحسنه رسالت"], ["TOSEE", "بانک توسعه تعاون"], ["POSTBANK", "پست بانک"], ["BLUBANK", "بلو بانک"],
  ["EGHTESAD", "بانک اقتصاد نوین"], ["ENBANK", "بانک اقتصاد نوین"], ["GARDESHGARI", "بانک گردشگری"], ["IRANZAMIN", "بانک ایران زمین"], ["SARMAYEH", "بانک سرمایه"], ["HEKMAT", "بانک حکمت ایرانیان"],
];
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9\u0600-\u06FF]/g, "");

export type BankMap = Record<string, string>;
/** پاک‌سازی نگاشت مدیر: حداکثر ۶۰ مورد، کلید ≤۳۲ و نام ≤۴۰ نویسه. */
export function cleanBankMap(raw: unknown): BankMap {
  const out: BankMap = {}; if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 60)) {
    const key = norm(String(k)).slice(0, 32), name = String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40);
    if (key && name) out[key] = name;
  }
  return out;
}
/** نام بانک یا null. اولویت: نگاشت مدیر (دقیق، بعد شامل) ← جدول پیش‌فرض (طولانی‌ترین کلید اول). */
export function bankName(sender: string, custom?: unknown): string | null {
  const s = norm(sender); if (!s) return null;
  const c = cleanBankMap(custom);
  if (c[s]) return c[s];
  for (const k of Object.keys(c).sort((a, b) => b.length - a.length)) if (s.includes(k)) return c[k];
  for (const [k, v] of [...DEFAULT_BANKS].sort((a, b) => b[0].length - a[0].length)) if (s.includes(k)) return v;
  return null;
}
