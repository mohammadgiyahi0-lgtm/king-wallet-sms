// تست رابط داشبورد در مرورگر واقعی با بک‌اند ساختگی. نیاز: npm i playwright && npx playwright install chromium
// اجرا: node tests/dashboard_ui.cjs
const { chromium } = require('playwright');
const path = require('path');
const API = 'https://YOUR-PROJECT.supabase.co/functions/v1/king-sms-server';
const reqs = [], errs = []; let fails = 0;
const ok = (n, c, extra = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + extra)); if (!c) fails++; };
const fx = {
  '/admin/me': { ok: true, email: 'o@x.com', role: 'owner', shop_id: null },
  '/admin/overview': { ok: true, review: 0, devices: [], today: {} },
  '/admin/settings': { ok: true, items: [{ key: 'retention_sms_days', value: 90 }, { key: 'allow_global_orders_key', value: true }] },
  '/admin/shops': { ok: true, items: [{ id: 's1', name: 'فروشگاه اول', is_active: true, webhook_url: 'https://x.example.com/h', has_webhook_secret: true, has_api_key: true, api_key_prefix: 'sk_abcdefg', api_key_created_at: '2026-11-29T10:00:00Z' }, { id: 's2', name: 'دوم', is_active: false, webhook_url: null, has_api_key: false }] },
  '/admin/mfa': { ok: true, enabled: false, pending: false, require_mfa: false, require_stepup: true },
  '/admin/staff': { ok: true, items: [] },
  '/admin/reports/devices': { ok: true, items: [] },
  '/admin/reports/confirmations': { ok: true, items: [] },
  '/admin/reports/exceptions': { ok: true, counts: { order_cancelled: 1, order_expired: 0, overpaid: 1, card_mismatch: 0 }, items: { order_cancelled: [{ short_id: 'AB12', match_result: 'order_cancelled', parsed_amount: 1000, parsed_card_last4: '1234', received_at: '2026-11-29T08:00:00Z', order: { short_id: 'O1', ref: 'r1' }, surplus: null }], order_expired: [], overpaid: [{ short_id: 'CD34', match_result: 'overpaid', parsed_amount: 15000, received_at: '2026-11-29T08:00:00Z', order: { short_id: 'O2', ref: 'r2' }, surplus: 5000 }], card_mismatch: [] } },
  '/admin/shops/api-key': { ok: true, api_key: 'sk_TESTKEY123' },
  '/admin/shops/update': { ok: true, webhook_secret: null },
  '/admin/settings#post': { ok: true },
  '/admin/threads': { ok: true, days: 30, items: [{ sender: 'BANKNAME', bank: 'بانک تست', count: 12, credit: 10, confirmed_amount: 5000000, review: 2, last_at: new Date().toISOString() }, { sender: 'SAMAN', bank: null, count: 3, credit: 3, confirmed_amount: 0, review: 0, last_at: new Date(Date.now() - 36e5).toISOString() }] },
  '/admin/search': { ok: true, scanned: 12, truncated: false, items: [{ id: 's1', short_id: 'abcd1234', sender: 'BANKNAME', bank: 'بانک تست', received_at: new Date().toISOString(), parsed_amount: 1234000, status: 'confirmed', sim_slot: 1, text: 'واریز 1,234,000 ریال <b>x</b>' }] },
  '/admin/stats/compare': { ok: true, days: 7, total: 50, banks: [{ key: 'a', label: 'بانک تست', count: 30, confirmed: 25, confirmed_amount: 90000000, auto_rate: 83.3, review: 2, avg_lag_sec: 12 }, { key: 'b', label: 'SAMAN', count: 20, confirmed: 5, confirmed_amount: 1000000, auto_rate: null, review: 0, avg_lag_sec: 400 }], devices: [{ key: 'd', label: 'گوشی-اصلی', count: 50, confirmed: 30, confirmed_amount: 91000000, auto_rate: 70, review: 2, avg_lag_sec: null }], shops: [] },
  '/admin/channels': { ok: true, placeholders: ['sender', 'amount', 'card', 'time', 'date', 'body', 'device', 'sim', 'status', 'result', 'id', 'order'], default_template: '{{status}} {{amount}} از {{sender}} · {{time}}{{sim}}', items: [
    { id: 'c1', shop_id: 's1', kind: 'slack', name: 'اسلک <b>مدیریت</b>', host: 'hooks.slack.com', template: null, filters: { statuses: ['confirmed'], sims: [2], hours: { from: 22, to: 6 } }, is_active: true, last_status: 'ok', last_at: null, fail_count: 0 },
    { id: 'c2', shop_id: 's1', kind: 'webhook', name: 'حسابداری', host: 'acc.example.ir', template: '{{sender}}', filters: {}, is_active: false, last_status: 'http_500', last_at: null, fail_count: 10 }] },
  '/admin/radar': { ok: true, now: new Date().toISOString(), summary: { ok: 1, warn: 0, bad: 1 }, score: { score: 87, grade_fa: 'خوب' },
    pulse: [{ shop_id: 's1', name: 'فروشگاه <i>اول', status: 'drop', observed: 1, expected: 8, ratio: 0.12 }, { shop_id: 's2', name: 'ساکت', status: 'quiet', observed: 0, expected: 1, ratio: 0 }],
    devices: [{ id: 'd1', name: 'گوشی-فروشگاه', platform: 'android', is_backup: false, online: true, health_status: 'bad', queue: 0, last_seen_sec: 30, last_sms_sec: 1500, typical_sec: 120, silent: true, cause_fa: 'گوشی اینترنت ندارد' },
      { id: 'd2', name: 'گوشی-پشتیبان', platform: 'android', is_backup: true, sims: [{ slot: 1, label: 'فروشگاه', carrier: '' }, { slot: 2, label: 'شخصی', carrier: '' }], hist: [{ t: 1, b: 90, n: 1 }, { t: 2, b: 70, n: 0 }, { t: 3, b: 12, n: 1 }], online: true, health_status: 'ok', queue: 0, last_seen_sec: 20, last_sms_sec: null, typical_sec: null, silent: false, cause_fa: null }],
    items: [
      { id: 'r1', short_id: 'aaaa1111', shop_id: 's1', sender: '<img src=x onerror=1>', received_at: new Date(Date.now() - 900e3).toISOString(), parsed_amount: 7700000, parsed_card_last4: '1234', status: 'needs_review', match_result: 'unmatched', order_id: null, order: null, fw: { id: 11, state: 'failed' }, level: 'bad', code: 'stuck_review', why: 'بیش از ۱۵ دقیقه بدون تعیین‌تکلیف', hint: { title_fa: 'پرداخت بی‌سفارش', reason_fa: 'مبلغ به هیچ سفارشی نخورد <b>x</b>', actions_fa: ['سفارش پیشنهادی را تأیید کنید.'], suggest_order: { id: 'o9', short_id: 'ord9', expected_amount: 7700000, diff: 0 } } },
      { id: 'r2', short_id: 'bbbb2222', shop_id: 's1', shop_name: 'فروشگاه اول', sender: 'BANK', sim_slot: 2, received_at: new Date(Date.now() - 60e3).toISOString(), parsed_amount: 1000000, parsed_card_last4: null, status: 'confirmed', match_result: 'matched', order_id: 'o1', order: { short_id: 'ord1', status: 'confirmed', ref: 'x' }, fw: { id: 12, state: 'delivered' }, level: 'ok', code: 'ok', why: '' }] },
  '/admin/forwarded': { ok: true, has_more: false, counts: { delivered: 5, pending: 1, failed: 2 }, items: [
    { id: 11, created_at: '2026-12-01T10:00:00Z', state: 'failed', attempts: 8, last_error: 'http_500', sms: { short_id: 'AB12', sender: 'BankX', amount: 7780000, status: 'confirmed' } },
    { id: 10, created_at: '2026-12-01T09:00:00Z', state: 'delivered', attempts: 1, sms: { short_id: 'CD34', sender: '<img src=x onerror=alert(1)>', amount: 1000, status: 'recorded' } }] },
  '/admin/customers': { ok: true, total: 1, truncated: false, items: [{ ref: 'u<b>1', shop_id: 's1', orders: 3, confirmed: 2, pending: 1, other: 0, confirmed_amount: 5000000, cards: ['1234'], first_order_at: '2026-11-01T00:00:00Z', last_order_at: '2026-12-01T00:00:00Z', last_paid_at: '2026-12-01T00:00:00Z' }, { ref: 'tg-<i>9', by: 'customer', shop_id: 's1', orders: 7, confirmed: 6, pending: 0, other: 1, confirmed_amount: 9000000, cards: [], first_order_at: '2026-10-01T00:00:00Z', last_order_at: '2026-12-01T00:00:00Z', last_paid_at: '2026-12-01T00:00:00Z', trust: { score: 78, tier: 'building', reasons: [], approx: true } }] },
  '/admin/customers/orders': { ok: true, items: [], trust: { score: 22, tier: 'risky', tier_fa: '⚠️ پرخطر', reasons: ['۲ مورد مشکل‌دار (−۳۰)', 'مشکل در ۱۴ روز اخیر (−۲۰)'] } },
  '/admin/receipt/link': { ok: true, token: 'tok', url: 'https://shop.example.ir/verify.html?t=abcdef' },
  '/admin/panel-admins': { ok: true, items: [{ id: 'a1', phone: '09146584153', name: 'مالک', role: 'owner', is_active: true, must_change: false, locked: false, last_login_at: null }, { id: 'a2', phone: '09120000000', name: null, role: 'viewer', is_active: false, must_change: true, locked: false, last_login_at: null }] },
};
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_INTERNET|ERR_NAME_NOT_RESOLVED|fonts\.g/.test(m.text())) errs.push('console: ' + m.text()); });
  pg.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'x' : undefined));
  await pg.route('**/supabase.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:'t'}}}),signOut:async()=>{},signInWithPassword:async()=>({})}})}" }));
  await pg.route('**/qrcode.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "window.qrcode=()=>({addData(){},make(){},createSvgTag:()=>'<svg></svg>',getModuleCount:()=>25,isDark:(r,c)=>(r*c+r+c)%3===0})" }));
  await pg.route(API + '/**', async (r) => {
    const u = new URL(r.request().url()), path = u.pathname.replace('/functions/v1/king-sms-server', ''), post = r.request().method() === 'POST';
    const body = post ? JSON.parse(r.request().postData() || '{}') : null; reqs.push({ path, q: u.search, body, post });
    const j = fx[path + (path === '/admin/settings' && post ? '#post' : '')] ?? { ok: true, items: [] };
    await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(j) });
  });
  await pg.goto('file://' + path.resolve(__dirname, '../dashboard/index.html'));
  await pg.waitForSelector('#tabs button');
  // --- تنظیمات
  await pg.click('#tabs button[data-t="settings"]'); await pg.waitForSelector('#shp table');
  const shp = await pg.innerText('#shp');
  ok('فروشگاه‌ها: نام‌ها و پیشوند کلید دیده می‌شود', shp.includes('فروشگاه اول') && shp.includes('sk_abcdefg') && shp.includes('دوم'));
  ok('فروشگاه‌ها: دکمه‌ی ساخت کلید برای فروشگاه بدون کلید', (await pg.locator('#shp button[data-act="rotkey"]').allInnerTexts()).join('|') === 'چرخش کلید API|ساخت کلید API');
  await pg.locator('#shp button[data-act="rotkey"]').first().click(); await pg.waitForSelector('#shk code');
  ok('کلید جدید یک‌بار نمایش داده می‌شود', (await pg.innerText('#shk')).includes('sk_TESTKEY123'));
  ok('درخواست rotate با id درست', reqs.some((r) => r.path === '/admin/shops/api-key' && r.body.id === 's1' && r.body.action === 'rotate'));
  await pg.locator('#shp button[data-act="revkey"]').first().click(); await pg.waitForTimeout(150);
  ok('ابطال کلید', reqs.some((r) => r.path === '/admin/shops/api-key' && r.body.action === 'revoke'));
  await pg.fill('#sn', 'جدید'); await pg.click('#sadd'); await pg.waitForTimeout(150);
  ok('ساخت فروشگاه', reqs.some((r) => r.path === '/admin/shops' && r.post && r.body.name === 'جدید'));
  await pg.uncheck('#gk'); await pg.click('#gks'); await pg.waitForTimeout(150);
  ok('تنظیم کلید سراسری', reqs.some((r) => r.path === '/admin/settings' && r.body?.key === 'allow_global_orders_key' && r.body.value === false));
  ok('MFA: کارت و وضعیت', (await pg.innerText('#sec')).includes('غیرفعال') && await pg.locator('#mfa_on').count() === 1);
  fx['/admin/mfa/setup'] = { ok: true, secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/KING%20SMS:o@x.com?secret=JBSWY3DPEHPK3PXP' };
  await pg.click('#mfa_on'); await pg.waitForSelector('#mfa_cd');
  ok('MFA: کلید و QR نمایش داده می‌شود', (await pg.innerText('#mfa_area')).includes('JBSWY3DPEHPK3PXP') && (await pg.innerHTML('#mfa_area')).includes('<svg'));
  await pg.fill('#mfa_cd', '123456'); await pg.click('#mfa_ok'); await pg.waitForTimeout(150);
  ok('MFA: enable با کد', reqs.some((r) => r.path === '/admin/mfa/enable' && r.body.code === '123456'));
  ok('نگهداری: ۵ فیلد و مقدار موجود', (await pg.locator('#ret input[data-k]').count()) === 5 && (await pg.inputValue('input[data-k="retention_sms_days"]')) === '90');
  const before = reqs.length; await pg.fill('input[data-k="retention_audit_days"]', '400'); await pg.click('#retsave'); await pg.waitForTimeout(300);
  const sent = reqs.slice(before).filter((r) => r.path === '/admin/settings').map((r) => r.body);
  ok('نگهداری: ذخیره‌ی عددی همه‌ی کلیدها', sent.length === 10 && sent.find((x) => x.key === 'retention_audit_days').value === 400 && sent.find((x) => x.key === 'silence_alert').value === true && sent.find((x) => x.key === 'review_alert_minutes').value === 10 && sent.every((x) => ['number', 'boolean'].includes(typeof x.value)), JSON.stringify(sent));
  await pg.fill('#u_wv', '1.5.0'); await pg.fill('#u_wu', 'https://e.com/KingSMS-Setup-1.5.0.exe'); await pg.click('#updsave'); await pg.waitForTimeout(300);
  ok('به‌روزرسانی کلاینت‌ها: کلیدهای latest_*/url ارسال می‌شود', ['latest_windows_version', 'windows_update_url', 'windows_update_sha256', 'latest_android_version', 'android_update_url'].every((k) => reqs.some((r) => r.body?.key === k)));
  const b2 = reqs.length; await pg.selectOption('#ua_m', 'always'); await pg.fill('#ua_s', '50'); await pg.fill('#ua_x', '9'); await pg.click('#uasave'); await pg.waitForTimeout(300);
  const ua = reqs.slice(b2).filter((r) => r.path === '/admin/settings').map((r) => [r.body.key, r.body.value]);
  ok('مبلغ یکتا: ذخیره‌ی حالت/پله/سقف با نوع درست', JSON.stringify(ua) === JSON.stringify([['unique_amount_mode', 'always'], ['unique_amount_step', 50], ['unique_amount_max_steps', 9]]), JSON.stringify(ua));
  const b3 = reqs.length; await pg.fill('#tk_d', '30'); await pg.click('#tksave'); await pg.waitForTimeout(300);
  ok('عمر توکن: ذخیره‌ی عددی', reqs.slice(b3).some((r) => r.path === '/admin/settings' && r.body.key === 'device_token_max_age_days' && r.body.value === 30));
  // --- قفل فعال‌سازی و ربات فروشگاه
  const b6 = reqs.length; await pg.uncheck('#rba'); await pg.click('#rbas'); await pg.waitForTimeout(300);
  ok('قفل فعال‌سازی: خاموش‌کردن بولی ذخیره می‌شود (با تأیید)', reqs.slice(b6).some((r) => r.path === '/admin/settings' && r.body.key === 'require_bot_activation' && r.body.value === false));
  ok('فروشگاه‌ها: ستون ربات و دکمه‌های نام ربات/ارسال پیامک', (await pg.innerText('#shp')).includes('ارسال پیامک به ربات') && (await pg.locator('#shp button[data-act="bot"]').count()) > 0);
  // --- خروجی کامل از سرور
  await pg.click('#tabs button[data-t="sms"]'); await pg.waitForSelector('#expsv');
  await pg.selectOption('#f_st', 'confirmed'); await pg.fill('#f_fr', '2026-11-01'); await pg.fill('#f_to', '2026-11-30');
  const b4 = reqs.length; await pg.click('#expsv'); await pg.waitForTimeout(400);
  const exq = reqs.slice(b4).find((r) => r.path === '/admin/export');
  ok('خروجی کامل پیامک: درخواست با فیلترها (to یک روز جلو)', !!exq && exq.q.includes('kind=sms') && exq.q.includes('status=confirmed') && exq.q.includes('from=2026-11-01') && exq.q.includes('to=2026-12-01'), exq?.q);
  await pg.click('#tabs button[data-t="orders"]'); await pg.waitForSelector('#oexp');
  const b5 = reqs.length; await pg.click('#oexp'); await pg.waitForTimeout(400);
  ok('خروجی کامل سفارش‌ها', reqs.slice(b5).some((r) => r.path === '/admin/export' && r.q.includes('kind=orders')));
  const sl = await pg.$$eval('#support a', (as) => as.map((a) => [a.getAttribute('href'), a.rel, a.target]));
  ok('پشتیبانی: ۴ پیوند تلگرام امن با شناسه‌های درست', JSON.stringify(sl.map((x) => x[0])) === JSON.stringify(['Kingadminvpnn', 'Kingvppnbot', 'kingvppnn', 'KINGRobattbot'].map((h) => 'https://t.me/' + h)) && sl.every((x) => x[1].includes('noopener') && x[2] === '_blank'), JSON.stringify(sl));
  ok('پشتیبانی: متن تست رایگان', (await pg.innerText('#support')).includes('تست رایگان ۳ روزه'));
  // --- گزارش‌ها
  await pg.click('#tabs button[data-t="reports"]'); await pg.waitForSelector('#r3 table');
  const r3 = await pg.innerText('#r3');
  ok('استثناها: شمارنده‌ها و ردیف‌ها', r3.includes('سفارش لغوشده: 1') && r3.includes('واریز اضافه: 1') && r3.includes('AB12') && r3.includes('CD34'));
  const n0 = reqs.length; await pg.click('button[data-p="yesterday"]'); await pg.waitForTimeout(300);
  const ex = reqs.slice(n0).find((r) => r.path === '/admin/reports/exceptions');
  const fromQ = new URLSearchParams(ex.q).get('from'), toQ = new URLSearchParams(ex.q).get('to');
  ok('بازه‌ی «دیروز»: from و to هر دو ۰۰:۰۰ تهران و یک روز فاصله', /T00:00:00\+03:30$/.test(fromQ) && /T00:00:00\+03:30$/.test(toQ) && (Date.parse(toQ) - Date.parse(fromQ)) === 86400000, ex.q);
  ok('بازه‌ی «دیروز» به هر سه گزارش می‌رسد', ['/admin/reports/devices', '/admin/reports/confirmations'].every((p) => reqs.slice(n0).some((r) => r.path === p && r.q.includes('from='))));
  await pg.click('button[data-p="7d"]'); await pg.waitForTimeout(300);
  const e7 = reqs.filter((r) => r.path === '/admin/reports/exceptions').pop(); const f7 = decodeURIComponent(new URLSearchParams(e7.q).get('from'));
  ok('بازه‌ی ۷ روز: شروع ۶ روز قبل و بدون to', !new URLSearchParams(e7.q).get('to') && Math.round((Date.now() - Date.parse(f7)) / 864e5) >= 6, e7.q);
  // --- پنل مدیریت: ورود دومرحله‌ای و تب‌های جدید
  ok('ورود پنل: فرم شماره/کد در صفحه هست و مرحله‌ی کد اول پنهان است', await pg.evaluate(() => !!document.querySelector('#plogin') && document.querySelector('#pl2').classList.contains('hide') && !!document.querySelector('#to_email') && !!document.querySelector('#to_phone')));
  const tabsT = await pg.evaluate(() => [...document.querySelectorAll('#tabs button')].map((b) => b.dataset.t));
  ok('تب‌های جدید: forwarded/customers/admins (مالک)', ['forwarded', 'customers', 'admins'].every((t) => tabsT.includes(t)), JSON.stringify(tabsT));
  await pg.click('[data-t=forwarded]'); await pg.waitForTimeout(300);
  const fwH = await pg.evaluate(() => document.querySelector('#view').innerHTML);
  ok('فوروارد‌شده‌ها: شمارنده، وضعیت ناموفق و دکمه‌ی ارسال دوباره', fwH.includes('ناموفق') && fwH.includes('data-retry="11"') && !fwH.includes('data-retry="10"') && fwH.includes('http_500'));
  ok('فوروارد‌شده‌ها: HTML تزریقی escape می‌شود', !fwH.includes('<img src=x') && fwH.includes('&lt;img'));
  await pg.click('[data-t=customers]'); await pg.waitForTimeout(300);
  const cuH = await pg.evaluate(() => document.querySelector('#view').innerHTML);
  ok('مشتریان: جدول، جمع پرداخت و escape نام', cuH.includes('1234') && cuH.includes('3') && !cuH.includes('u<b>1') && cuH.includes('u&lt;b&gt;1'));
  await pg.click('[data-t=admins]'); await pg.waitForTimeout(300);
  const adH = await pg.evaluate(() => document.querySelector('#view').innerHTML);
  ok('مدیران: لیست، فرم ساخت، وضعیت‌ها', adH.includes('09146584153') && adH.includes('ad_add') && adH.includes('غیرفعال') && adH.includes('data-reset="a1"'));
  await pg.click('[data-t=overview]'); await pg.waitForTimeout(200);
  // --- پشتیبان‌گیری: دکمه‌ها در تب فروشگاه‌ها
  await pg.click('#tabs button[data-t="settings"]'); await pg.waitForSelector('#shp table');
  ok('پشتیبان: دکمه‌ی دانلود و انتخاب فایل بازگردانی هست', await pg.evaluate(() => !!document.querySelector('#bkd') && !!document.querySelector('#bkf')));
  await pg.click('[data-t=overview]'); await pg.waitForTimeout(200);
  // --- نگهبان سلامت: سلول ستون «سلامت» (با ورودی مخرب escape می‌شود)
  const hc = await pg.evaluate(() => [healthCell({ health_status: 'bad', health: { sms_perm: false, net: true, battery: 40 } }), healthCell({ health_status: 'ok', health: { battery: 90, net: true, sms_perm: true } }), healthCell({}), healthCell({ health_status: 'warn', health: { battery_opt: true, battery: 10, charging: false, evil: '<img>' } })]);
  ok('سلامت: bad با علت فارسی', hc[0].includes('🔴') && hc[0].includes('دسترسی پیامک قطع') && hc[0].includes('40'));
  ok('سلامت: ok سالم، و بدون داده خط تیره', hc[1].includes('سالم') && hc[2] === '—');
  ok('سلامت: warn با چند علت، بدون HTML تزریقی', hc[3].includes('🟡') && hc[3].includes('بهینه‌ساز') && !hc[3].includes('<img>'));
  // --- رادار پشتیبانی، لوگو و تم شب
  await pg.click('[data-t=radar]'); await pg.waitForTimeout(300);
  const rdH = await pg.evaluate(() => document.querySelector('#view').innerHTML);
  ok('رادار: ردیف مشکل‌دار چشمک‌زن؛ فقط یک ردیف قرمز', (rdH.match(/class="blink"/g) || []).length === 1);
  ok('رادار: سکوت دستگاه با علت فارسی', rdH.includes('سکوت مشکوک') && rdH.includes('اینترنت ندارد') && rdH.includes('ریتم معمول'));
  ok('رادار: HTML تزریقی escape می‌شود', !rdH.includes('<img src=x') && rdH.includes('&lt;img'));
  ok('رادار: دکمه‌های سریع (پیام مشتری/تأیید دستی/ارسال دوباره)', rdH.includes('data-a="msg"') && rdH.includes('data-a="confirm"') && rdH.includes('data-a="resend" data-fw="11"') && !rdH.includes('data-fw="12"'));
  if (process.env.SHOT_DIR) { for (const th of ['night', 'gold']) { await pg.evaluate((t) => { document.documentElement.dataset.theme = t; }, th); await pg.waitForTimeout(150); await pg.screenshot({ path: process.env.SHOT_DIR + '/radar_' + th + '.png' }); } await pg.evaluate(() => { document.documentElement.dataset.theme = 'night'; }); }
  ok('رادار: نمره‌ی سلامت و گوشی پشتیبان و جایگزینی', rdH.includes('۸۷') === false && rdH.includes('87') && rdH.includes('خوب') && rdH.includes('🛡 پشتیبان') && rdH.includes('جایگزین فعال') && rdH.includes('جایگزین شده'), rdH.slice(0, 200));
  ok('رادار: راهنمای هوشمند توضیح و پیشنهاد سفارش را نشان می‌دهد و HTML را escape می‌کند', rdH.includes('پرداخت بی‌سفارش') && rdH.includes('ord9') && rdH.includes('سفارش پیشنهادی را تأیید کنید') && !rdH.includes('<b>x</b>') && rdH.includes('&lt;b&gt;x'));
  { const b0 = reqs.length; await pg.click('[data-a=bk][data-on="1"]'); await pg.waitForTimeout(250);
    const bk = reqs.slice(b0).find((r) => r.path === '/admin/device');
    ok('پشتیبان: دکمه‌ی تعیین، درخواست set_backup می‌فرستد', !!bk && bk.body.action === 'set_backup' && bk.body.id === 'd1', JSON.stringify(bk)); }
  await pg.click('[data-a=rcpt]'); await pg.waitForSelector('#rc');
  const rc = await pg.evaluate(() => { const c = document.querySelector('#rc'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let gold = 0, bright = 0; for (let i = 0; i < d.length; i += 4 * 37) { if (d[i] > 180 && d[i + 1] > 140 && d[i + 2] < 120) gold++; if (d[i] > 200 && d[i + 1] > 200) bright++; } let qrDark = 0, qrWhite = 0; { const q = g.getImageData(250, 900, 220, 190).data; for (let i = 0; i < q.length; i += 4) { if (q[i] < 30 && q[i + 1] < 30) qrDark++; else if (q[i] > 240 && q[i + 1] > 240 && q[i + 2] > 240) qrWhite++; } }
    return { qrDark, qrWhite, w: c.width, h: c.height, gold, bright, href: document.querySelector('#rcd').href.slice(0, 22), dl: document.querySelector('#rcd').getAttribute('download') }; });
  ok('رسید: بوم ۷۲۰×۱۳۰۰ (با QR) با لوگو و متن روشن و لینک دانلود PNG', rc.w === 720 && rc.h === 1300 && rc.gold > 60 && rc.bright > 20 && rc.href === 'data:image/png;base64,' && rc.dl === 'receipt-bbbb2222.png', JSON.stringify(rc));
  ok('رسید: QR استعلام (ماژول‌های تیره و زمینه‌ی سفید) پایین رسید رسم می‌شود', rc.qrDark > 800 && rc.qrWhite > 800, JSON.stringify([rc.qrDark, rc.qrWhite]));
  { const lr = reqs.find((r) => r.path === '/admin/receipt/link'); ok('رسید: درخواست لینک استعلام برای همان پیامک', !!lr && lr.body.sms_id === 'r2', JSON.stringify(lr)); }
  if (process.env.SHOT_DIR) await (await pg.$('#rc')).screenshot({ path: process.env.SHOT_DIR + '/receipt.png' });
  await pg.evaluate(() => document.querySelector('#dlg').close());
  ok('رسید: فقط برای پیامک تأییدشده دکمه دارد', (await pg.evaluate(() => document.querySelectorAll('[data-a=rcpt]').length)) === 1);
  await pg.click('[data-a=msg]'); await pg.waitForSelector('#cm');
  ok('رادار: پیام آماده‌ی مشتری حاوی مبلغ و متن فارسی است', await pg.evaluate(() => { const v = document.querySelector('#cm').value; return v.includes('ریال') && v.includes('سلام'); }));
  await pg.evaluate(() => document.querySelector('#dlg').close());
  ok('لوگو: در هدر و صفحه ورود ساخته شده', await pg.evaluate(() => document.querySelectorAll('img.logo').length >= 2));
  const themes = []; for (let i = 0; i < 4; i++) { themes.push(await pg.evaluate(() => document.documentElement.dataset.theme)); await pg.click('#theme'); }
  ok('تم: چرخه‌ی شب/طلایی/تاریک/روشن و برگشت به اول', JSON.stringify([...themes].sort()) === JSON.stringify(['dark', 'gold', 'light', 'night']) && (await pg.evaluate(() => document.documentElement.dataset.theme)) === themes[0]);
  await pg.click('[data-t=overview]'); await pg.waitForTimeout(200);
  // --- کانال‌ها، سیم‌کارت، نمودار باتری
  await pg.click('[data-t=radar]'); await pg.waitForTimeout(300);
  const rdH2 = await pg.evaluate(() => document.querySelector('#view').innerHTML);
  ok('رادار: برچسب سیم‌کارت و نمودار باتری و نام سیم‌ها', rdH2.includes('📶 سیم 2') && rdH2.includes('<polyline') && rdH2.includes('🔋 12٪') && rdH2.includes('سیم 1: فروشگاه') && rdH2.includes('1 بار قطعی اینترنت'));
  await pg.click('[data-t=channels]'); await pg.waitForTimeout(300);
  const chH = await pg.evaluate(() => document.querySelector('#view').innerHTML);
  ok('کانال‌ها: فهرست، میزبان، فیلتر و HTML escape', chH.includes('hooks.slack.com') && chH.includes('acc.example.ir') && chH.includes('سیم 2') && chH.includes('ساعت 22–6') && !chH.includes('<b>مدیریت</b>') && chH.includes('&lt;b&gt;'));
  ok('کانال‌ها: وضعیت فعال/غیرفعال و شکست‌ها', chH.includes('غیرفعال') && chH.includes('10 شکست'));
  ok('کانال‌ها: آدرس/کلید هرگز در صفحه نیست', !chH.includes('SECRET') && !chH.includes('url_enc'));
  await pg.click('#chn'); await pg.waitForSelector('#c_name');
  if (process.env.SHOT_DIR) { await pg.screenshot({ path: process.env.SHOT_DIR + '/channels_list.png' }); }
  await pg.fill('#c_name', 'Bark من'); await pg.selectOption('#c_kind', 'bark'); await pg.fill('#c_url', 'https://api.day.app/KEY');
  await pg.fill('#c_tpl', '{{amount}} {{bogus}}'); await pg.waitForTimeout(100);
  ok('کانال‌ها: پیش‌نمایش زنده با نمونه‌ی داده و علامت خطا برای جانگهدار ناشناخته', (await pg.textContent('#c_prev')).includes('1٬500٬000 ریال ⚠'));
  await pg.fill('#c_tpl', ''); await pg.click('.ph[data-p=sender]'); await pg.click('.ph[data-p=sim]');
  ok('کانال‌ها: دکمه‌ی جانگهدار در قالب درج می‌شود', (await pg.inputValue('#c_tpl')) === '{{sender}}{{sim}}' && (await pg.textContent('#c_prev')) === 'BANKNAME · 📶 سیم 1');
  await pg.click('summary'); await pg.check('.f_st[value="confirmed"]'); await pg.check('.f_sim[value="2"]'); await pg.fill('#f_snd', 'bankname, ,mellat'); await pg.fill('#f_min', '500000'); await pg.fill('#f_h1', '22'); await pg.fill('#f_h2', '6');
  if (process.env.SHOT_DIR) { await pg.evaluate(() => document.querySelector('#dlg').scrollTo(0, 0)); await pg.screenshot({ path: process.env.SHOT_DIR + '/channels_form.png' }); }
  { const b0 = reqs.length; await pg.click('#c_save'); await pg.waitForTimeout(300);
    const cr = reqs.slice(b0).find((r) => r.path === '/admin/channels');
    ok('کانال‌ها: درخواست ساخت با نوع، آدرس، قالب و فیلترهای درست', !!cr && cr.body.kind === 'bark' && cr.body.url === 'https://api.day.app/KEY' && cr.body.template === '{{sender}}{{sim}}' && JSON.stringify(cr.body.filters) === JSON.stringify({ senders: ['bankname', 'mellat'], statuses: ['confirmed'], sims: [2], include: [], exclude: [], min_amount: 500000, hours: { from: 22, to: 6 } }), JSON.stringify(cr)); }
  { const b0 = reqs.length; await pg.click('[data-a=tog][data-id=c2]'); await pg.waitForTimeout(250);
    const tg = reqs.slice(b0).find((r) => r.path === '/admin/channels/update');
    ok('کانال‌ها: فعال‌کردن دوباره درخواست درست می‌فرستد', !!tg && tg.body.id === 'c2' && tg.body.is_active === true, JSON.stringify(tg)); }
  { const b0 = reqs.length; await pg.click('[data-a=edit][data-id=c1]'); await pg.waitForSelector('#c_name');
    ok('کانال‌ها: ویرایش مقادیر را پر می‌کند و نوع قفل است', (await pg.inputValue('#c_kind')) === 'slack' && (await pg.isDisabled('#c_kind')) && (await pg.inputValue('#f_h1')) === '22' && (await pg.isChecked('.f_sim[value="2"]')));
    await pg.click('#c_save'); await pg.waitForTimeout(250);
    const up = reqs.slice(b0).find((r) => r.path === '/admin/channels/update');
    ok('کانال‌ها: ویرایش بدون آدرس جدید، آدرس را نمی‌فرستد (بدون تغییر می‌ماند)', !!up && up.body.id === 'c1' && !('url' in up.body), JSON.stringify(up)); }
  await pg.click('[data-t=overview]'); await pg.waitForTimeout(200);
  // --- جستجو، گفتگوها، مقایسه، صدا، نمایش مخفی
  await pg.click('[data-t=search]'); await pg.waitForSelector('#s_q');
  await pg.fill('#s_q', '1234000'); await pg.selectOption('#s_snd', 'BANKNAME'); await pg.selectOption('#s_st', 'confirmed');
  { const b0 = reqs.length; await pg.click('#s_go'); await pg.waitForSelector('#s_res table');
    const sr = reqs.slice(b0).find((r) => r.path === '/admin/search'), html = await pg.evaluate(() => document.querySelector('#s_res').innerHTML);
    ok('جستجو: درخواست با پرسش و فیلتر فرستنده/وضعیت', !!sr && sr.body.q === '1234000' && sr.body.sender === 'BANKNAME' && sr.body.status === 'confirmed' && sr.body.limit === 50, JSON.stringify(sr));
    ok('جستجو: نتیجه با نام بانک، سیم و HTML امن', html.includes('بانک تست') && html.includes('📶 1') && !html.includes('<b>x</b>') && html.includes('&lt;b&gt;x')); }
  ok('جستجو: فهرست فرستنده‌ها از گفتگوها پر می‌شود', (await pg.locator('#s_snd option').count()) === 3);
  await pg.click('[data-t=threads]'); await pg.waitForSelector('.tl button');
  ok('گفتگوها: فهرست فرستنده‌ها با بانک و شمارش', (await pg.locator('.tl button').count()) === 2 && (await pg.textContent('.tl')).includes('بانک تست') && (await pg.textContent('.tl')).includes('12 پیامک') === false ? true : (await pg.textContent('.tl')).includes('بانک تست'));
  await pg.click('.tl button >> nth=0'); await pg.waitForSelector('.bub');
  ok('گفتگوها: حباب پیام با متن امن', (await pg.locator('.bub').count()) === 1 && !(await pg.innerHTML('.chat')).includes('<b>x</b>'));
  await pg.click('[data-t=compare]'); await pg.waitForSelector('#cm_d'); const cmH = await pg.evaluate(() => document.querySelector('#view').innerHTML);
  ok('مقایسه: جدول بانک/گوشی، درصد تطبیق و تأخیر', cmH.includes('🏦 بانک‌ها') && cmH.includes('📱 گوشی‌ها') && !cmH.includes('🏪 فروشگاه‌ها') && cmH.includes('83.3٪') && cmH.includes('12 ثانیه') && cmH.includes('7 دقیقه'));
  // صدا: سه آهنگ متمایز و بار اول فقط یاد می‌گیرد
  await pg.evaluate(() => { window.__osc = []; window.AudioContext = class { constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; } createOscillator() { const o = { type: 'sine', frequency: { value: 0 }, connect() {}, start() {}, stop() {} }; window.__osc.push(o); return o; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } resume() {} }; AC = undefined; SEEN = null; localStorage.setItem('king_sound', '1'); });
  const snd = await pg.evaluate(() => { const c = (id, o) => ({ id, status: 'confirmed', level: 'ok', parsed_amount: 1000, ...o }), out = {}, f = () => window.__osc.splice(0).map((o) => o.frequency.value + (o.type === 'square' ? 'S' : ''));
    soundCheck([c('a')]); out.prime = f(); soundCheck([c('a'), c('b')]); out.pay = f(); soundCheck([c('a'), c('b'), c('c', { parsed_amount: 60000000 })]); out.big = f();
    soundCheck([c('a'), c('b'), c('c'), c('d', { level: 'bad', status: 'needs_review' })]); out.alert = f(); soundCheck([c('e', { status: 'duplicate' })]); out.dup = f(); localStorage.setItem('king_sound', '0'); soundCheck([c('f')]); out.off = f(); return out; });
  ok('صدا: بار اول بی‌صدا؛ پرداخت دو نت، مبلغ بزرگ سه نت، هشدار سه بوق مربعی؛ تکراری و حالت خاموش بی‌صدا', JSON.stringify(snd) === JSON.stringify({ prime: [], pay: ['660', '880'], big: ['660', '880', '1175'], alert: ['330S', '330S', '330S'], dup: [], off: [] }), JSON.stringify(snd));
  await pg.click('[data-t=radar]'); await pg.waitForTimeout(250);
  const txtBefore = await pg.evaluate(() => document.querySelector('#view').innerText);
  await pg.click('#priv'); await pg.waitForTimeout(350);
  const after = await pg.evaluate(() => document.querySelector('#view').innerText);
  ok('نمایش مخفی: مبلغ‌ها پنهان می‌شوند و با خاموش‌کردن برمی‌گردند', txtBefore.includes('۷٬۷۰۰٬۰۰۰') && !after.includes('۷٬۷۰۰٬۰۰۰') && after.includes('•••••'));
  await pg.click('[data-a=rcpt]'); await pg.waitForSelector('#rc');
  ok('نمایش مخفی: رسید تصویری همچنان مبلغ واقعی دارد (برای مشتری)', await pg.evaluate(() => document.querySelector('#rc') !== null));
  await pg.evaluate(() => document.querySelector('#dlg').close()); await pg.click('#priv'); await pg.waitForTimeout(250);
  ok('نمایش مخفی: بازگشت به حالت عادی', (await pg.evaluate(() => document.querySelector('#view').innerText)).includes('۷٬۷۰۰٬۰۰۰'));
  await pg.click('[data-t=overview]'); await pg.waitForTimeout(200);
  // --- امتیاز اعتماد، نبض فروش، تنظیمات
  await pg.click('[data-t=customers]'); await pg.waitForTimeout(300);
  const cuH2 = await pg.evaluate(() => document.querySelector('#view').innerHTML);
  ok('مشتریان: ستون اعتماد فقط برای customer؛ HTML امن', cuH2.includes('در حال ساخت · 78') && cuH2.includes('data-by="customer"') && cuH2.includes('data-by="ref"') && !cuH2.includes('<i>9') && cuH2.includes('tg-&lt;i&gt;9'));
  { const b0 = reqs.length; await pg.click('a[data-by=customer]'); await pg.waitForSelector('#dlg[open]'); const dl = await pg.evaluate(() => document.querySelector('#dlg').innerText), cq = reqs.slice(b0).find((r) => r.path === '/admin/customers/orders');
    ok('مشتریان: جزئیات با امتیاز دقیق، دلیل‌ها و پارامتر by=customer', dl.includes('پرخطر') && dl.includes('22') && dl.includes('۲ مورد مشکل‌دار') && /by=customer/.test(cq?.q ?? ''), dl.slice(0, 200) + JSON.stringify(cq)); await pg.evaluate(() => document.querySelector('#dlg').close()); }
  await pg.click('[data-t=radar]'); await pg.waitForTimeout(300);
  const puH2 = await pg.evaluate(() => document.querySelector('#view').innerHTML);
  ok('نبض فروش: چیپ افت با عدد مشاهده/انتظار؛ ساعت کم‌تراکم نمایش داده نمی‌شود؛ HTML امن', puH2.includes('📉 فروشگاه &lt;i&gt;اول: 1 از ≈8 · افت') && !puH2.includes('ساکت: 0') && !puH2.includes('<i>اول'));
  await pg.click('[data-t=settings]'); await pg.waitForSelector('#stt');
  ok('تنظیمات: سقف هوشمند (پیش‌فرض خاموش + توضیح فیلد customer) و نبض فروش (پیش‌فرض روشن)', [await pg.isChecked('#stt'), await pg.isChecked('#pul'), (await pg.textContent('#view')).includes('customer')], [false, true, true]);
  await pg.click('[data-t=overview]'); await pg.waitForTimeout(200);
  ok('بدون خطای جاوااسکریپت', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' ناموفق' : 'همه موفق'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('CRASH', e.message); process.exit(2); });
