// خروجی CSV سمت سرور — منطق خالص (بدون دیتابیس).
export const EXPORT_MAX_ROWS = 50000;
export const EXPORT_KINDS = ["sms", "orders"] as const;
export type ExportKind = typeof EXPORT_KINDS[number];

/** یک سلول: جلوگیری از «CSV injection» در Excel (=,+,-,@,تب،CR) و نقل‌قول‌گذاری استاندارد. */
export function cell(v: unknown): string {
  let s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; // عدد منفی واقعی دست نمی‌خورد
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export const csvLine = (cols: string[], row: Record<string, unknown>) => cols.map((c) => cell(row[c])).join(",");
/** BOM برای نمایش درست فارسی در Excel. */
export const csvHead = (cols: string[]) => "﻿" + cols.join(",") + "\r\n";
export const kindOk = (k: unknown): k is ExportKind => typeof k === "string" && (EXPORT_KINDS as readonly string[]).includes(k);
export const fileName = (kind: string, date: string) => `king-sms-${kind}-${date}.csv`;
