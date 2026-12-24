// اطلاعات دستگاه که گوشی در heartbeat می‌فرستد: سیم‌کارت‌ها و تاریخچه‌ی باتری/اینترنت (ماژول خالص).
export type Sim = { slot: 1 | 2; label: string; carrier: string };
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);

/** حداکثر ۲ سیم؛ null یعنی گوشی چیزی نفرستاده (مقدار قبلی دست‌نخورده می‌ماند). */
export function cleanSims(raw: unknown): Sim[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Sim[] = [];
  for (const s of raw.slice(0, 4)) {
    const slot = Number((s as { slot?: unknown })?.slot);
    if ((slot === 1 || slot === 2) && !out.some((o) => o.slot === slot)) out.push({ slot, label: clean((s as any).label, 24), carrier: clean((s as any).carrier, 24) });
  }
  return out.sort((a, b) => a.slot - b.slot);
}

export type HistPoint = { t: number; b: number | null; n: 0 | 1 | null };
/** نمونه‌ی جدید (t = دقیقه از epoch) هر ≥۱۰ دقیقه؛ آخرین ۴۸ نمونه (≈۸ ساعت یا بیشتر) نگه داشته می‌شود. */
export function pushHist(prev: unknown, h: { battery?: number | null; net?: boolean | null } | null, nowMs: number, minGapMin = 10, max = 48): HistPoint[] {
  const arr: HistPoint[] = (Array.isArray(prev) ? prev : []).filter((p: any) => p && Number.isFinite(p.t)).slice(-max);
  if (!h) return arr;
  const t = Math.floor(nowMs / 60000), last = arr[arr.length - 1];
  if (last && t - last.t < minGapMin) return arr;
  const b = Number.isFinite(Number(h.battery)) && h.battery !== null && h.battery !== undefined ? Math.max(0, Math.min(100, Math.round(Number(h.battery)))) : null;
  arr.push({ t, b, n: h.net === true ? 1 : h.net === false ? 0 : null });
  return arr.slice(-max);
}
