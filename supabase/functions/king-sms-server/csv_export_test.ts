import { cell, csvHead, csvLine, fileName, kindOk } from "./csv_export.ts";
const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
Deno.test("CSV: نقل‌قول و ویرگول/خط‌جدید", () => {
  eq([cell("a,b"), cell('say "hi"'), cell("x\ny"), cell(null), cell(undefined), cell(0), cell("ساده")], ['"a,b"', '"say ""hi"""', '"x\ny"', "", "", "0", "ساده"]);
});
Deno.test("CSV: جلوگیری از تزریق فرمول", () => {
  eq([cell("=1+1"), cell("+SUM(A1)"), cell("@cmd"), cell("-2+3"), cell("\tx")], ["'=1+1", "'+SUM(A1)", "'@cmd", "'-2+3", "'\tx"]);
  eq([cell("-500"), cell(-3.5), cell("12")], ["-500", "-3.5", "12"]);
});
Deno.test("CSV: ردیف، سرستون و نام فایل", () => {
  eq(csvLine(["a", "b"], { a: 1, b: "x,y", c: 9 }), '1,"x,y"');
  eq(csvHead(["a", "b"]), "﻿a,b\r\n");
  eq([kindOk("sms"), kindOk("orders"), kindOk("audit"), kindOk(1)], [true, true, false, false]);
  eq(fileName("sms", "2026-06-01"), "king-sms-sms-2026-06-01.csv");
});
