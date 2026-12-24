// هسته‌ی ابزار چرخش DATA_KEY (قابل‌تست با کلاینت ساختگی). اجرا: scripts/rotate_data_key.ts
import type { Cipher } from "./datacrypt.ts";

/** جدول‌ها و ستون‌هایی که با DATA_KEY رمز می‌شوند. اگر ستون رمزشده‌ی جدیدی اضافه کردید، اینجا هم اضافه کنید. */
export const TARGETS = [
  { table: "sms_messages", pk: "id", col: "body_enc" },
  { table: "shops", pk: "id", col: "webhook_secret_enc" },
  { table: "staff_mfa", pk: "user_id", col: "secret_enc" },
] as const;

export type Report = { table: string; scanned: number; already: number; rotated: number; undecryptable: number };

// deno-lint-ignore no-explicit-any
export async function rotateTable(db: any, cipher: Cipher, t: { table: string; pk: string; col: string }, apply: boolean, page = 500): Promise<Report> {
  const r: Report = { table: t.table, scanned: 0, already: 0, rotated: 0, undecryptable: 0 };
  let after: string | null = null;
  for (;;) {
    let q = db.from(t.table).select(`${t.pk},${t.col}`).not(t.col, "is", null).order(t.pk).limit(page);
    if (after !== null) q = q.gt(t.pk, after);
    const { data, error } = await q;
    if (error) throw new Error(`${t.table}: ${error.message}`);
    if (!data?.length) break;
    for (const row of data) {
      r.scanned++;
      const cur = row[t.col] as string, w = await cipher.which(cur);
      if (w === "primary") { r.already++; continue; }
      if (w === null) { r.undecryptable++; continue; }
      if (!apply) { r.rotated++; continue; } // dry-run: فقط می‌شمارد
      const fresh = await cipher.encrypt(await cipher.decrypt(cur));
      // به‌روزرسانی خوش‌بینانه: فقط اگر ردیف در این فاصله تغییر نکرده باشد
      const { data: upd, error: ue } = await db.from(t.table).update({ [t.col]: fresh }).eq(t.pk, row[t.pk]).eq(t.col, cur).select(t.pk);
      if (ue) throw new Error(`${t.table}: ${ue.message}`);
      if (upd?.length) r.rotated++;
    }
    after = data[data.length - 1][t.pk];
    if (data.length < page) break;
  }
  return r;
}

// deno-lint-ignore no-explicit-any
export async function rotateAll(db: any, cipher: Cipher, apply: boolean, page = 500): Promise<Report[]> {
  const out: Report[] = [];
  for (const t of TARGETS) out.push(await rotateTable(db, cipher, t, apply, page));
  return out;
}
