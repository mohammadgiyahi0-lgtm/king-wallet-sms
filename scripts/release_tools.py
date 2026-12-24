#!/usr/bin/env python3
"""ابزار نسخه‌گذاری و انتشار KING SMS.
  python3 scripts/release_tools.py check [--tag v2.0.0]   همه‌ی نسخه‌ها (اندروید، ویندوز، سرور، CHANGELOG و تگ) یکی باشند
  python3 scripts/release_tools.py notes 2.0.0            متن همان نسخه از CHANGELOG (برای یادداشت Release گیت‌هاب)
نسخه‌گذاری معنایی: MAJOR.MINOR.PATCH. هر انتشار: ۱) نسخه را در چهار جا بالا ببرید  ۲) بخش جدید در CHANGELOG  ۳) git tag vX.Y.Z"""
import os, re, sys

SEMVER = re.compile(r"^\d+\.\d+\.\d+$")
FILES = {
    "android": "client_android/app/build.gradle.kts",
    "server": "supabase/functions/king-sms-server/index.ts",
    "changelog": "CHANGELOG.md",
}


def _read(root, key):
    with open(os.path.join(root, FILES[key]), encoding="utf-8") as f:
        return f.read()


def read_versions(root):
    a = _read(root, "android")
    m_name, m_code = re.search(r'versionName\s*=\s*"([^"]+)"', a), re.search(r"versionCode\s*=\s*(\d+)", a)
    s = re.search(r'SERVER_VERSION\s*=\s*"([^"]+)"', _read(root, "server"))
    c = re.search(r"^##\s*\[(\d+\.\d+\.\d+)\]", _read(root, "changelog"), re.M)  # اولین نسخه‌ی واقعی (Unreleased نادیده)
    return {"android": m_name and m_name.group(1), "server": s and s.group(1),
            "changelog": c and c.group(1), "android_code": m_code and int(m_code.group(1))}


def check(root, tag=None):
    v, errs = read_versions(root), []
    for k in ("android", "server", "changelog"):
        if not v[k]: errs.append(f"نسخه‌ی {k} پیدا نشد ({FILES[k]})")
        elif not SEMVER.match(v[k]): errs.append(f"نسخه‌ی {k} قالب x.y.z ندارد: {v[k]}")
    if not errs and len({v[k] for k in ("android", "server", "changelog")}) != 1:
        errs.append("نسخه‌ها یکی نیستند: " + "، ".join(f"{k}={v[k]}" for k in ("android", "server", "changelog")))
    if v["android_code"] is None: errs.append("versionCode اندروید پیدا نشد")
    if tag is not None and not errs and tag != "v" + v["changelog"]: errs.append(f"تگ {tag} با نسخه‌ی پروژه (v{v['changelog']}) یکی نیست")
    return errs


def notes(root, version):
    text = _read(root, "changelog")
    m = re.search(rf"^##\s*\[{re.escape(version)}\][^\n]*\n(.*?)(?=^##\s*\[|\Z)", text, re.M | re.S)
    if not m or not m.group(1).strip(): raise SystemExit(f"بخش [{version}] در CHANGELOG.md نیست یا خالی است.")
    return m.group(1).strip() + "\n"


if __name__ == "__main__":
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    a = sys.argv[1:]
    if a[:1] == ["check"]:
        tag = a[a.index("--tag") + 1] if "--tag" in a else None
        errs = check(root, tag)
        for e in errs: print("✗", e)
        if not errs: print("✓ نسخه‌ها یکی‌اند:", read_versions(root)["changelog"])
        sys.exit(1 if errs else 0)
    if a[:1] == ["notes"] and len(a) == 2:
        print(notes(root, a[1]), end=""); sys.exit(0)
    print(__doc__); sys.exit(2)
