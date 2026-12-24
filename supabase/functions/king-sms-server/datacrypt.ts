// رمزنگاری AES-256-GCM داده‌های حساس (متن پیامک، secret وب‌هوک، secret دومرحله‌ای) با پشتیبانی از چرخش کلید.
// چرخش بدون وقفه: DATA_KEY = کلید جدید، DATA_KEY_PREVIOUS = کلید قبلی؛ خواندن با هر دو، نوشتن فقط با کلید جدید.
// سپس scripts/rotate_data_key.ts همه‌ی ردیف‌ها را دوباره‌رمز می‌کند و بعد DATA_KEY_PREVIOUS حذف می‌شود.
const te = new TextEncoder(), td = new TextDecoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function importKey(b64key: string, name: string): Promise<CryptoKey> {
  let raw: Uint8Array;
  try { raw = unb64(b64key); } catch { throw new Error(`${name} is not valid base64`); }
  if (raw.length !== 32) throw new Error(`${name} must be base64 of exactly 32 bytes (openssl rand -base64 32)`);
  return crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export type Cipher = {
  encrypt(plain: string): Promise<string>;
  decrypt(s: string): Promise<string>;
  /** خروجی: "primary" | "previous" | null (با هیچ‌کدام از کلیدها قابل‌خواندن نیست) */
  which(s: string): Promise<"primary" | "previous" | null>;
};

export function makeCipher(primaryB64: string, previousB64 = ""): Cipher {
  let kp: Promise<CryptoKey> | null = null, kv: Promise<CryptoKey> | null = null;
  const primary = () => (kp ??= importKey(primaryB64, "DATA_KEY"));
  const previous = () => (previousB64 ? (kv ??= importKey(previousB64, "DATA_KEY_PREVIOUS")) : null);
  const open = async (key: CryptoKey, s: string) => {
    const raw = unb64(s);
    return td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, key, raw.slice(12)));
  };
  return {
    async encrypt(plain) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await primary(), te.encode(plain)));
      const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
      return b64(out);
    },
    async decrypt(s) {
      try { return await open(await primary(), s); } catch (e) {
        const p = previous(); if (!p) throw e;
        return open(await p, s);
      }
    },
    async which(s) {
      try { await open(await primary(), s); return "primary"; } catch { /* ادامه */ }
      const p = previous();
      if (p) { try { await open(await p, s); return "previous"; } catch { /* ادامه */ } }
      return null;
    },
  };
}
