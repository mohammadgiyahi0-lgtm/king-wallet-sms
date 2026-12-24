import { buildBackup, FORBIDDEN_KEY, parseBackup } from "./backup.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const mk = () => buildBackup({ settings: [{ key: "order_ttl_minutes", value: 30 }, { key: "last_daily_report", value: "2026-12-01" }], serverVersion: "1.8.0", now: "t",
  shops: [{ name: "A", is_active: true, bot_username: "KingBot", forward_sms: true, forward_body: false, sales_mode: "auto", api_key_hash: "SECRET", webhook_secret_enc: "SECRET2", webhook_url: "https://x" }], senders: [{ sender: "BANK", label: "ملی" }] });
Deno.test("پشتیبان: بدون راز و بدون وضعیت اجرایی", () => {
  const b = mk(), j = JSON.stringify(b);
  eq(Object.keys(b.settings), ["order_ttl_minutes"]); eq(j.includes("SECRET"), false); eq(j.includes("api_key"), false); eq(j.includes("webhook_url"), false);
});
Deno.test("پشتیبان: رفت‌وبرگشت", () => { const r = parseBackup(JSON.parse(JSON.stringify(mk()))); eq(r.ok, true); if (r.ok) { eq(r.backup.shops[0].bot_username, "KingBot"); eq(r.backup.allowed_senders, [{ sender: "BANK", label: "ملی" }]); } });
Deno.test("بازگردانی: فایل نامعتبر رد می‌شود", () => {
  for (const bad of [null, {}, { format: "x" }, [], "s", { format: "king-sms-backup", version: 9, settings: {}, shops: [], allowed_senders: [] }, { format: "king-sms-backup", version: 1, settings: {}, shops: "x", allowed_senders: [] }]) eq(parseBackup(bad).ok, false, JSON.stringify(bad));
  eq((parseBackup({ format: "king-sms-backup", version: 1, settings: {}, shops: [{ name: "A" }, { name: "A" }], allowed_senders: [] }) as any).error, "duplicate_shop");
  eq((parseBackup({ format: "king-sms-backup", version: 1, settings: {}, shops: [{ name: "" }], allowed_senders: [] }) as any).error, "bad_shop");
});
Deno.test("بازگردانی: ورودی مخرب پاک‌سازی می‌شود", () => {
  const r = parseBackup({ format: "king-sms-backup", version: 1, settings: { "bad key!": 1, last_x: 1, ok_key: 2, "__proto__": 5 }, shops: [{ name: "S", bot_username: "bad name", sales_mode: "evil", api_key_hash: "h" }], allowed_senders: [{ sender: " bank " }, { sender: "BANK" }, { sender: "" }, { sender: "x".repeat(40) }, 5] }) as any;
  eq(r.ok, true); eq(Object.keys(r.backup.settings), ["ok_key"]); eq(r.backup.shops[0], { name: "S", is_active: true, bot_username: null, forward_sms: true, forward_body: false, sales_mode: "auto" });
  eq(r.backup.allowed_senders.map((x: any) => x.sender), ["BANK"]);
});
Deno.test("محدودیت اندازه و کلیدهای حساس", () => {
  eq((parseBackup({ format: "king-sms-backup", version: 1, settings: {}, shops: Array.from({ length: 101 }, (_, i) => ({ name: "s" + i })), allowed_senders: [] }) as any).error, "too_large");
  for (const k of ["webhook_secret", "api_key", "device_token", "code_hash", "DATA_KEY"]) eq(FORBIDDEN_KEY.test(k), true, k);
  eq(FORBIDDEN_KEY.test("order_ttl_minutes"), false);
});
