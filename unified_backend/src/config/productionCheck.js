/**
 * Production start-up check (pure: takes an env object, returns findings).
 *
 * In production the server refuses to start when a secret is missing or
 * still a default / placeholder. A missing JWT_SECRET is never generated
 * in production: tokens signed with a throw-away secret would be lost on
 * every restart, and a secret written back to .env on a server is worse.
 *
 * Findings name the setting and the problem only, never the value.
 *   errors   → refuse to start (secrets and the database connection)
 *   warnings → start, but say so (risky non-secret defaults)
 */

/** Values shipped in .env.example or commonly left in place. Compared case-insensitively. */
const PLACEHOLDERS = new Set([
  'change-this-to-a-long-random-secret', 'your_postgresql_password', 'your_password', 'your_actual_password_here',
  'changeme', 'change-me', 'change_me', 'secret', 'password', 'postgres', 'admin', 'test', 'default',
  'your_razorpay_key_secret', 'your_razorpay_webhook_secret',
]);
const MIN_JWT_SECRET_LENGTH = 32;

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';
const isPlaceholder = (v) => PLACEHOLDERS.has(String(v).trim().toLowerCase());
const first = (env, ...names) => {
  for (const n of names) if (!isBlank(env[n])) return { name: n, value: env[n] };
  return { name: names[0], value: undefined };
};

function productionConfigProblems(env) {
  const errors = [];
  const warnings = [];
  const secret = (names, { minLength = 1 } = {}) => {
    const { name, value } = first(env, ...names);
    if (isBlank(value)) errors.push({ name, problem: 'missing' });
    else if (isPlaceholder(value)) errors.push({ name, problem: 'still the default / placeholder value' });
    else if (String(value).length < minLength) errors.push({ name, problem: `shorter than ${minLength} characters` });
  };
  const required = (names) => {
    const { name, value } = first(env, ...names);
    if (isBlank(value)) errors.push({ name, problem: 'missing' });
  };

  secret(['JWT_SECRET'], { minLength: MIN_JWT_SECRET_LENGTH });
  required(['PG_HOST', 'DB_HOST']);
  required(['PG_DATABASE', 'DB_NAME']);
  required(['PG_USER', 'DB_USER']);
  secret(['PG_PASSWORD', 'DB_PASSWORD']);

  // Online payment is optional; once a key id is set its secrets must be real.
  if (!isBlank(env.RAZORPAY_KEY_ID)) {
    secret(['RAZORPAY_KEY_SECRET']);
    secret(['RAZORPAY_WEBHOOK_SECRET']);
  }

  if (isBlank(env.CORS_ORIGIN) || String(env.CORS_ORIGIN).trim() === '*') {
    warnings.push({ name: 'CORS_ORIGIN', problem: 'not set or "*": any web site can call the API from a browser' });
  }
  if (isBlank(env.BASE_URL) || /localhost|127\.0\.0\.1/.test(String(env.BASE_URL))) {
    warnings.push({ name: 'BASE_URL', problem: 'not set or localhost: file links will point at localhost' });
  }
  return { errors, warnings };
}

/** Text for the console: names and problems only. */
function describe({ errors, warnings }) {
  const lines = [];
  if (errors.length) {
    lines.push('Refusing to start in production — fix these settings:');
    for (const e of errors) lines.push(`  - ${e.name}: ${e.problem}`);
  }
  for (const w of warnings) lines.push(`Warning (production): ${w.name}: ${w.problem}`);
  return lines.join('\n');
}

module.exports = { productionConfigProblems, describe, PLACEHOLDERS, MIN_JWT_SECRET_LENGTH };
