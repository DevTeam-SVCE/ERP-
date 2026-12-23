/**
 * Unified Error Handler Middleware
 * Merged from Admin-erp and education_erp error handling patterns
 * Handles API errors, database errors, and validation errors
 */

const { ApiError } = require('../utils/response');
const { mapDbError, CUSTOM_DB_ERRORS } = require('../utils/dbErrors');
const { logger } = require('../utils/logger');
const config = require('../config');
const { genericBody } = require('./requestContext');

/**
 * 404 Not Found Handler
 * Place this after all routes
 */
// error.code when the error carries none (BACKEND_PLAN §3.2).
const DEFAULT_CODES = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'DUPLICATE',
  413: 'PAYLOAD_TOO_LARGE',
  423: 'LOCKED',
  429: 'RATE_LIMITED',
};

const notFound = (req, res, next) => {
  const error = new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`);
  next(error);
};

/**
 * Global Error Handler
 * Handles all errors thrown in the application
 */
const errorHandler = (err, req, res, next) => {
  let statusCode = 500;
  let message = 'Internal Server Error';
  let details = null;

  // Handle ApiError
  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    details = err.details;
  } else if (err.statusCode || err.status) {
    // Handle errors with statusCode property
    statusCode = err.statusCode || err.status;
    message = err.message || message;
    // body-parser: never echo the parser's message
    if (err.type === 'entity.parse.failed') message = 'Malformed JSON body';
  }

  // Business-rule errors raised by the database (Phase 1B SQLSTATEs EL423, EWF01 …)
  let errorCode = err instanceof ApiError && typeof err.code === 'string' ? err.code : null;
  const dbMapped = mapDbError(err);
  if (dbMapped && Object.prototype.hasOwnProperty.call(CUSTOM_DB_ERRORS, err.code)) {
    statusCode = dbMapped.status;
    message = dbMapped.message;
    errorCode = dbMapped.code;
  }

  // PostgreSQL Errors (pg library)
  if (err.code === '23505') {
    // Unique violation
    statusCode = 409;
    message = 'A record with the same unique value already exists';
    
    // Extract field name from error if available
    if (err.detail) {
      const match = err.detail.match(/Key \(([^)]+)\)/);
      if (match) {
        details = { field: match[1] };
      }
    }
  }

  if (err.code === '23503') {
    // Foreign key violation
    statusCode = 400;
    message = 'Invalid reference: related record does not exist';
  }

  if (err.code === '23502') {
    // Not null violation
    statusCode = 400;
    message = 'Required field is missing';
    
    if (err.column) {
      details = { field: err.column };
    }
  }

  if (err.code === '22P02') {
    // Invalid text representation
    statusCode = 400;
    message = 'Invalid data format';
  }

  // Multer errors (file upload)
  if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 413;
    message = 'File size too large';
  }

  if (err.code === 'LIMIT_FILE_COUNT') {
    statusCode = 400;
    message = 'Too many files uploaded';
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    statusCode = 400;
    message = 'Unexpected file field';
  }

  // JWT Errors
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token has expired';
  }

  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
  }

  // Validation Errors (express-validator)
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
    details = err.errors;
  }

  // Log server errors (5xx) - ALWAYS log with full details (server side only)
  if (statusCode >= 500) {
    logger.error(`${statusCode} - ${err.message || message}`, {
      requestId: req.id,
      url: req.originalUrl,
      method: req.method,
      ip: req.ip,
      user: req.user?.username || req.user?.email || 'anonymous',
      stack: err.stack,
      error: err.message,
      fullError: err,
    });
    
    // Also console log in development for immediate visibility
    if (config.env === 'development') {
      console.error('❌ 500 ERROR DETAILS:');
      console.error('URL:', req.originalUrl);
      console.error('Method:', req.method);
      console.error('Error:', err.message);
      console.error('Stack:', err.stack);
      console.error('Full Error:', err);
    }
  } else if (statusCode >= 400 && config.env === 'development') {
    // Log client errors in development
    // details in the line itself: the console format leaves out the metadata
    logger.warn(`${statusCode} - ${message}${details ? ` ${JSON.stringify(details).slice(0, 500)}` : ''}`, {
      url: req.originalUrl,
      method: req.method,
      error: err.message,
    });
  }

  if (!errorCode) errorCode = DEFAULT_CODES[statusCode] || (statusCode >= 500 ? 'INTERNAL' : null);

  // A11: a server error never reaches the client — no message, detail or
  // stack from the database, driver or code. The request id ties the generic
  // reply to the server log.
  // The one exception: an ApiError the code marks `expose` (a message we
  // wrote for users, e.g. "online payment is not available") keeps its
  // message and code. Never set it on errors carrying outside text.
  if (statusCode >= 500) {
    res.locals.safeErrorBody = true;
    if (err instanceof ApiError && err.expose && errorCode) {
      return res.status(statusCode).json({
        success: false,
        message,
        error: { code: errorCode, message, requestId: req.id, details: null },
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(statusCode).json(genericBody(req, statusCode));
  }

  // Send error response
  return res.status(statusCode).json({
    success: false,
    message,
    ...(details && { details }),
    ...(errorCode && { error: { code: errorCode, message, details } }),
    timestamp: new Date().toISOString(),
  });
};

/**
 * Async Error Wrapper (alternative to asyncHandler utility)
 * Wraps async route handlers to catch errors
 * 
 * @param {Function} fn - Async route handler
 * @returns {Function} Express middleware
 */
const catchAsync = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

module.exports = {
  notFound,
  errorHandler,
  catchAsync,
};
