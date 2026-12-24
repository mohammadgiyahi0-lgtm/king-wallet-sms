import { evalSales } from "./sales.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };
const D = (o: boolean, h = "ok", a = true) => ({ is_active: a, online: o, health_status: h });
Deno.test("فروش: حالت دستی همیشه حاکم است", () => {
  eq(evalSales("paused", [D(true)]), { open: false, reason: "manual" });
  eq(evalSales("open", [D(false)]), { open: true, reason: null });
});
Deno.test("فروش: خودکار", () => {
  eq(evalSales("auto", []), { open: true, reason: null }); // بدون دستگاه
  eq(evalSales("auto", [D(false, "ok", false)]), { open: true, reason: null }); // فقط غیرفعال
  eq(evalSales("auto", [D(true)]).open, true);
  eq(evalSales("auto", [D(false)]), { open: false, reason: "no_healthy_device" });
  eq(evalSales("auto", [D(true, "bad")]).open, false);
  eq(evalSales("auto", [D(true, "bad"), D(true, "warn")]).open, true); // یکی سالم کافی است
  eq(evalSales("auto", [D(true, "unknown")]).open, true);
  eq(evalSales("auto", [D(false)], false).open, true); // auto_pause_sales خاموش
});
