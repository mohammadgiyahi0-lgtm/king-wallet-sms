// اجرای تست‌های *_test.ts بدون نیاز به Deno (با TypeScript و Node ≥ 18): node tests/run_ts_tests.cjs
// تست‌ها همان فایل‌هایی‌اند که `deno test` اجرا می‌کند؛ این ران‌ر فقط Deno.test را شبیه‌سازی می‌کند.
const fs = require("fs"), path = require("path"), ts = require("typescript");
const DIRS = [path.join(__dirname, "../supabase/functions/king-sms-server")];
const cache = new Map(), tests = [];
const DenoStub = { test: (n, f) => tests.push([cur, n, typeof n === "object" ? n.fn : f]) };
let cur = "";
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const m = { exports: {} }; cache.set(file, m.exports);
  const src = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: "CommonJS", target: "ES2022" } }).outputText;
  const req = (n) => { if (n.startsWith(".")) return load(path.resolve(path.dirname(file), n.replace(/\.ts$/, "") + ".ts")); throw new Error("unexpected import " + n); };
  new Function("require", "exports", "module", "Deno", src)(req, m.exports, m, DenoStub); cache.set(file, m.exports); return m.exports;
}
(async () => {
  for (const d of DIRS) for (const f of fs.readdirSync(d).filter((x) => x.endsWith("_test.ts")).sort()) { cur = f; load(path.join(d, f)); }
  let pass = 0, fail = 0;
  for (const [f, n, fn] of tests) {
    try { await fn(); pass++; console.log("PASS ", f, "—", n); } catch (e) { fail++; console.log("FAIL ", f, "—", n, "\n      ", String(e.message ?? e).split("\n")[0]); }
  }
  console.log(`\n${pass} موفق، ${fail} ناموفق`); process.exit(fail ? 1 : 0);
})();
