-- 015: گوشی پشتیبان (is_backup). گوشی پشتیبان عادتاً ساکت است؛ پس هشدار سکوت نمی‌گیرد و فقط هنگام افتادن گوشی اصلی وارد عمل می‌شود.
alter table devices add column if not exists is_backup boolean not null default false;
