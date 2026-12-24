// جستجو، گفتگوها، آمار مقایسه و خروجی CSV (ماژول‌های خالص برای پنل مدیریت)
export const normQ = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٬،\s]+/g, " ").toLowerCase().trim();
const latin = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
/** همه‌ی عددهای متن (با حذف جداکننده‌ی هزارگان): «1,550,000» ← «1550000». */
const numTokens = (t: string) => [...latin(t).matchAll(/\d[\d,٬.]*/g)].map((m) => m[0].replace(/[,٬.]/g, ""));
/** آیا متن (قبلاً ماسک‌شده) پرسش را دارد؟ پرسش عددی فقط با یک «عدد کامل» (مبلغ/۴ رقم کارت) تطبیق می‌خورد، نه تکه‌ای از عدد دیگر (۵۵۰۰۰ داخل ۱٬۵۵۰٬۰۰۰ نیست). */
export function textMatches(text: string, q: string): boolean {
  const nq = normQ(q); if (!nq) return true;
  const digits = nq.replace(/\s/g, "");
  if (/^\d+$/.test(digits)) return numTokens(text).includes(digits) || normQ(text).includes(nq);
  return normQ(text).includes(nq);
}
export function snippet(text: string, q: string, width = 70): string {
  const t = text.replace(/\s+/g, " ").trim(); if (!q.trim()) return t.slice(0, width * 2);
  const i = t.toLowerCase().indexOf(normQ(q)); if (i < 0) return t.slice(0, width * 2);
  const a = Math.max(0, i - width), b = Math.min(t.length, i + q.length + width);
  return (a > 0 ? "…" : "") + t.slice(a, b) + (b < t.length ? "…" : "");
}
// ---- CSV امن (جلوگیری از CSV/Formula injection در Excel و Sheets)
export const csvCell = (v: unknown): string => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (headers: string[], rows: unknown[][]) => "\uFEFF" + [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

type Row = { sender: string; status: string; match_result?: string | null; parsed_amount?: number | string | null; received_at: string; server_received_at?: string | null; direction?: string | null; device_id?: string | null; shop_id?: string | null };
export const AUTO_RATE_KEYS = ["matched", "manual"];

export function groupThreads(rows: Row[], nameOf: (s: string) => string | null) {
  const m = new Map<string, { sender: string; bank: string | null; count: number; credit: number; confirmed_amount: number; review: number; last_at: string }>();
  for (const r of rows) {
    const k = r.sender.toUpperCase(); let g = m.get(k);
    if (!g) m.set(k, g = { sender: r.sender, bank: nameOf(r.sender), count: 0, credit: 0, confirmed_amount: 0, review: 0, last_at: r.received_at });
    g.count++; if (r.direction === "credit") g.credit++; if (r.status === "needs_review") g.review++;
    if (r.status === "confirmed") g.confirmed_amount += Number(r.parsed_amount ?? 0);
    if (r.received_at > g.last_at) g.last_at = r.received_at;
  }
  return [...m.values()].sort((a, b) => (a.last_at < b.last_at ? 1 : -1));
}

export type Stat = { key: string; label: string; count: number; confirmed: number; confirmed_amount: number; auto_rate: number | null; review: number; avg_lag_sec: number | null };
/** آمار مقایسه بر اساس کلید دلخواه (فرستنده/دستگاه/فروشگاه). تأخیر = رسیدن به سرور − زمان پیامک؛ بیش از ۱ ساعت (صف آفلاین) در میانگین نمی‌آید. */
export function compareStats(rows: Row[], keyOf: (r: Row) => string | null, labelOf: (k: string) => string): Stat[] {
  const m = new Map<string, { n: number; conf: number; amt: number; matched: number; manual: number; review: number; unmatched: number; lag: number[] }>();
  for (const r of rows) {
    const k = keyOf(r); if (!k) continue;
    const g = m.get(k) ?? { n: 0, conf: 0, amt: 0, matched: 0, manual: 0, review: 0, unmatched: 0, lag: [] }; m.set(k, g);
    g.n++; if (r.status === "confirmed") { g.conf++; g.amt += Number(r.parsed_amount ?? 0); }
    if (r.status === "needs_review") g.review++;
    // هر پیامک فقط در یک دسته‌ی مخرج می‌آید (وگرنه «بررسی‌دستی + سفارش‌نیافته» دوبار شمرده می‌شود)
    if (r.match_result === "matched") g.matched++; else if (r.match_result === "manual") g.manual++; else if (r.status === "needs_review" || r.match_result === "unmatched") g.unmatched++;
    if (r.server_received_at) { const l = (+new Date(r.server_received_at) - +new Date(r.received_at)) / 1000; if (l >= 0 && l <= 3600) g.lag.push(l); }
  }
  return [...m.entries()].map(([k, g]) => {
    const den = g.matched + g.manual + g.unmatched;
    return { key: k, label: labelOf(k), count: g.n, confirmed: g.conf, confirmed_amount: g.amt, auto_rate: den ? Math.round((g.matched / den) * 1000) / 10 : null, review: g.review, avg_lag_sec: g.lag.length ? Math.round(g.lag.reduce((a, b) => a + b, 0) / g.lag.length) : null };
  }).sort((a, b) => b.count - a.count);
}
