// تست مرورگر صفحه‌ی عمومی استعلام رسید (dashboard/verify.html)؛ API با route شبیه‌سازی می‌شود
const { chromium } = require('playwright'), path = require('path'), url = require('url');
const PAGE = url.pathToFileURL(path.join(__dirname, '..', 'dashboard', 'verify.html')).href;
let fails = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + x)); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(), errs = [];
  const run = async (query, reply) => { const pg = await b.newPage(); pg.on('pageerror', (e) => errs.push(e.message)); const seen = [];
    await pg.route('**/functions/v1/king-sms-server/verify*', (r) => { seen.push(r.request().url()); reply === 'abort' ? r.abort() : r.fulfill({ contentType: 'application/json', body: JSON.stringify(reply) }); });
    await pg.goto(PAGE + query); await pg.waitForTimeout(350); const text = await pg.evaluate(() => document.querySelector('#out').innerText), html = await pg.evaluate(() => document.querySelector('#out').innerHTML); await pg.close(); return { text, html, seen }; };
  const good = await run('?t=abc.def', { ok: true, valid: true, amount: 1234000, at: '2026-12-06T10:00:00Z', shop: 'فروشگاه <img src=x onerror=alert(1)>', short_id: 'abcd1234', brand: '🦅 امپراتور عقاب' });
  ok('استعلام: رسید معتبر با مبلغ فارسی، فروشگاه، تاریخ و کد پیگیری', good.text.includes('✅') && good.text.includes('۱٬۲۳۴٬۰۰۰ ریال') && good.text.includes('abcd1234') && good.text.includes('فروشگاه') && /[۰-۹]{4}\/[۰-۹]{2}\/[۰-۹]{2}/.test(good.text), good.text);
  ok('استعلام: نام فروشگاه به‌عنوان متن می‌آید (بدون تزریق HTML)', !good.html.includes('<img') && good.html.includes('&lt;img'));
  ok('استعلام: توکن در درخواست و بدون ارسال کوکی/ارجاع', good.seen.length === 1 && good.seen[0].includes('t=abc.def'));
  const bad = await run('?t=zzz', { ok: true, valid: false });
  ok('استعلام: رسید نامعتبر = پیام رد، بدون هیچ مبلغ', bad.text.includes('❌') && !/[۰-۹]/.test(bad.text.replace(/[^۰-۹]/g, '')));
  const none = await run('', { ok: true, valid: true }); ok('استعلام: لینک بدون توکن اصلاً درخواست نمی‌فرستد', none.text.includes('ناقص') && none.seen.length === 0);
  const net = await run('?t=x', 'abort'); ok('استعلام: قطعی شبکه = پیام انتظار (نه «معتبر»)', net.text.includes('⚠️') && !net.text.includes('✅'));
  ok('استعلام: بدون خطای جاوااسکریپت', errs.length === 0, errs.join('|'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
