#!/usr/bin/env python3
"""هش PBKDF2 کد مدیر را (هم‌قالب با panel_auth.ts) چاپ می‌کند:  python3 scripts/make_admin_hash.py "AD-XXXX-XXXX-XXXX"
کد ساخته‌شده (AD-…) بدون حساسیت به حروف/خط‌تیره؛ هر متن دیگر دقیقاً همان‌طور که هست."""
import hashlib, os, re, sys
ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
def canon(s: str) -> str:
    s = s.strip(); n = re.sub(r"[\s-]", "", s.upper())
    return n if re.fullmatch(r"AD[%s]{12}" % ALPHA, n) else s
def make(code: str, iterations: int = 150_000, salt: bytes | None = None) -> str:
    salt = salt or os.urandom(16)
    return "pbkdf2$%d$%s$%s" % (iterations, salt.hex(), hashlib.pbkdf2_hmac("sha256", canon(code).encode(), salt, iterations, 32).hex())
def gen() -> str:
    import secrets
    c = "".join(secrets.choice(ALPHA) for _ in range(12)); return f"AD-{c[:4]}-{c[4:8]}-{c[8:]}"
if __name__ == "__main__":
    if len(sys.argv) != 2: sys.exit("usage: make_admin_hash.py CODE   (or: make_admin_hash.py --new)")
    if sys.argv[1] == "--new":
        c = gen(); print(c); print(make(c))
    else: print(make(sys.argv[1]))
