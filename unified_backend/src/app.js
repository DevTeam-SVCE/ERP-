/**
 * Unified Express Application
 * Merged from Admin-erp, faculty_student, and education_erp app configurations
 */

const express      = require('express');
const cors         = require('cors');
const helmet       = require('helmet');
const compression  = require('compression');
const morgan       = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit    = require('express-rate-limit');
const path         = require('path');
const fs           = require('fs');

const config                    = require('./config');
const { assertRouteCoverage }   = require('./middleware/access');
const routes                    = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { logger }                = require('./utils/logger');
const { requestContext } = require('./middleware/requestContext');

// ── Ensure upload directory exists ───────────────────────────────────────────
const uploadPath = path.join(process.cwd(), config.uploadDir);
if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });

const app = express();

// Request id + 5xx safety net (A11) — first, so every response has an id.
app.use(requestContext);

// ── Security ──────────────────────────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow iframe uploads
}));

// ── CORS ──────────────────────────────────────────────────────────────────────
app.use(cors({
  origin: config.corsOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id'],
}));

// ── Rate Limiting ─────────────────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max:      parseInt(process.env.RATE_LIMIT_MAX)        || 1000, // Increased for development
  standardHeaders: true,
  legacyHeaders:   false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
  handler: (req, res) => {
    logger.warn(`Global rate limit reached for IP: ${req.ip}, User-Agent: ${req.get('User-Agent')}`);
    res.status(429).json({ success: false, message: 'Too many requests. Please try again later.' });
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.auth.loginRateLimitMax,
  message: { success: false, message: 'Too many login attempts. Try again after 15 minutes.' },
  handler: (req, res) => {
    logger.warn(`Auth rate limit reached for IP: ${req.ip}, Path: ${req.path}`);
    res.status(429).json({ success: false, message: 'Too many login attempts. Try again after 15 minutes.' });
  },
});

app.use('/api/', globalLimiter);
app.use('/api/auth/login',         authLimiter);
app.use('/api/auth/admin/login',   authLimiter);
app.use('/api/auth/faculty/login', authLimiter);
app.use('/api/hod/auth/login',     authLimiter);
app.use('/api/auth/refresh',       authLimiter);

// ── Body Parsing ──────────────────────────────────────────────────────────────
// The Razorpay webhook signature is over the exact bytes received: keep them.
app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => {
    if (req.originalUrl.startsWith('/api/fees/webhooks/')) req.rawBody = Buffer.from(buf);
  },
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(compression());

// ── Logging ───────────────────────────────────────────────────────────────────
if (config.env !== 'test') {
  app.use(morgan('combined', {
    stream: { write: (msg) => logger.http(msg.trim()) },
  }));
}

// ── Static Files (uploads) ───────────────────────────────────────────────────
// A10: only staff photos (random names, images only) are public. Every other
// upload — faculty / meeting / transfer documents, exports — is read through
// GET /api/files/<kind>/<id>, which checks access; /uploads/<other> is 404.
app.use('/uploads/photos', (req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(path.join(uploadPath, 'photos'), { index: false, dotfiles: 'deny' }));
app.use('/uploads', (req, res) => res.status(404).json({
  success: false,
  message: 'Not found.',
  error: { code: 'NOT_FOUND', message: 'Files are downloaded through /api/files.', details: null },
}));

// ── Health Check ──────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({
  status: 'ok',
  environment: config.env,
  timestamp: new Date().toISOString(),
}));

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api', routes);
app.get('/', (req, res) => res.json({
  status: 'ok',
  message: 'Unified ERP backend is running',
  timestamp: new Date().toISOString(),
}));

// ── Error Handling ────────────────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// Deny by default: refuse to start with any /api route lacking an access rule.
assertRouteCoverage(app);

module.exports = app;
