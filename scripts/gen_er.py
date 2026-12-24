#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مستند ER دیتابیس را از migrations می‌سازد: python3 scripts/gen_er.py > docs/DATABASE_ER.md
فقط خواندن SQL؛ به دیتابیس وصل نمی‌شود. با هر migration جدید دوباره اجرا کنید."""
import glob, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
KW = {"primary", "foreign", "unique", "check", "constraint"}


def strip_comments(sql):
    return re.sub(r"--[^\n]*", "", sql)


def split_top(body):
    parts, depth, cur = [], 0, ""
    for ch in body:
        if ch == "(": depth += 1
        elif ch == ")": depth -= 1
        if ch == "," and depth == 0: parts.append(cur.strip()); cur = ""
        else: cur += ch
    if cur.strip(): parts.append(cur.strip())
    return parts


def body_of(sql, start):
    """متن داخل پرانتز اولی که از start باز می‌شود (با پرانتز تو در تو)."""
    i = sql.index("(", start); depth = 0
    for j in range(i, len(sql)):
        if sql[j] == "(": depth += 1
        elif sql[j] == ")":
            depth -= 1
            if depth == 0: return sql[i + 1:j], j
    raise ValueError("unbalanced")


def parse_col(defn):
    m = re.match(r'"?(\w+)"?\s+(.*)', defn, re.S)
    name, rest = m.group(1), re.sub(r"\s+", " ", m.group(2)).strip()
    typ = re.split(r"\s+(?:not|null|default|primary|references|unique|check|generated)\b", rest, maxsplit=1, flags=re.I)[0].strip()
    ref = re.search(r"references\s+(?:\w+\.)?(\w+)\s*\((\w+)\)", rest, re.I)
    return {"name": name, "type": typ.split("(")[0].strip() if not typ.lower().startswith(("numeric", "varchar")) else typ,
            "pk": bool(re.search(r"primary key", rest, re.I)), "nn": bool(re.search(r"not null", rest, re.I)),
            "uq": bool(re.search(r"\bunique\b", rest, re.I)), "ref": (ref.group(1), ref.group(2)) if ref else None}


def main():
    tables, order = {}, []
    for f in sorted(glob.glob(os.path.join(ROOT, "supabase/migrations/*.sql"))):
        sql = strip_comments(open(f, encoding="utf-8").read())
        mig = os.path.basename(f).split("_")[0]
        for m in re.finditer(r"create table(?: if not exists)?\s+(?:public\.)?(\w+)\s*\(", sql, re.I):
            name = m.group(1); body, _ = body_of(sql, m.start())
            cols, extra = [], []
            for p in split_top(body):
                if p.split()[0].lower() in KW:
                    extra.append(p); continue
                c = parse_col(p); c["mig"] = mig; cols.append(c)
            for e in extra:  # primary key (a,b) و foreign key (...) references ...
                pk = re.match(r"primary key\s*\(([^)]*)\)", e, re.I)
                if pk:
                    for n in [x.strip() for x in pk.group(1).split(",")]:
                        for c in cols:
                            if c["name"] == n: c["pk"] = True
                fk = re.match(r"foreign key\s*\((\w+)\)\s*references\s+(?:\w+\.)?(\w+)\s*\((\w+)\)", e, re.I)
                if fk:
                    for c in cols:
                        if c["name"] == fk.group(1): c["ref"] = (fk.group(2), fk.group(3))
            tables[name] = {"cols": cols, "mig": mig}; order.append(name)
        for m in re.finditer(r"alter table\s+(?:public\.)?(\w+)\s+add column(?: if not exists)?\s+([^;]+);", sql, re.I):
            t = m.group(1)
            if t in tables:
                c = parse_col(m.group(2)); c["mig"] = mig; tables[t]["cols"].append(c)
    out = ["# مستند ER دیتابیس", "",
           "> این فایل با `python3 scripts/gen_er.py > docs/DATABASE_ER.md` از روی `supabase/migrations/` ساخته می‌شود؛ دستی ویرایش نکنید.",
           "> ستون «مهاجرت» نشان می‌دهد ستون در کدام migration اضافه شده است. توابع/ویوها/سیاست‌های RLS در خود SQL هستند.", "",
           "## نمودار", "", "```mermaid", "erDiagram"]
    rels = []
    for t in order:
        for c in tables[t]["cols"]:
            if c["ref"] and c["ref"][0] in tables: rels.append((c["ref"][0], t, c["name"], c["nn"]))
    for p, ch, col, nn in sorted(set(rels)):
        out.append(f'    {p} {"||" if nn else "|o"}--o{{ {ch} : "{col}"')  # فرزند همیشه «صفر یا بیشتر»؛ والد اختیاری اگر ستون NULL بپذیرد
    out.append("```"); out.append("")
    ext = sorted({(t, c["name"], c["ref"][0]) for t in order for c in tables[t]["cols"] if c["ref"] and c["ref"][0] not in tables})
    if ext:
        out.append("ارجاع به جدول‌های خارج از این پروژه: " + "، ".join(f"`{t}.{c}` → `{r}`" for t, c, r in ext) + " (کاربران Supabase Auth).")
        out.append("")
    out.append(f"## جدول‌ها ({len(order)})"); out.append("")
    for t in order:
        out += [f"### `{t}`", "", "| ستون | نوع | کلید/قید | مهاجرت |", "|---|---|---|---|"]
        for c in tables[t]["cols"]:
            k = [x for x, on in (("PK", c["pk"]), ("NOT NULL", c["nn"] and not c["pk"]), ("UNIQUE", c["uq"])) if on]
            if c["ref"]: k.append(f"FK → `{c['ref'][0]}.{c['ref'][1]}`")
            out.append(f"| `{c['name']}` | {c['type'] or '—'} | {'، '.join(k) or '—'} | {c['mig']} |")
        out.append("")
    sys.stdout.write("\n".join(out) + "\n")


if __name__ == "__main__":
    main()
