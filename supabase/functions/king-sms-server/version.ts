// مقایسه نسخه‌ی معنایی ساده (a < b) برای تشخیص کلاینت قدیمی
export function versionLt(a: string | null | undefined, b: string | null | undefined): boolean {
  const p = (v: string | null | undefined) => String(v ?? "0").split(".").map((x) => parseInt(x, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) {
    const xi = x[i] ?? 0, yi = y[i] ?? 0;
    if (xi !== yi) return xi < yi;
  }
  return false;
}
