import { versionLt } from "./version.ts";
const eq = (a: unknown, b: unknown) => { if (a !== b) throw new Error(`got ${a} want ${b}`); };
Deno.test("مقایسه نسخه", () => {
  eq(versionLt("1.0.0", "1.1.0"), true); eq(versionLt("1.1.0", "1.1.0"), false); eq(versionLt("1.10.0", "1.9.0"), false);
  eq(versionLt("1.2", "1.2.1"), true); eq(versionLt("2.0.0", "1.9.9"), false); eq(versionLt(null, "0"), false); eq(versionLt("", "1.0.0"), true);
});
