# خروجی به Google Sheets

دو راه، هر دو بدون هیچ دسترسی گوگل به سرور شما:

## راه ۱ — فایل CSV خودکار (ساده‌ترین)
تنظیمات ← «خروجی خودکار» را روی «هر روز» یا «هر شنبه» بگذارید. فایل CSV (فارسی، سازگار با Excel) به تلگرام مدیران می‌رسد؛ در Google Sheets: **File ← Import ← Upload**. متن پیامک در فایل نیست.

## راه ۲ — ثبت زنده‌ی هر پیامک با Google Apps Script
۱. یک Google Sheet بسازید ← **Extensions ← Apps Script** و این کد را بگذارید (به‌جای `CHANGE-ME` یک رمز بلند بنویسید):
```js
const SECRET = "CHANGE-ME";
function doPost(e) {
  if (e.parameter.k !== SECRET) return ContentService.createTextOutput("no");
  const d = JSON.parse(e.postData.contents), s = d.sms || {};
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName("KING SMS") || ss.insertSheet("KING SMS");
  if (sh.getLastRow() === 0) sh.appendRow(["زمان", "فرستنده", "مبلغ", "کارت", "وضعیت", "نتیجه", "سیم", "گوشی", "کد پیگیری"]);
  sh.appendRow([new Date(s.at), s.sender, s.amount, s.card_last4, s.status, s.result, s.sim, s.device, s.id]);
  return ContentService.createTextOutput("ok");
}
```
۲. **Deploy ← New deployment ← Web app** — Execute as: *Me*، Who has access: *Anyone*. آدرس `…/exec` را کپی کنید.
۳. در پنل ← **🔌 کانال‌ها** ← «کانال جدید» ← نوع **وب‌هوک عمومی**، آدرس: `آدرس‌exec?k=CHANGE-ME`. قالب را خالی بگذارید. «🧪 تست» را بزنید.

نکته‌ها: در این راه فقط فراداده‌ی پیامک (فرستنده، مبلغ، ۴ رقم کارت، وضعیت…) ارسال می‌شود، نه متن آن. پاسخ ۳۰۲ گوگل برای همین میزبان موفق حساب می‌شود. اگر رمز لو رفت، رمز را در اسکریپت و آدرس کانال عوض کنید.
