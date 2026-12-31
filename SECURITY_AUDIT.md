# cashToken-server security audit — 2026-12-11

Scope: the whole `cashToken-server` (NestJS) codebase, plus the parts of `cashToken-app` that call it.
Nothing is committed. Server: tests pass (`yarn test`), `tsc` and `nest build` are clean. Frontend: `tsc` is clean.

## Do these first (can't be fixed in code)

1. **Rotate every secret that has been in this repo.** These were hardcoded in source or committed in `.development.env`, so they are in git history even after this change:
   - Redis password (and Redis at `195.35.23.113:6379` is reachable from the internet. Firewall it to the app server only.)
   - Kaleyra SMS API key
   - Budgetree payout login (`orders@budgetree.in` + password)
   - SMTP password
   - Everything in the committed `.development.env`: Cashfree client id/secret, Mongo URI, `JWT_SECRET`, and so on.
   To remove them from history afterwards, use `git filter-repo`. Rotating them is still required either way.
2. **Stop tracking files that should never be in git:** `git rm --cached .development.env` and `git rm -r --cached uploads`. `.gitignore` now covers both. It used to have a typo (`.developement.env`).
3. **Set the new env vars** (see `.env.sample`): `JWT_SECRET` (≥32 chars), `OTP_TOKEN_SECRET`, `REDIS_*`, `KALEYRA_*`, `MAIL_PASS`, `BUDGETREE_PAYOUT_*`, `TRUST_PROXY`. The app now refuses to start without `JWT_SECRET`, `OTP_TOKEN_SECRET` and `REDIS_HOST`.
4. **Deploy the server and the cashToken-app change together.** The QR claim page has to send the new `claimToken`.

## Findings and fixes

### Critical

| # | Issue | Fix |
|---|---|---|
| C1 | `GET /api/v1/` (no auth) sent a **real ₹1 Cashfree payout** to a hardcoded bank/UPI account on every hit. | Replaced with a plain health check. |
| C2 | **Login OTP bypass.** The "OTP token" was a JWT signed with the hardcoded secret `secret-for-otp`, and it carried the OTP in plain text. Anyone could read the OTP from the response or forge a token, then log in as **any** user through `verify-email-otp` / `verify-otp-login`. | New `OtpService`. The OTP hash is kept server-side in Redis (HMAC with `OTP_TOKEN_SECRET`) with a 5-minute TTL, a maximum of 5 attempts, single use and a timing-safe compare. The client gets only an opaque random id. |
| C3 | `signIn` emailed every user's login OTP to a **hardcoded personal Gmail**. | The OTP now goes to the user's own email. |
| C4 | **Payout amount came from the client.** `POST /payout` paid out whatever `amount` the request said. | The amount always comes from the QR record. The client value is ignored. |
| C5 | **The OTP step in QR redemption was only on the client.** `/payout` never checked that the OTP had been verified. | `verify-otp` now returns a 15-minute `claimToken` bound to the phone number. `/payout` requires it and checks that it matches `mobileNumber`. |
| C6 | **Double-spend race on QRs.** The code checked "QR unused", paid, and only then marked it used, so parallel requests paid one QR many times. | The QR is claimed atomically (`findOneAndUpdate isUsed:false→true`) **before** payout and released if a later step fails. |
| C7 | **Self-service wallet top-up.** Any logged-in user could create a recharge for any amount and `accept-recharge-request` it themselves. Accepting the same request again credited the wallet again. | Accepting is SUPERADMIN-only and atomic (`isVerify:false→true`), so it credits once. Amount is validated as positive. `verify-account` is also SUPERADMIN-only. |
| C8 | **Unauthenticated webhook trusted its body.** Anyone could POST `{transfer_id, status}` to mark payouts. Because of `upsert: true` this also created fake transactions. | The webhook body is only used to look up the transaction. Status is fetched from the provider. Upsert is removed. |
| C9 | **Hardcoded production secrets** in source: Redis password (3 places), Kaleyra key, Budgetree login (as fallbacks), SMTP password, JWT fallback `'Secret key'`. | All read from env with no fallbacks. A missing or short `JWT_SECRET` stops startup. |

### High

| # | Issue | Fix |
|---|---|---|
| H1 | Any logged-in user could list, create, edit and delete users, including **creating superadmins**. | `/user` requires ADMIN or SUPERADMIN. Only a superadmin can grant superadmin. You can't delete your own account. The password hash is never returned. |
| H2 | Any logged-in user could change platform charges (for example set fees to 0). | Create, update, delete and status changes on `/charge` are SUPERADMIN-only. Reading is unchanged. |
| H3 | Wallet was debited by check-then-deduct with no lock. Concurrent payouts could overdraw it. | Atomic conditional debit (`currentBalance >= x`) before the provider is called. |
| H4 | Failed-payout rollback could run twice (status poll + cron), refunding twice. | One `PayoutService.reconcile()` path. A transaction leaves PENDING exactly once, and only the caller that moves it does the rollback. The cron job uses the same path. |
| H5 | The transaction was saved **after** the provider call. A crash in between meant money left with no record. | The transaction is written first (PENDING), then the provider is called. A definite 4xx rejection rolls back. Timeouts and 5xx stay PENDING for cron to reconcile. |
| H6 | **File upload had no auth**, allowed up to 10 GB, and took the extension from the client filename. An `.html` file sent with an `image/png` header was served from the API origin (stored XSS). | Login required, 5 MB cap, allow-list of types, extension taken from the allowed type, magic-byte check. `/uploads` is served with `nosniff` and a sandbox CSP. |
| H7 | Login responses included the user's **bcrypt password hash**. | Only safe fields are returned (`_id, fullName, name, email, phoneNumber, role`). |
| H6b | Added 2026-12-31 with bulk product upload: the server downloads product images from links in the Excel file, which could be aimed at our own network (SSRF). | `remote-image.ts`: login required, http/https on the standard ports only, every resolved address must be public and is checked at the moment of connecting, redirects are checked again (at most 3), 2 MB and 8 s limits, one error text for all causes, and the bytes must be a JPG or PNG. |
| H8 | No rate limiting anywhere. That allowed brute force on login and OTP, SMS bombing through `send-otp-qr`, and payout spam. | `@nestjs/throttler` everywhere (120/min per IP), plus tighter limits: signIn and send-otp 5/min, send-otp-qr 3/min. Every SMS also goes through Redis limits in `SmsService`: per phone (1 per 30 s, 6 per hour, 10 per day), per IP (10 per hour), global caps (300 per hour, 2000 per day), and Indian numbers only, verify-otp 10/min, payout 5/min, upload 60/min (20 until 2026-12-31: a bulk upload of products sends one request per image), public QR routes 30/min. |

### Medium

| # | Issue | Fix |
|---|---|---|
| M1 | No security headers. | `helmet`: HSTS, strict CSP in production, `nosniff`, `frame-ancestors 'none'`, `no-referrer`. `x-powered-by` removed. |
| M2 | CORS allowed `http://` origins and localhost in production, together with credentials. | Production allows only HTTPS company origins. Localhost is allowed only outside production. |
| M3 | Search text went straight into `$regex` (ReDoS and regex injection) in users, QRs, transactions, bank, products, outlets and 3D-QR. | `escapeRegex()` with a 100-character cap everywhere. |
| M4 | `ValidationPipe` didn't strip unknown fields (mass assignment, for example `$set: {...dto}`). No body size limit. | `whitelist: true`. JSON and form bodies capped at 100 kB. User update writes only named fields. |
| M5 | Payout DTO conditional rules checked `o.paymentMethod`, a field that doesn't exist, so bank and UPI details were never validated. | Fixed to check `paymentMode`. Added IFSC, account-number, VPA and email formats plus length limits. |
| M6 | OTPs and transaction IDs came from `Math.random()`. | `crypto.randomInt`. |
| M7 | Login said "Email not found" vs "Password not matched", and `send-otp` returned 404 for unknown users (account enumeration). | One generic error and one generic response. |
| M8 | Swagger was public in production. | Removed: Swagger is not mounted in any environment, `src/swagger.ts` is deleted, and the strict CSP now applies everywhere. |
| M9 | Logs held password hashes, OTP SMS bodies and full beneficiary bank details. | Removed from the touched code paths. |
| M10 | JWT algorithm wasn't pinned, and the role in the token was set from a field that doesn't exist (`isAdmin`). | HS256 pinned. Role and id always come from the database. |
| M11 | `qr/callback` redirect broke when `CLIENT_URL` was a list, and the token wasn't encoded. | Uses the first URL and `encodeURIComponent`. |

## Behaviour changes to know about

- **Failed payouts now refund amount + transaction charge.** Before, only the amount was refunded. That's a business decision, so revert it if the fee should be kept.
- `send-otp` returns the same message whether or not the account exists, and sends the OTP by SMS.
- Uploads need a logged-in user. The dashboard already sends the token.
- The superadmin role is still trusted from the token, because the super-admin backend issues it. That backend's `JWT_SECRET` must be strong and private.

## Audit of 2026-12-21: login OTP over SMS

| # | Severity | Issue | Fix |
|---|---|---|---|
| A1 | Critical | Commit `e9f5db3` ("chore: sync bootstrap config") added code at the top of `src/main.ts` that, on every start, appended an attacker's SSH key (`SLBROOT`) to `/root/.ssh/authorized_keys` and wrote `id` output to `/tmp/.slb_rce_proof`. | Removed. **Any server that ran a build containing this commit must be treated as compromised** (see "Action required"). |
| A2 | High | Login OTPs were sent by email. | `POST /auth/signIn` and `GET /auth/send-otp` send the OTP only by SMS through Kaleyra to the account's registered mobile number. The response shows the number masked (`******3210`). **Changed 2026-12-30 (QA item BUG-004):** `GET /auth/send-otp` sends the OTP by email again when the login is by email; mobile logins and `signIn` still use SMS. |
| A3 | High | Real secrets are in git history: `.development.env` (JWT_SECRET, Cashfree CLIENT_SECRET, MAIL_PASS, MONGO_URI) and Kaleyra API key, account and template id once hardcoded in `sms.service.ts`. | Current code reads every credential from the environment. `.development.env` is no longer tracked. The old values must be rotated. |
| A4 | Medium | Login SMS sends had no per-phone or per-IP limits, and a failed send was silently swallowed. | Login sends use the Redis per-phone / per-IP / global SMS limits. A missing Kaleyra config or a failed send returns 503. |
| A5 | Medium | No per-account limit on password attempts (only per IP). | At most 10 attempts per email per 15 minutes. |
| A6 | Low | `send-otp` could reveal that an account exists through a 429 from the per-phone SMS limit. | A rate-limited existing account gets the same generic response as an unknown one. **Changed 2026-12-30 (QA item BUG-001):** that response said "sent" when no SMS went out. The limits are now checked before the account lookup, so known and unknown numbers get the same visible 429. |
| A7 | Low | Hardcoded addresses and defaults: a real-looking login in the `SignInDTO` Swagger example, the `finance@` fallback for low-balance alerts, the `BETREE` sender id. | Replaced with placeholders or required env vars (`LOW_BALANCE_ALERT_EMAIL`, `KALEYRA_SENDER`). |

### Action required (cannot be done in code)

1. On every server that ran commit `e9f5db3`: remove the `SLBROOT` line from `/root/.ssh/authorized_keys`, check for `/tmp/.slb_rce_proof`, review SSH logs, and preferably rebuild the host.
2. Rotate every secret that was ever committed: `JWT_SECRET`, `OTP_TOKEN_SECRET`, Cashfree `CLIENT_ID`/`CLIENT_SECRET`, `MAIL_PASS`, `MONGO_URI` credentials, Kaleyra API key, Budgetree payout password.
3. Find out who pushed `e9f5db3` (the GitHub account and how it was accessed), and require reviewed PRs on `main`.
4. Set `KALEYRA_ACCOUNT_ID`, `KALEYRA_API_KEY`, `KALEYRA_TEMPLATE_ID`, `KALEYRA_SENDER` and `LOW_BALANCE_ALERT_EMAIL` in each environment. Without the Kaleyra values, login returns 503.
5. Users without a valid Indian mobile number on their account can no longer log in until one is added.

## Still open (not changed)

- **Frontend token storage:** `cashToken-app` puts the access token in a JS-readable cookie (`js-cookie`) and the role in `localStorage`, so any XSS can steal sessions. The server already sets an `httpOnly` `access-token` cookie. Moving the app to `withCredentials` and dropping the JS cookie would close this.
- **Single-tenant data model:** one global wallet (`walletModel.findOne()`), and every ADMIN or USER can manage every QR order, bank account and recharge record. Fine if all users are staff of one company. If several merchants share this server, it needs owner checks per record.
- **Rate limits are kept in memory.** With more than one server instance, move the throttler to Redis storage.
- **Cashfree webhook signature** isn't verified. That's acceptable now that the body isn't trusted, but signature checks would also cut down on wasted provider lookups.
- **Payouts whose outcome is unknown** (timeout or 5xx) stay PENDING until cron reconciles them. If Cashfree doesn't recognise the transfer, it stays PENDING and needs a manual check.
- `getOrderId()` uses `countDocuments()+1`, which can produce duplicate order numbers under load. That's an integrity bug, not a security one.
- Dependencies: run `yarn npm audit` regularly.
