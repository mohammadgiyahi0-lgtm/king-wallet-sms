// پشتیبان‌گیری/بازگردانی پیکربندی (ماژول خالص). عمداً شامل هیچ رازی نیست:
// بدون کلید API، secret وب‌هوک، توکن دستگاه، هش کد مدیران، متن پیامک یا سفارش.
export const FORMAT = "king-sms-backup", VERSION = 1;
export const MAX = { settings: 300, shops: 100, senders: 200 };
const RUNTIME_PREFIX = ["last_"]; // وضعیت اجرایی (آخرین گزارش و …) نه پیکربندی

export type BackupShop = { name: string; is_active: boolean; bot_username: string | null; forward_sms: boolean; forward_body: boolean; sales_mode: string };
export type Backup = { format: string; version: number; created_at: string; server_version: string; settings: Record<string, unknown>; shops: BackupShop[]; allowed_senders: { sender: string; label: string | null }[] };

export function buildBackup(i: { settings: { key: string; value: unknown }[]; shops: any[]; senders: { sender: string; label?: string | null }[]; serverVersion: string; now?: string }): Backup {
  return {
    format: FORMAT, version: VERSION, created_at: i.now ?? new Date().toISOString(), server_version: i.serverVersion,
    settings: Object.fromEntries(i.settings.filter((s) => !RUNTIME_PREFIX.some((p) => s.key.startsWith(p))).map((s) => [s.key, s.value])),
    shops: i.shops.map((s) => ({ name: String(s.name), is_active: s.is_active !== false, bot_username: s.bot_username ?? null, forward_sms: s.forward_sms !== false, forward_body: s.forward_body === true, sales_mode: s.sales_mode ?? "auto" })),
    allowed_senders: i.senders.map((s) => ({ sender: String(s.sender), label: s.label ?? null })),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** ورودی نامطمئن فایل پشتیبان → ساختار پاک‌سازی‌شده یا خطا. هر فیلد ناشناس دور ریخته می‌شود. */
export function parseBackup(raw: unknown): { ok: true; backup: Backup } | { ok: false; error: string } {
  if (!isObj(raw) || raw.format !== FORMAT) return { ok: false, error: "not_a_backup" };
  if (typeof raw.version !== "number" || raw.version > VERSION || raw.version < 1) return { ok: false, error: "unsupported_version" };
  if (!isObj(raw.settings) || !Array.isArray(raw.shops) || !Array.isArray(raw.allowed_senders)) return { ok: false, error: "malformed" };
  if (Object.keys(raw.settings).length > MAX.settings || raw.shops.length > MAX.shops || raw.allowed_senders.length > MAX.senders) return { ok: false, error: "too_large" };
  const settings: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw.settings)) if (/^[a-z0-9_]{1,64}$/.test(k) && !RUNTIME_PREFIX.some((p) => k.startsWith(p))) settings[k] = v;
  const shops: BackupShop[] = [];
  for (const s of raw.shops) {
    if (!isObj(s) || typeof s.name !== "string" || !s.name.trim() || s.name.length > 60) return { ok: false, error: "bad_shop" };
    const bu = typeof s.bot_username === "string" && /^[A-Za-z0-9_]{5,32}$/.test(s.bot_username) ? s.bot_username : null;
    shops.push({ name: s.name.trim(), is_active: s.is_active !== false, bot_username: bu, forward_sms: s.forward_sms !== false, forward_body: s.forward_body === true,
      sales_mode: ["auto", "open", "paused"].includes(String(s.sales_mode)) ? String(s.sales_mode) : "auto" });
  }
  if (new Set(shops.map((s) => s.name)).size !== shops.length) return { ok: false, error: "duplicate_shop" };
  const seen = new Set<string>(), senders: { sender: string; label: string | null }[] = [];
  for (const a of raw.allowed_senders) {
    const sender = isObj(a) ? String(a.sender ?? "").trim().toUpperCase() : "";
    if (!sender || sender.length > 32 || seen.has(sender)) continue;
    seen.add(sender); senders.push({ sender, label: isObj(a) && typeof a.label === "string" ? a.label.slice(0, 60) : null });
  }
  return { ok: true, backup: { format: FORMAT, version: raw.version, created_at: String(raw.created_at ?? "").slice(0, 40), server_version: String(raw.server_version ?? "").slice(0, 20), settings, shops, allowed_senders: senders } };
}

/** هر کلید حساس/راز اگر به‌اشتباه در فایل بود (مثلاً دستی افزوده‌اند) رد می‌شود. */
export const FORBIDDEN_KEY = /(secret|token|api_?key|password|hash|private|data_key)/i;
