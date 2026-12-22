# Backend configuration

Settings come from environment variables. `unified_backend/.env` is loaded
via dotenv when it exists; `.env.example` is the template.

**Production (`NODE_ENV=production`)** — checked before anything else runs
(`src/config/productionCheck.js`). The server **refuses to start** (exit 1)
when any of these is missing or still a default / placeholder:
- `JWT_SECRET` (at least 32 characters);
- `PG_PASSWORD`;
- `PG_HOST`, `PG_DATABASE`, `PG_USER` (or their `DB_*` aliases);
- `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`, once `RAZORPAY_KEY_ID`
  is set.

Placeholders are compared without case. They include the `.env.example`
values and common ones (`postgres`, `password`, `secret`, `changeme` …).

It **warns** (and starts) when `CORS_ORIGIN` is `*` / unset or `BASE_URL`
is unset / localhost. Messages name the setting and the problem, never the
value. In production nothing is generated or written to `.env`.

**Development:** a missing or placeholder `JWT_SECRET` is generated. It is
saved to `.env` only on a normal `server.js` start with an existing `.env`;
otherwise it is kept in memory for that run, and every restart ends all
sessions.

## Every setting that falls back to a default

| Setting | Default when unset | Production rule | Read in |
|---|---|---|---|
| `JWT_SECRET` | dev: random, generated (saved to `.env` on a server start, else in memory) | **required**, ≥ 32 chars, not a placeholder | config/index.js |
| `PG_PASSWORD` / `DB_PASSWORD` | `''` (empty) | **required**, not a placeholder | config/index.js |
| `PG_HOST` / `DB_HOST` | `localhost` | **required** | config/index.js |
| `PG_DATABASE` / `DB_NAME` | `education_erp` | **required** | config/index.js |
| `PG_USER` / `DB_USER` | `postgres` | **required** | config/index.js |
| `PG_PORT` / `DB_PORT` | `5432` | — | config/index.js |
| `RAZORPAY_KEY_SECRET` | `''` | **required** once `RAZORPAY_KEY_ID` is set | config/index.js |
| `RAZORPAY_WEBHOOK_SECRET` | `''` | **required** once `RAZORPAY_KEY_ID` is set | config/index.js |
| `RAZORPAY_KEY_ID` | `''` (online payment off) | optional | config/index.js |
| `PAYMENTS_MODE` | `test` (only test mode is supported) | — | config/index.js |
| `PAYMENTS_ORDER_TTL_HOURS` | `24` | — | config/index.js |
| `PAYMENTS_RECONCILE_INTERVAL_MINUTES` | `10` (0 = off) | — | config/index.js |
| `NODE_ENV` | `development` | set to `production` | config/index.js, logger, authController |
| `PORT` | `5000` | — | config/index.js |
| `CORS_ORIGIN` | `*` | warning if `*` | config/index.js |
| `UPLOAD_DIR` | `uploads` | — | config/index.js |
| `BASE_URL` | `http://localhost:5000` | warning if unset / localhost | middleware/upload.js |
| `JWT_EXPIRES_IN` | `8h` (legacy login endpoints only) | — | config/index.js |
| `AUTH_ACCESS_TTL` | `15m` | — | config/index.js |
| `AUTH_REFRESH_TTL_DAYS` | `7` | — | config/index.js |
| `AUTH_MAX_FAILED_LOGINS` | `5` | — | config/index.js |
| `AUTH_LOCK_MINUTES` | `15` | — | config/index.js |
| `AUTH_RATE_LIMIT_MAX` | `50` per IP / 15 min | — | config/index.js |
| `COLLEGE_TIMEZONE` | `Asia/Kolkata` | — | config/index.js |
| `REQUEST_ESCALATION_INTERVAL_MINUTES` | `10` (0 = off) | — | config/index.js |
| `LOG_LEVEL` | `info` in production, else `debug` | — | config/index.js |
| `ENABLE_FILE_LOGS` | `false` (file logs only in production) | — | config/index.js, utils/logger.js |
| `RATE_LIMIT_WINDOW_MS` | `900000` (15 min) | — | app.js |
| `RATE_LIMIT_MAX` | `1000` (`.env.example` suggests 200) | — | app.js |
| `MAX_PHOTO_SIZE` | 5 MB | — | middleware/upload.js |
| `MAX_DOCUMENT_SIZE` | 10 MB | — | middleware/upload.js |
| `MAX_FILE_SIZE` | 10 MB | — | middleware/upload.js |
| `DUCKDB_ENABLED` | `true` | — | config/analytics.js |
| `DUCKDB_PATH` | `./data/education_analytics.duckdb` | — | config/analytics.js |
| `ANALYTICS_REFRESH_INTERVAL_MINUTES` | `15` | — | config/analytics.js |
| `ANALYTICS_REFRESH_ON_START` | `true` | — | config/analytics.js |
| `ANALYTICS_STALENESS_MINUTES` | `60` | — | config/analytics.js |
| `ATTENDANCE_THRESHOLD_CRITICAL` | `0.60` | — | config/analytics.js |
| `ATTENDANCE_THRESHOLD_AT_RISK` | `0.75` | — | config/analytics.js |
| `ATTENDANCE_RECOVERY_TARGET` | `0.75` | — | config/analytics.js |
| `ANALYTICS_MAX_DATE_RANGE_DAYS` | `366` | — | config/analytics.js |
| `ANALYTICS_DEFAULT_PAGE_SIZE` / `ANALYTICS_MAX_PAGE_SIZE` | `50` / `200` | — | config/analytics.js |
| `TEST_PG_DATABASE` (+ `TEST_PG_HOST`, `TEST_PG_USER`, `TEST_PG_PASSWORD`) | unset → DB tests skipped | tests only | tests/db/_db.js |

Fixed values (not settings): payment reconcile minimum age (15 min), the
Razorpay API base URL and timeout (15 s), and the 72-hour temporary password.

`DATABASE_URL` in `.env.example` is used only by the Prisma tooling
(`prisma/schema.prisma`), not by the backend.
