// منطق خالص «ویژگی‌های هوشمند»: راهنمای هوشمند (توضیح مشکل)، نمره‌ی سلامت، مدال‌ها، شب‌پاس و گوشی پشتیبان.
// بدون دیتابیس و بدون هوش مصنوعی خارجی: همه‌چیز قاعده‌محور و قابل تست است.
const fa = (n: number) => String(Math.round(n)).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
const faMoney = (n: number) => `${Math.round(n).toLocaleString("en-US").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d])} ریال`;

// ---------- ۲) راهنمای هوشمند ----------
export type PendingOrder = { id: string; short_id: string; expected_amount: number; ref?: string | null; shop_id?: string };
/** نزدیک‌ترین سفارش در انتظار به مبلغ پیامک (تا ۲۰٪ اختلاف)؛ مبلغ نامعلوم = null. */
export function nearestOrder(amount: number | null | undefined, orders: PendingOrder[]): { order: PendingOrder; diff: number } | null {
  const a = Number(amount); if (!Number.isFinite(a) || a <= 0) return null;
  let best: { order: PendingOrder; diff: number } | null = null;
  for (const o of orders) { const diff = Math.abs(Number(o.expected_amount) - a); if (diff <= a * 0.2 && (!best || diff < best.diff)) best = { order: o, diff }; }
  return best;
}

export type EyeInput = { status: string; match_result: string | null; code: string; parsed_amount: number | null };
export type Eye = { title_fa: string; reason_fa: string; actions_fa: string[]; suggest_order?: { id: string; short_id: string; expected_amount: number; diff: number } };

/** توضیح انسانی «چرا گیر کرده و چه کنم»؛ برای پیامک سالم null. */
export function explain(r: EyeInput, orders: PendingOrder[]): Eye | null {
  const near = nearestOrder(r.parsed_amount, orders);
  const sug = near ? { suggest_order: { id: near.order.id, short_id: near.order.short_id, expected_amount: Number(near.order.expected_amount), diff: near.diff } } : {};
  if (r.code === "fw_failed") return { title_fa: "به ربات نرسید", reason_fa: "پیامک درست پردازش شد ولی تحویل رویداد به ربات/وب‌هوک شکست خورد.", actions_fa: ["دکمه‌ی «🤖 ارسال دوباره» را بزنید.", "اگر دوباره شکست خورد، آدرس وب‌هوک و در دسترس‌بودن سرور ربات را بررسی کنید."] };
  if (r.code === "error" || r.status === "error") return { title_fa: "خطای پردازش", reason_fa: "هنگام تحلیل یا ثبت پیامک خطا رخ داده است.", actions_fa: ["متن خام را ببینید (در ممیزی ثبت می‌شود).", "اگر پرداخت واقعی است، دستی تأیید کنید یا از مشتری رسید بخواهید."] };
  switch (r.match_result) {
    case "suspicious": return { title_fa: "پیامک مشکوک/جعلی", reason_fa: "متن شبیه پیامک بانک است اما فرستنده یا لینکش با الگوی مجاز نمی‌خواند.", actions_fa: ["تأیید نکنید.", "از مشتری رسید یا تصویر برنامه‌ی بانک بخواهید.", "اگر جعلی است «رد» بزنید."] };
    case "card_mismatch": return { title_fa: "کارت نامنطبق", reason_fa: "۴ رقم آخر کارت پرداخت‌کننده با کارت ثبت‌شده در سفارش یکی نیست.", actions_fa: ["از مشتری بپرسید با کدام کارت پرداخت کرده.", "اگر خودش بود و دلیل منطقی داشت، تأیید دستی کنید."], ...sug };
    case "ambiguous_orders": return { title_fa: "چند سفارش هم‌مبلغ", reason_fa: "چند سفارش در انتظار دقیقاً همین مبلغ را داشتند و سیستم نتوانست یکی را انتخاب کند.", actions_fa: ["با ۴ رقم کارت یا ref مشتری سفارش درست را پیدا و تأیید دستی کنید.", "برای جلوگیری: در تنظیمات «مبلغ یکتا» را روی «همیشه» بگذارید."], ...sug };
    case "trust_review": return { title_fa: "مشتری پرخطر", reason_fa: "امتیاز اعتماد این مشتری پایین است (سابقه‌ی مشکل‌دار یا سفارش‌های رهاشده)؛ عمداً به انسان سپرده شد.", actions_fa: ["پرداخت را در برنامه‌ی بانک ببینید؛ در «مشتریان» دلیل امتیاز را بخوانید."], ...sug };
    case "trust_limit": return { title_fa: "بالاتر از سقف هوشمند مشتری", reason_fa: "برای این مشتری (جدید یا کم‌سابقه) سقف تأیید خودکار پایین‌تر از سقف عمومی است.", actions_fa: ["پرداخت را بررسی و دستی تأیید کنید؛ با تأییدهای بعدی اعتماد مشتری بالا می‌رود."], ...sug };
    case "amount_over_limit": return { title_fa: "بالاتر از سقف تأیید خودکار", reason_fa: "مبلغ از سقف تعیین‌شده برای تأیید خودکار بیشتر است؛ عمداً به انسان سپرده شده.", actions_fa: ["پرداخت را در برنامه‌ی بانک بررسی و دستی تأیید کنید."], ...sug };
    case "card_unverifiable": case "balance_check_failed": return { title_fa: "کنترل کارت/مانده ممکن نشد", reason_fa: "پیامک اطلاعات کافی برای اعتبارسنجی کارت یا مانده نداشت.", actions_fa: ["در برنامه‌ی بانک واریز را ببینید و دستی تأیید کنید."], ...sug };
    case "unmatched": return near
      ? { title_fa: "به سفارشی وصل نشد", reason_fa: `نزدیک‌ترین سفارش در انتظار «${near.order.short_id}» با مبلغ ${faMoney(Number(near.order.expected_amount))} است (اختلاف ${faMoney(near.diff)}). احتمالاً مشتری مبلغ دیگری واریز کرده است.`, actions_fa: ["از مشتری بپرسید همین سفارش را پرداخت کرده یا نه.", "اگر بله، با دکمه‌ی زیر به همان سفارش وصل کنید."], ...sug }
      : { title_fa: "به سفارشی وصل نشد", reason_fa: "هیچ سفارش در انتظاری با مبلغ نزدیک نیست؛ شاید سفارش منقضی/لغو شده یا پرداخت خارج از فروشگاه بوده.", actions_fa: ["از مشتری ref یا شماره سفارش بخواهید.", "فهرست سفارش‌های منقضی‌شده‌ی اخیر را ببینید."] };
  }
  if (r.code === "stuck_review" || r.status === "needs_review") return { title_fa: "منتظر تصمیم شما", reason_fa: "سیستم مطمئن نبود و تصمیم را به انسان سپرد.", actions_fa: ["متن خام را ببینید و تأیید یا رد کنید."], ...sug };
  if (r.code === "unprocessed") return { title_fa: "هنوز پردازش نشده", reason_fa: "پیامک رسیده ولی مرحله‌ی تحلیل تمام نشده.", actions_fa: ["چند دقیقه صبر کنید؛ اگر ماند، لاگ سرور و وضعیت cron را بررسی کنید."] };
  if (r.code === "fw_pending") return { title_fa: "تحویل به ربات در صف", reason_fa: "رویداد هنوز تحویل نشده و در حال تلاش مجدد است.", actions_fa: ["اگر زیاد طول کشید «🤖 ارسال دوباره» بزنید."] };
  return null;
}

// ---------- ۳) نمره‌ی سلامت ----------
export type ScoreIn = { active: number; online: number; bad_health: number; auto_rate: number | null; review_stuck: number };
export function healthScore(i: ScoreIn): { score: number; grade_fa: string } {
  const onlinePart = i.active > 0 ? Math.max(0, (i.online / i.active) * 40 - Math.min(15, i.bad_health * 5)) : 0;
  const matchPart = i.auto_rate === null ? 40 : Math.max(0, Math.min(100, i.auto_rate)) * 0.4; // بدون داده = بی‌طرف (جریمه نمی‌شود)
  const queuePart = Math.max(0, 20 - i.review_stuck * 7);
  const score = Math.round(Math.max(0, Math.min(100, onlinePart + matchPart + queuePart)));
  return { score, grade_fa: score >= 90 ? "عالی 🏆" : score >= 75 ? "خوب" : score >= 50 ? "نیازمند توجه" : "بحرانی 🚨" };
}

// ---------- ۶) مدال‌ها ----------
export type MedalIn = { confirmed_total: number; age_days: number; silence_alerts_30d: number; auto_rate: number | null; week_sms: number; score: number };
export function medals(m: MedalIn): string[] {
  const out: string[] = [];
  const tier = [10000, 1000, 100].find((t) => m.confirmed_total >= t);
  if (tier) out.push(`🏅 ${fa(tier)} پرداخت موفق`);
  if (m.age_days >= 30 && m.silence_alerts_30d === 0) out.push("🛡 ۳۰ روز بدون سکوت");
  if (m.auto_rate !== null && m.auto_rate >= 95 && m.week_sms >= 20) out.push("🎯 تطبیق خودکار ۹۵٪+");
  if (m.score >= 90) out.push("👑 نمره‌ی سلامت ۹۰+");
  return out;
}

// ---------- ۵) شب‌پاس ----------
/** ساعت تهران ۲۳ تا ۰۷ = شب. */
export const isNightHour = (h: number) => h >= 23 || h < 7;

// ---------- ۴) گوشی پشتیبان ----------
export type FoDev = { id: string; name: string; is_backup: boolean; is_active: boolean; online: boolean; silent: boolean; health_status?: string | null };
const healthy = (d: FoDev) => d.is_active && d.online && !d.silent && d.health_status !== "bad";
/** failover فعال = همه‌ی گوشی‌های اصلیِ فعال افتاده‌اند و دست‌کم یک پشتیبانِ سالم آنلاین است. */
export function failoverState(devs: FoDev[]): { active: boolean; backup?: FoDev; down: FoDev[] } {
  const primaries = devs.filter((d) => d.is_active && !d.is_backup), backups = devs.filter((d) => d.is_backup && healthy(d));
  if (!primaries.length || !backups.length) return { active: false, down: [] };
  const down = primaries.filter((d) => !healthy(d));
  return down.length === primaries.length ? { active: true, backup: backups[0], down } : { active: false, down };
}
