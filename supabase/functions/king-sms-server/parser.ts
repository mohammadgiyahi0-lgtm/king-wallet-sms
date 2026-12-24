// پارسر پیامک بانکی — عمومی و محافظه‌کارانه: هر چیزِ مبهم null/unknown برمی‌گردد
// تا سرور آن را به «بررسی دستی» بفرستد (هرگز حدس مالی نمی‌زند).
// حتماً با نمونه‌های واقعی هر بانک تنظیم و در parser_test.ts اضافه شود.

export const normDigits = (s: string) =>
  s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

export type Parsed = {
  direction: "credit" | "debit" | "unknown";
  amount: number | null; // ریال
  balance: number | null; // ریال
  cardLast4: string | null;
};

function parseGeneric(t: string): Parsed {
  const credit = /واریز|deposit|credit/i.test(t), debit = /برداشت|خرید|withdraw|debit/i.test(t);
  let direction: Parsed["direction"] = credit && !debit ? "credit" : debit && !credit ? "debit" : "unknown";
  if (direction === "unknown" && !(credit && debit)) {
    if (/\+\s?\d/.test(t)) direction = "credit";
    else if (/(^|\s)-\s?\d/.test(t)) direction = "debit";
  }
  let amount: number | null = null, balance: number | null = null;
  for (const m of t.matchAll(/\d{1,3}(?:,\d{3})+|\d{4,}/g)) {
    const i = m.index!, end = i + m[0].length;
    const pre = t[i - 1] ?? "", post = t[end] ?? "";
    if (/[\/:]/.test(pre) || /[\/:]/.test(post)) continue; // تاریخ و ساعت
    if (/^-[\d*•]/.test(t.slice(end, end + 2)) || (pre === "-" && /\d/.test(t[i - 2] ?? ""))) continue; // بخش‌های شماره کارت
    const before = t.slice(Math.max(0, i - 16), i), after = t.slice(end, end + 8);
    const n = Number(m[0].replace(/,/g, "")) * (/تومان|toman/i.test(after) ? 10 : 1); // ذخیره به ریال
    if (/(مانده|موجودی|balance)[^\d]*$/i.test(before)) { balance ??= n; continue; }
    if (/(کارت|card|[*•x])[\s:.\-]*$/i.test(before)) continue; // خودِ شماره کارت
    amount ??= n;
  }
  const cardLast4 = t.match(/[*•]{2,}\D{0,3}(\d{4})(?!\d)/)?.[1] ??
    t.match(/x{2,}\D{0,3}(\d{4})(?!\d)/i)?.[1] ??
    t.match(/(?:کارت|card)\D{0,6}(\d{4})(?![\d*•-])/i)?.[1] ?? null;
  return { direction, amount, balance, cardLast4 };
}

// ---------------------------------------------------------------------
// قوانین اختصاصی هر فرستنده (تنظیم‌شده از داشبورد؛ بدون نیاز به تغییر کد)
// هر کلید اختیاری است؛ اگر داده شود «مرجع» است و جایگزین حدس عمومی می‌شود (در صورت عدم تطابق → null).
//   credit / debit : عبارت شناسایی واریز / برداشت
//   amount / balance / card : regex با گروه اول = عدد (card = ۴ رقم آخر)
//   toman : اگر در متن بود، مبلغ تومان است و ×۱۰ می‌شود
// ---------------------------------------------------------------------
export type Rules = { credit?: string; debit?: string; amount?: string; balance?: string; card?: string; toman?: string };
const RULE_KEYS = ["credit", "debit", "amount", "balance", "card", "toman"];

export function validateRules(r: unknown): string | null {
  if (!r || typeof r !== "object" || Array.isArray(r)) return "rules must be an object";
  for (const [k, v] of Object.entries(r as Record<string, unknown>)) {
    if (!RULE_KEYS.includes(k)) return `unknown key: ${k}`;
    if (typeof v !== "string" || !v || v.length > 200) return `${k}: must be a non-empty string up to 200 chars`;
    try { new RegExp(v, "i"); } catch { return `${k}: invalid regex`; }
  }
  return null;
}

const num = (x?: string) => {
  if (!x) return null;
  const n = Number(normDigits(x).replace(/[,.٬\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function parseSms(text: string, rules?: Rules): Parsed {
  const t = normDigits(text);
  const g = parseGeneric(t);
  if (!rules || !Object.keys(rules).length) return g;
  const re = (k: keyof Rules) => (rules[k] ? new RegExp(rules[k]!, "i") : null);
  const out: Parsed = { ...g };
  if (rules.credit || rules.debit) {
    const c = !!re("credit")?.test(t), d = !!re("debit")?.test(t);
    out.direction = c && !d ? "credit" : d && !c ? "debit" : "unknown";
  }
  const mult = rules.toman && re("toman")!.test(t) ? 10 : 1;
  if (rules.amount) { const a = num(t.match(re("amount")!)?.[1]); out.amount = a ? a * mult : null; }
  if (rules.balance) { const b = num(t.match(re("balance")!)?.[1]); out.balance = b ? b * mult : null; }
  if (rules.card) { const c = t.match(re("card")!)?.[1]; out.cardLast4 = c && /^\d{4}$/.test(c) ? c : null; }
  return out;
}
