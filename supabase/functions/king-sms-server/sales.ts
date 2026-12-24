// حالت اضطراری فروش (ماژول خالص): آیا الان باید سفارش جدید پذیرفته شود؟
export type SalesMode = "auto" | "open" | "paused";
export const SALES_MODES: SalesMode[] = ["auto", "open", "paused"];
export type SalesReason = "manual" | "no_healthy_device";
export const REASON_FA: Record<SalesReason, string> = { manual: "توسط مدیر متوقف شده", no_healthy_device: "هیچ گوشی سالمی پیامک دریافت نمی‌کند" };

export function evalSales(
  mode: string | null | undefined, devices: { is_active: boolean; online: boolean; health_status?: string | null }[], autoPause = true,
): { open: boolean; reason: SalesReason | null } {
  if (mode === "paused") return { open: false, reason: "manual" };
  if (mode === "open" || !autoPause) return { open: true, reason: null };
  const active = devices.filter((d) => d.is_active);
  if (!active.length) return { open: true, reason: null }; // هنوز دستگاهی نصب نشده؛ فروش را نمی‌بندیم
  const healthy = active.some((d) => d.online && d.health_status !== "bad");
  return healthy ? { open: true, reason: null } : { open: false, reason: "no_healthy_device" };
}
