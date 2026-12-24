// رسید قابل استعلام: توکن امضاشده (HMAC-SHA256) روی شناسه‌ی پیامک تأییدشده؛ بدون هیچ اطلاعات شخصی در توکن (ماژول خالص).
const enc = new TextEncoder();
const b64u = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function mac(secret: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode("king-receipt-v1|" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(msg))).slice(0, 22); // ۱۳۲ بیت
}
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function signReceipt(secret: string, id: string): Promise<string> { return `${id}.${await mac(secret, id)}`; }
/** شناسه‌ی پیامک اگر امضا درست باشد، وگرنه null (مقایسه‌ی زمان‌ثابت). */
export async function verifyReceipt(secret: string, token: unknown): Promise<string | null> {
  if (typeof token !== "string" || token.length > 80) return null;
  const [id, sig, ...rest] = token.split("."); if (!id || !sig || rest.length || !ID.test(id)) return null;
  const want = await mac(secret, id); if (want.length !== sig.length) return null;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return d === 0 ? id : null;
}
