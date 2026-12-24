// منطق خالص تصمیم‌گیری برای تأیید پرداخت (بدون دیتابیس) — قابل تست مستقل.
// قانون طلایی: فقط وقتی «confirm: true» برمی‌گردد که همه شرایط امن برقرار باشد؛ هر ابهامی → بررسی دستی.

export type SmsLike = {
  direction: string;
  parsed_amount: number | null;
  parsed_card_last4: string | null;
  parsed_balance: number | null;
};
export type OrderLike = { id: string; card_last4: string | null };
export type Decision = {
  status: "confirmed" | "needs_review" | "recorded";
  result: string;
  orderId: string | null;
  confirm: boolean; // آیا سرور اجازه دارد confirm_order را صدا بزند؟
};

/**
 * @param candidates سفارش‌های «در انتظار» هم‌مبلغ که در بازه زمانی معتبرند
 * @param history وضعیت سفارش‌های غیرفعال هم‌مبلغ در ۷ روز اخیر (فقط وقتی candidates خالی است مهم است)
 * @param baseline آخرین مانده شناخته‌شده‌ی همان کارت (یا null)
 * @param overCandidates سفارش‌های «در انتظار» با مبلغ کمتر از واریز که کارت‌شان با کارت پیامک یکی است (برای تشخیص واریز اضافه)
 */
export function decide(
  sms: SmsLike,
  candidates: OrderLike[],
  history: string[],
  baseline: number | null,
  requireBalance: boolean,
  maxAutoAmount = 0, // سقف مبلغ تأیید خودکار (ریال)؛ ۰ = بدون سقف
  overCandidates: OrderLike[] = [],
  trust?: { review: boolean; limitResult: string }, // سیاست امتیاز اعتماد مشتری (smart_trust)؛ بدون آن رفتار قبلی
): Decision {
  const d = (status: Decision["status"], result: string, orderId: string | null = null, confirm = false): Decision =>
    ({ status, result, orderId, confirm });

  if (sms.direction === "debit") return d("recorded", "not_credit");
  if (sms.direction !== "credit" || !sms.parsed_amount) return d("needs_review", "unparsed");

  if (!candidates.length) {
    if (history.includes("confirmed")) return d("needs_review", "possible_duplicate_payment");
    // واریز اضافه: دقیقاً یک سفارش در انتظار با مبلغ کمتر و همان کارت → هرگز خودکار تأیید نمی‌شود؛ تصمیم (تأیید/بازگشت وجه) دستی است
    if (overCandidates.length === 1) return d("needs_review", "overpaid", overCandidates[0].id);
    return d(
      "needs_review",
      history.includes("cancelled") ? "order_cancelled" : history.includes("expired") ? "order_expired" : "unmatched",
    );
  }
  if (candidates.length > 1) return d("needs_review", "ambiguous_orders");

  const o = candidates[0];
  if (o.card_last4) { // اگر سفارش ۴ رقم کارت دارد، بررسی کارت الزامی است
    if (!sms.parsed_card_last4) return d("needs_review", "card_unverifiable", o.id);
    if (o.card_last4 !== sms.parsed_card_last4) return d("needs_review", "card_mismatch", o.id);
  }
  if (requireBalance) { // کنترل مانده بانکی: مانده قبلی + مبلغ = مانده جدید
    if (sms.parsed_balance == null || baseline == null || baseline + sms.parsed_amount !== sms.parsed_balance) {
      return d("needs_review", "balance_check_failed", o.id);
    }
  }
  if (trust?.review) return d("needs_review", "trust_review", o.id); // مشتری پرخطر: همیشه دستی
  if (maxAutoAmount > 0 && sms.parsed_amount > maxAutoAmount) return d("needs_review", trust?.limitResult ?? "amount_over_limit", o.id); // مبلغ بالا همیشه دستی
  return d("confirmed", "matched", o.id, true);
}
