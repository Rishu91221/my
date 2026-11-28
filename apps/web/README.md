# Nova Horizon: setup and deploy checklist

## 1. Database (Cloudflare D1)
1. If you already have tables from the old version, drop the old rate-limit table first:
   `wrangler d1 execute <DB_NAME> --remote --command "DROP TABLE IF EXISTS rate_limits;"`
2. Create the schema: `wrangler d1 execute <DB_NAME> --remote --file=schema.sql`

## 2. Secrets (Cloudflare Pages > Settings > Environment variables, mark as Secret)
- `JWT_SECRET`: `openssl rand -hex 32`
- `ADMIN_SETUP_KEY`: `openssl rand -hex 24`
- `AES_SECRET_KEY`: `openssl rand -hex 32` (keep the same value forever once leads exist)
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TURNSTILE_SECRET_KEY`, `R2_PUBLIC_URL`
- Do not add any `NEXT_PUBLIC_ADMIN_PASS`; it is not used and would be public.
- Make sure `nodejs_compat` is enabled so `process.env.JWT_SECRET` resolves in middleware.

## 3. Admin user and password
    PASSWORD='a-long-passphrase-of-12+chars' node scripts/hash-password.mjs hrishabh
Run the printed SQL with `wrangler d1 execute <DB_NAME> --remote --command "..."`.
Repeat for Pradeep with his own password.

## 4. Two-factor setup (once per admin)
1. Open `/admin/setup`, enter the username and `ADMIN_SETUP_KEY`.
2. Add the secret to Google Authenticator / Authy / 1Password manually (30 s, 6 digits, SHA-1).
3. Save the 10 backup codes. Each works once. Then sign in at `/admin`.
The setup page refuses to run again for a user who already has 2FA. To reset, clear `totp_secret` and `backup_codes` for that user in D1.

## 5. Deploy
Build and deploy as before (`npx @cloudflare/next-on-pages`, or your existing Pages pipeline).
After deploying, log in fresh: sessions issued by the old version are no longer valid.
Test: save one homepage edit, then reload `/` in a private window to confirm it changed.
