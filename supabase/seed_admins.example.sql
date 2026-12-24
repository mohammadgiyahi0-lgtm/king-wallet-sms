-- نمونه‌ی ساخت مدیر اول. فایل واقعی: supabase/seed_admins.sql (در .gitignore است؛ هرگز با شماره/هش واقعی روی GitHub نگذارید).
-- code_hash را با این دستور بسازید (کد مدیر را جای CODE بگذارید؛ salt تصادفی):
--   python3 scripts/make_admin_hash.py "CODE"
insert into panel_admins (phone, name, role, code_hash, must_change)
values ('09120000000', 'Owner', 'owner', 'pbkdf2$150000$<salt>$<hash>', true)
on conflict (phone) do nothing;
