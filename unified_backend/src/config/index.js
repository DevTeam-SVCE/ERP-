/**
 * Unified Configuration
 * Merged from Admin-erp and faculty_student config patterns
 * Central configuration for all environment variables
 *
 * JWT_SECRET auto-generation:
 *   If JWT_SECRET is missing or is the placeholder value, a cryptographically
 *   random 64-byte hex secret is generated and written back into .env so it
 *   persists across restarts. Restarting the server will NOT invalidate tokens
 *   as long as .env is not deleted or reset.
 *
 *   The write happens ONLY on a normal server start (server.js is the entry
 *   point and NODE_ENV is not 'test'). Scripts, tests and tools that load this
 *   config get an in-memory secret and never touch .env.
 *
 * Production (NODE_ENV=production): nothing is generated or written. The
 * process exits before anything else runs when a secret is missing or still
 * a default (JWT_SECRET, PG_PASSWORD, Razorpay secrets once a key id is set)
 * or the database connection is incomplete — see config/productionCheck.js
 * and docs/CONFIGURATION.md. Messages name the setting, never the value.
 */

const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');
require('dotenv').config();

// ─── Production guard (before any default is applied) ─────────────────────────
if ((process.env.NODE_ENV || 'development') === 'production') {
  const { productionConfigProblems, describe } = require('./productionCheck');
  const findings = productionConfigProblems(process.env);
  if (findings.errors.length || findings.warnings.length) console.error(describe(findings));
  if (findings.errors.length) process.exit(1);
}

// ─── JWT Secret auto-generation (development only) ────────────────────────────
const PLACEHOLDER = 'change-this-to-a-long-random-secret';
const ENV_PATH    = path.resolve(__dirname, '..', '..', '.env');

function isNormalServerStart() {
  if (process.env.NODE_ENV === 'test') return false;
  const entry = require.main && require.main.filename;
  return !!entry && path.resolve(entry) === path.resolve(__dirname, '..', '..', 'server.js');
}

function ensureJwtSecret() {
  const current = process.env.JWT_SECRET;

  // Already set to a real value — nothing to do
  if (current && current !== PLACEHOLDER && current.length >= 32) {
    return current;
  }

  // Generate a strong random secret
  const generated = crypto.randomBytes(64).toString('hex');

  // Write it back into .env so it survives restarts
  try {
    if (!isNormalServerStart()) {
      // Not a server start (tests, scripts, tooling): never write .env.
    } else if (fs.existsSync(ENV_PATH)) {
      let envContent = fs.readFileSync(ENV_PATH, 'utf8');

      if (envContent.includes('JWT_SECRET=')) {
        // Replace whatever is currently on that line
        envContent = envContent.replace(
          /^JWT_SECRET=.*$/m,
          `JWT_SECRET=${generated}`,
        );
      } else {
        // Append if the key doesn't exist at all
        envContent += `\nJWT_SECRET=${generated}\n`;
      }

      fs.writeFileSync(ENV_PATH, envContent, 'utf8');
      console.log('🔑  JWT_SECRET was not set — generated and saved to .env');
    } else {
      // No .env file at all — just use the generated value in-memory for this run
      console.warn('⚠️   No .env file found. JWT_SECRET generated for this session only.');
      console.warn('     Create a .env file from .env.example to persist it.');
    }
  } catch (err) {
    // File write failed (e.g. read-only FS in some CI environments) — use in-memory
    console.warn('⚠️   Could not write JWT_SECRET to .env:', err.message);
    console.warn('     Set JWT_SECRET manually in your environment.');
  }

  // Make it available to the rest of the process immediately
  process.env.JWT_SECRET = generated;
  return generated;
}

const jwtSecret = ensureJwtSecret();

// ─── Main config ──────────────────────────────────────────────────────────────

const config = {
  // Server configuration
  port: parseInt(process.env.PORT, 10) || 5000,
  env: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',

  // Upload/Storage configuration
  uploadDir: process.env.UPLOAD_DIR || 'uploads',

  // Database configuration
  // Supports both PG_* (Admin-erp) and DB_* (faculty_student) env variable patterns
  db: {
    host:     process.env.PG_HOST     || process.env.DB_HOST || 'localhost',
    port:     parseInt(process.env.PG_PORT || process.env.DB_PORT, 10) || 5432,
    database: process.env.PG_DATABASE || process.env.DB_NAME || 'education_erp',
    user:     process.env.PG_USER     || process.env.DB_USER || 'postgres',
    password: process.env.PG_PASSWORD || process.env.DB_PASSWORD || '',
  },

  // JWT configuration — secret is guaranteed to be a real value by this point
  jwt: {
    secret:    jwtSecret,
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },

  // College-local time (timetable "today", attendance dates, due dates).
  college: {
    timezone: process.env.COLLEGE_TIMEZONE || 'Asia/Kolkata',
  },

  // Sessions and login protection (BACKEND_PLAN §2.2). The legacy login
  // endpoints keep JWT_EXPIRES_IN until the frontends use /auth/refresh.
  auth: {
    accessTtl:         process.env.AUTH_ACCESS_TTL || '15m',
    refreshTtlDays:    parseInt(process.env.AUTH_REFRESH_TTL_DAYS, 10) || 7,
    maxFailedLogins:   parseInt(process.env.AUTH_MAX_FAILED_LOGINS, 10) || 5,
    lockMinutes:       parseInt(process.env.AUTH_LOCK_MINUTES, 10) || 15,
    loginRateLimitMax: parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || 50,
  },

  // Requests engine: how often overdue requests are escalated (0 = off).
  requests: {
    escalationIntervalMinutes: process.env.REQUEST_ESCALATION_INTERVAL_MINUTES !== undefined
      ? parseInt(process.env.REQUEST_ESCALATION_INTERVAL_MINUTES, 10) || 0
      : 10,
  },

  // Online fee payment (step 9). Only Razorpay TEST mode is supported: any
  // other mode, or a key that is not rzp_test_…, turns online payment off.
  payments: {
    mode: (process.env.PAYMENTS_MODE || 'test').toLowerCase(),
    // Unpaid online orders expire after this many hours.
    orderTtlHours: Number(process.env.PAYMENTS_ORDER_TTL_HOURS) > 0 ? Number(process.env.PAYMENTS_ORDER_TTL_HOURS) : 24,
    // Reconciliation with Razorpay for orders stuck in pending (0 = off).
    reconcileIntervalMinutes: process.env.PAYMENTS_RECONCILE_INTERVAL_MINUTES !== undefined
      ? parseInt(process.env.PAYMENTS_RECONCILE_INTERVAL_MINUTES, 10) || 0
      : 10,
    // Orders younger than this are left alone (the payer may still be in Checkout).
    reconcileMinAgeMinutes: 15,
    razorpay: {
      keyId:         process.env.RAZORPAY_KEY_ID || '',
      keySecret:     process.env.RAZORPAY_KEY_SECRET || '',
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
      apiBase:       'https://api.razorpay.com/v1',
      timeoutMs:     15000,
    },
  },

  // Logging configuration
  logging: {
    level:             process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
    enableFileLogging: process.env.ENABLE_FILE_LOGS === 'true',
  },
};

module.exports = config;
