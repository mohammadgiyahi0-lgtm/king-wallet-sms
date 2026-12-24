"""تست ابزار انتشار روی یک درخت موقت (بدون دست‌زدن به پروژه)."""
import os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import release_tools as R

def tree(android="2.0.0", server="2.0.0", log="## [Unreleased]\n\n## [2.0.0] — 2026-12-05\n### افزوده\n- رادار\n\n## [1.8.0]\n- قدیمی\n"):
    d = tempfile.mkdtemp()
    for k, c in {"android": f'versionCode = 9; versionName = "{android}"',
                 "server": f'const SERVER_VERSION = "{server}";', "changelog": "# تغییرات\n" + log}.items():
        p = os.path.join(d, R.FILES[k]); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, "w", encoding="utf-8").write(c)
    return d

assert R.check(tree()) == [], "درخت سالم باید خطا نداشته باشد"
assert R.check(tree(), "v2.0.0") == [], "تگ درست"
assert any("تگ" in e for e in R.check(tree(), "v2.0.1")), "تگ ناهمخوان"
assert any("یکی نیستند" in e for e in R.check(tree(server="1.9.0"))), "نسخه‌ی ناهماهنگ"
assert any("قالب" in e for e in R.check(tree(server="2.0"))), "قالب نامعتبر"
assert any("changelog" in e for e in R.check(tree(log="# هیچ\n"))), "بدون بخش نسخه در CHANGELOG"
assert R.read_versions(tree())["changelog"] == "2.0.0", "[Unreleased] نادیده گرفته شود"
n = R.notes(tree(), "2.0.0"); assert "رادار" in n and "قدیمی" not in n, "فقط بخش همان نسخه"
try: R.notes(tree(), "9.9.9"); raise AssertionError("باید خطا بدهد")
except SystemExit: pass
# پروژه‌ی واقعی هم باید همین الان سالم باشد
assert R.check(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")) == [], R.check(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
print("test_release_tools OK")
