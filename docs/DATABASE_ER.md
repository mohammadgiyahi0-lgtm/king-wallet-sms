# مستند ER دیتابیس

> این فایل با `python3 scripts/gen_er.py > docs/DATABASE_ER.md` از روی `supabase/migrations/` ساخته می‌شود؛ دستی ویرایش نکنید.
> ستون «مهاجرت» نشان می‌دهد ستون در کدام migration اضافه شده است. توابع/ویوها/سیاست‌های RLS در خود SQL هستند.

## نمودار

```mermaid
erDiagram
    devices |o--o{ pairing_codes : "device_id"
    devices |o--o{ sms_messages : "device_id"
    orders ||--o{ order_events : "order_id"
    orders |o--o{ sms_messages : "order_id"
    shops |o--o{ allowed_users : "shop_id"
    shops ||--o{ card_balances : "shop_id"
    shops ||--o{ devices : "shop_id"
    shops ||--o{ order_events : "shop_id"
    shops ||--o{ orders : "shop_id"
    shops ||--o{ pairing_codes : "shop_id"
    shops ||--o{ sms_messages : "shop_id"
    shops |o--o{ staff : "shop_id"
```

ارجاع به جدول‌های خارج از این پروژه: `staff.user_id` → `users`، `staff_mfa.user_id` → `users` (کاربران Supabase Auth).

## جدول‌ها (15)

### `shops`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `id` | uuid | PK | 001 |
| `name` | text | NOT NULL، UNIQUE | 001 |
| `created_at` | timestamptz | NOT NULL | 001 |
| `is_active` | boolean | NOT NULL | 005 |
| `webhook_url` | text | — | 005 |
| `webhook_secret_enc` | text | — | 005 |
| `api_key_hash` | text | — | 007 |
| `api_key_prefix` | text | — | 007 |
| `api_key_created_at` | timestamptz | — | 007 |

### `allowed_users`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `telegram_id` | bigint | PK | 001 |
| `username` | text | — | 001 |
| `role` | text | NOT NULL | 001 |
| `shop_id` | uuid | FK → `shops.id` | 001 |
| `created_at` | timestamptz | NOT NULL | 001 |
| `feed_muted` | boolean | NOT NULL | 004 |

### `settings`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `key` | text | PK | 001 |
| `value` | jsonb | NOT NULL | 001 |
| `updated_by` | text | — | 001 |
| `updated_at` | timestamptz | NOT NULL | 001 |

### `allowed_senders`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `sender` | text | PK | 001 |
| `label` | text | — | 001 |
| `created_at` | timestamptz | NOT NULL | 001 |

### `devices`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `id` | uuid | PK | 001 |
| `short_id` | text | — | 001 |
| `shop_id` | uuid | NOT NULL، FK → `shops.id` | 001 |
| `name` | text | NOT NULL | 001 |
| `platform` | text | NOT NULL | 001 |
| `app_version` | text | — | 001 |
| `os_version` | text | — | 001 |
| `token_hash` | text | NOT NULL، UNIQUE | 001 |
| `is_active` | boolean | NOT NULL | 001 |
| `revoked_at` | timestamptz | — | 001 |
| `registered_at` | timestamptz | NOT NULL | 001 |
| `last_seen_at` | timestamptz | — | 001 |
| `offline_notified` | boolean | NOT NULL | 001 |
| `queue_size` | int | NOT NULL | 001 |
| `modem_status` | text | — | 001 |
| `signal` | int | — | 001 |
| `sms_source` | text | — | 001 |
| `last_error` | text | — | 001 |
| `heartbeat_interval_sec` | int | — | 005 |
| `modem_info` | jsonb | — | 005 |
| `token_issued_at` | timestamptz | — | 009 |

### `pairing_codes`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `code_hash` | text | PK | 001 |
| `shop_id` | uuid | NOT NULL، FK → `shops.id` | 001 |
| `created_by` | text | — | 001 |
| `expires_at` | timestamptz | NOT NULL | 001 |
| `used_at` | timestamptz | — | 001 |
| `device_id` | uuid | FK → `devices.id` | 001 |

### `orders`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `id` | uuid | PK | 001 |
| `short_id` | text | — | 001 |
| `shop_id` | uuid | NOT NULL، FK → `shops.id` | 001 |
| `ref` | text | — | 001 |
| `expected_amount` | bigint | NOT NULL | 001 |
| `card_last4` | text | — | 001 |
| `status` | text | NOT NULL | 001 |
| `created_at` | timestamptz | NOT NULL | 001 |
| `expires_at` | timestamptz | NOT NULL | 001 |
| `confirmed_at` | timestamptz | — | 001 |
| `confirmed_sms_id` | uuid | — | 001 |
| `base_amount` | bigint | — | 008 |

### `sms_messages`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `id` | uuid | PK | 001 |
| `short_id` | text | — | 001 |
| `shop_id` | uuid | NOT NULL، FK → `shops.id` | 001 |
| `device_id` | uuid | FK → `devices.id` | 001 |
| `idempotency_key` | text | NOT NULL، UNIQUE | 001 |
| `body_hash` | text | NOT NULL | 001 |
| `body_enc` | text | NOT NULL | 001 |
| `sender` | text | NOT NULL | 001 |
| `source` | text | NOT NULL | 001 |
| `entered_by` | text | — | 001 |
| `source_ref` | text | — | 001 |
| `received_at` | timestamptz | NOT NULL | 001 |
| `server_received_at` | timestamptz | NOT NULL | 001 |
| `direction` | text | NOT NULL | 001 |
| `parsed_amount` | bigint | — | 001 |
| `parsed_card_last4` | text | — | 001 |
| `parsed_balance` | bigint | — | 001 |
| `status` | text | NOT NULL | 001 |
| `match_result` | text | — | 001 |
| `order_id` | uuid | FK → `orders.id` | 001 |
| `duplicate_of` | uuid | — | 001 |
| `processed_at` | timestamptz | — | 001 |
| `created_at` | timestamptz | NOT NULL | 001 |
| `source_ref` | text | — | 002 |

### `card_balances`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `shop_id` | uuid | PK، FK → `shops.id` | 001 |
| `card_last4` | text | PK | 001 |
| `balance` | bigint | NOT NULL | 001 |
| `source_received_at` | timestamptz | NOT NULL | 001 |

### `audit_log`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `id` | bigserial | PK | 001 |
| `type` | text | NOT NULL | 001 |
| `actor` | text | — | 001 |
| `device_id` | uuid | — | 001 |
| `sms_id` | uuid | — | 001 |
| `order_id` | uuid | — | 001 |
| `detail` | jsonb | — | 001 |
| `created_at` | timestamptz | NOT NULL | 001 |

### `staff`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `user_id` | uuid | PK، FK → `users.id` | 001 |
| `role` | text | NOT NULL | 001 |
| `shop_id` | uuid | FK → `shops.id` | 001 |
| `created_at` | timestamptz | NOT NULL | 001 |

### `rate_limits`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `key` | text | PK | 003 |
| `window_start` | timestamptz | NOT NULL | 003 |
| `hits` | int | NOT NULL | 003 |

### `sender_candidates`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `sender` | text | PK | 004 |
| `seen_count` | int | NOT NULL | 004 |
| `last_seen` | timestamptz | NOT NULL | 004 |
| `device_id` | uuid | — | 004 |
| `dismissed` | boolean | NOT NULL | 004 |

### `order_events`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `id` | bigserial | PK | 005 |
| `order_id` | uuid | NOT NULL، FK → `orders.id` | 005 |
| `shop_id` | uuid | NOT NULL، FK → `shops.id` | 005 |
| `event` | text | NOT NULL | 005 |
| `payload` | jsonb | NOT NULL | 005 |
| `attempts` | int | NOT NULL | 005 |
| `next_attempt_at` | timestamptz | NOT NULL | 005 |
| `delivered_at` | timestamptz | — | 005 |
| `failed_at` | timestamptz | — | 005 |
| `last_status` | int | — | 005 |
| `last_error` | text | — | 005 |
| `created_at` | timestamptz | NOT NULL | 005 |

### `staff_mfa`

| ستون | نوع | کلید/قید | مهاجرت |
|---|---|---|---|
| `user_id` | uuid | PK، FK → `users.id` | 005 |
| `secret_enc` | text | NOT NULL | 005 |
| `enabled` | boolean | NOT NULL | 005 |
| `last_step` | bigint | NOT NULL | 005 |
| `created_at` | timestamptz | NOT NULL | 005 |

