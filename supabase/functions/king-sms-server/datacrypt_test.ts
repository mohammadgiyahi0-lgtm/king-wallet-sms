// اجرا:  deno test datacrypt_test.ts
import { makeCipher } from "./datacrypt.ts";
import { rotateAll } from "./rotate_core.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const key = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));

Deno.test("رمزنگاری: رفت‌وبرگشت و کلید نامعتبر", async () => {
  const c = makeCipher(key()); const e = await c.encrypt("واریز ۱۰۰");
  eq(await c.decrypt(e), "واریز ۱۰۰");
  eq(e === await c.encrypt("واریز ۱۰۰"), false); // IV تصادفی
  let threw = false; try { await makeCipher("AAAA").encrypt("x"); } catch { threw = true; } eq(threw, true);
});
Deno.test("چرخش: با DATA_KEY_PREVIOUS متن قدیمی خوانده می‌شود، نوشتن فقط با کلید جدید", async () => {
  const [oldK, newK] = [key(), key()], oldC = makeCipher(oldK), mid = makeCipher(newK, oldK);
  const legacy = await oldC.encrypt("secret");
  eq(await mid.decrypt(legacy), "secret");
  eq(await mid.which(legacy), "previous");
  const fresh = await mid.encrypt("secret");
  eq(await mid.which(fresh), "primary");
  eq(await makeCipher(newK).decrypt(fresh), "secret"); // بعد از حذف کلید قبلی هم خوانا
  let threw = false; try { await makeCipher(newK).decrypt(legacy); } catch { threw = true; } eq(threw, true);
  eq(await makeCipher(key(), key()).which(legacy), null);
});

// کلاینت ساختگی حداقلی برای هسته‌ی ابزار چرخش
// deno-lint-ignore no-explicit-any
function fakeDb(tables: Record<string, any[]>) {
  // deno-lint-ignore no-explicit-any
  const q = (name: string): any => {
    const f: ((r: any) => boolean)[] = []; let op = "select", patch: any, ord = "", lim = 1e9, sel = false;
    const o: any = {
      select() { sel = true; return o; }, not(c: string, _o: string, _v: null) { f.push((r) => r[c] != null); return o; },
      order(c: string) { ord = c; return o; }, limit(n: number) { lim = n; return o; },
      gt(c: string, v: string) { f.push((r) => r[c] > v); return o; }, eq(c: string, v: unknown) { f.push((r) => r[c] === v); return o; },
      update(p: unknown) { op = "update"; patch = p; return o; },
      then(res: (v: unknown) => void) {
        const rows = tables[name].filter((r) => f.every((x) => x(r)));
        if (op === "update") { rows.forEach((r) => Object.assign(r, patch)); return res({ data: sel ? rows.map((r) => ({ ...r })) : null, error: null }); }
        rows.sort((a, b) => (a[ord] < b[ord] ? -1 : 1)); res({ data: rows.slice(0, lim).map((r) => ({ ...r })), error: null });
      },
    };
    return o;
  };
  return { from: q };
}
Deno.test("ابزار چرخش: dry-run چیزی نمی‌نویسد؛ apply همه را بازرمز می‌کند؛ بدون کلید قابل‌خواندن را فقط گزارش می‌کند", async () => {
  const [oldK, newK] = [key(), key()], oldC = makeCipher(oldK), c = makeCipher(newK, oldK);
  const stranger = await makeCipher(key()).encrypt("x");
  const T = {
    sms_messages: [{ id: "a", body_enc: await oldC.encrypt("1") }, { id: "b", body_enc: await c.encrypt("2") }, { id: "c", body_enc: stranger }, { id: "d", body_enc: null }, { id: "e", body_enc: await oldC.encrypt("5") }],
    shops: [{ id: "s1", webhook_secret_enc: await oldC.encrypt("whsec_1") }, { id: "s2", webhook_secret_enc: null }],
    staff_mfa: [{ user_id: "u1", secret_enc: await oldC.encrypt("TOTP") }],
  };
  const before = JSON.stringify(T);
  const dry = await rotateAll(fakeDb(T), c, false, 2);
  eq(JSON.stringify(T), before, "dry-run نباید تغییر دهد");
  eq(dry.map((r) => [r.table, r.scanned, r.already, r.rotated, r.undecryptable]), [["sms_messages", 4, 1, 2, 1], ["shops", 1, 0, 1, 0], ["staff_mfa", 1, 0, 1, 0]]);
  const run = await rotateAll(fakeDb(T), c, true, 2);
  eq(run.map((r) => r.rotated), [2, 1, 1]);
  const only = makeCipher(newK); // بدون کلید قبلی
  eq(await only.decrypt(T.sms_messages[0].body_enc as string), "1");
  eq(await only.decrypt(T.sms_messages[4].body_enc as string), "5");
  eq(await only.decrypt(T.shops[0].webhook_secret_enc as string), "whsec_1");
  eq(await only.decrypt(T.staff_mfa[0].secret_enc as string), "TOTP");
  eq(T.sms_messages[2].body_enc, stranger, "غیرقابل‌خواندن دست‌نخورده می‌ماند");
  const again = await rotateAll(fakeDb(T), c, true, 2);
  eq(again.map((r) => r.rotated), [0, 0, 0], "اجرای مجدد ایدمپوتنت است");
});
