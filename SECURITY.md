# Security

- Never commit secrets: bot tokens, `sk_` keys, `whsec_` secrets, service_role keys, keystores, `.env`. Run `bash scripts/check_secrets.sh` before pushing (CI runs it too).
- Activation codes (`KS-…`) are issued by the sales bot, stored only as SHA-256 hashes, single-use and expiring.
- A client-side lock in open-source code can be bypassed; real enforcement is server-side (no valid code → no device token).
- Report vulnerabilities privately to the maintainer (Telegram: @Kingadminvpnn) — please do not open public issues for them.
