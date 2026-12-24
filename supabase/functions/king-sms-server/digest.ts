// گزارش روزانه/هفتگی تلگرام (ماژول خالص: از آمار آماده، متن می‌سازد).
export type DigestStats = {
  name: string; kind: "daily" | "weekly"; money: (n: number) => string;
  sms: { total: number; confirmed: number; confirmed_amount: number; needs_review: number; duplicate: number; suspicious: number; unmatched: number; matched?: number; manual?: number };
  orders: { created: number; confirmed: number; expired: number; cancelled: number; pending: number };
  review_total: number; devices: { active: number; offline: number; bad_health: number };
  days?: { date: string; confirmed_amount: number; confirmed: number }[]; // فقط هفتگی
  hours?: number[]; // ۲۴ عدد: تعداد پرداخت تأییدشده در هر ساعت (وقت تهران)
  prev_amount?: number; // فروش تأییدشده‌ی دوره‌ی قبل (هفته‌ی قبل) برای مقایسه
  score?: number; score_grade?: string; // نمره‌ی سلامت فروشگاه از ۱۰۰
  medals?: string[]; // فقط هفتگی
};
const fa = (n: number) => String(Math.round(n)).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
const pct = (a: number, b: number) => (b > 0 ? `${fa((a / b) * 100)}٪` : "—");

/** ساعت‌های اوج: بیشترین پرداخت‌ها؛ فقط ساعت‌های دارای پرداخت. خروجی مثل «۲۰:۰۰–۲۱:۰۰ (۱۲)». */
export function peakHours(hours: number[], top = 3): string[] {
  const p = (h: number) => String(h).padStart(2, "0").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
  return hours.map((n, h) => ({ n, h })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.h - b.h).slice(0, top)
    .map((x) => `${p(x.h)}:۰۰–${p((x.h + 1) % 24)}:۰۰ (${fa(x.n)})`);
}
/** درصد تطبیق خودکار = تأیید خودکار ÷ همه‌ی پرداخت‌هایی که باید به سفارش می‌خوردند (خودکار + دستی + منتظر بررسی + بدون سفارش). */
export function autoMatchRate(s: DigestStats["sms"]): number | null {
  if (s.matched === undefined) return null;
  const all = s.matched + (s.manual ?? 0) + s.needs_review + s.unmatched;
  return all > 0 ? (s.matched / all) * 100 : null;
}

export function buildDigest(s: DigestStats): string {
  const L: string[] = [];
  L.push(`${s.kind === "weekly" ? "🗓 <b>گزارش هفتگی" : "📈 <b>گزارش روزانه"} — ${esc(s.name)}</b>`);
  L.push(`💰 فروش تأییدشده: <b>${s.money(s.sms.confirmed_amount)}</b> (${fa(s.sms.confirmed)} پرداخت)`);
  const closed = s.orders.confirmed + s.orders.expired + s.orders.cancelled;
  L.push(`🧾 سفارش: ${fa(s.orders.created)} ساخته · ${fa(s.orders.confirmed)} پرداخت‌شده · ${fa(s.orders.expired)} منقضی · ${fa(s.orders.cancelled)} لغو${closed ? ` — نرخ پرداخت ${pct(s.orders.confirmed, closed)}` : ""}`);
  if (s.orders.pending) L.push(`⏳ در انتظار پرداخت: ${fa(s.orders.pending)}`);
  L.push(`💬 پیامک: ${fa(s.sms.total)} دریافت · ${fa(s.sms.unmatched)} بدون سفارش · ${fa(s.sms.duplicate)} تکراری`);
  const warn: string[] = [];
  if (s.sms.suspicious) warn.push(`🚨 ${fa(s.sms.suspicious)} پیامک مشکوک/جعلی`);
  if (s.review_total) warn.push(`⚠️ ${fa(s.review_total)} مورد نیازمند بررسی دستی`);
  if (s.devices.offline) warn.push(`🔴 ${fa(s.devices.offline)} از ${fa(s.devices.active)} گوشی آفلاین`);
  if (s.devices.bad_health) warn.push(`🔋 ${fa(s.devices.bad_health)} گوشی با مشکل سلامت`);
  L.push(warn.length ? warn.join("\n") : "✅ هیچ مشکلی ثبت نشده.");
  if (s.kind === "weekly" && s.days?.length) {
    const best = s.days.reduce((a, b) => (b.confirmed_amount > a.confirmed_amount ? b : a));
    const sum = s.days.reduce((a, d) => a + d.confirmed_amount, 0);
    L.push(`\n📊 میانگین روزانه: ${s.money(sum / s.days.length)}`);
    if (best.confirmed_amount > 0) L.push(`🏆 بهترین روز: ${best.date} — ${s.money(best.confirmed_amount)} (${fa(best.confirmed)} پرداخت)`);
  }
  const hrs = s.hours ? peakHours(s.hours) : [];
  if (hrs.length) L.push(`⏰ ساعات اوج پرداخت: ${hrs.join("، ")}`);
  const rate = autoMatchRate(s.sms);
  if (rate !== null) L.push(`🎯 درصد تطبیق خودکار: <b>${fa(rate)}٪</b>${s.sms.matched ? ` — ${fa(s.sms.matched)} پرداخت بدون دخالت انسان تأیید شد 🤖` : ""}`);
  if (s.kind === "weekly" && s.prev_amount !== undefined && s.prev_amount > 0) {
    const ch = ((s.sms.confirmed_amount - s.prev_amount) / s.prev_amount) * 100;
    L.push(`${ch >= 0 ? "📈" : "📉"} نسبت به هفته‌ی قبل: <b>${ch >= 0 ? "+" : "−"}${fa(Math.abs(ch))}٪</b>`);
  }
  if (s.score !== undefined) L.push(`🧭 نمره‌ی سلامت فروشگاه: <b>${fa(s.score)} از ۱۰۰</b> (${s.score_grade ?? ""})`);
  if (s.kind === "weekly" && s.medals?.length) L.push(`🏅 مدال‌ها: ${s.medals.join(" · ")}`);
  return L.join("\n");
}
