/**
 * Request id + server-error safety net.
 *
 * Every request gets an id (a well-formed incoming X-Request-Id is kept),
 * returned in the X-Request-Id header and written to every server-error log.
 *
 * No 5xx response ever carries a raw error: the global error handler sends a
 * generic body, and for older controllers that answer `res.status(500).json(
 * { message: err.message })` themselves, res.json is wrapped so any 5xx body
 * that did not come from the error handler is logged and replaced.
 */

const crypto = require('crypto');
const { logger } = require('../utils/logger');

const INCOMING_ID = /^[A-Za-z0-9._-]{8,64}$/;

const genericBody = (req, status) => ({
  success: false,
  message: 'Internal Server Error',
  error: {
    code: status === 503 ? 'UNAVAILABLE' : 'INTERNAL',
    message: 'Something went wrong. Please try again; if it keeps happening, quote the request id.',
    requestId: req.id,
    details: null,
  },
  timestamp: new Date().toISOString(),
});

function requestContext(req, res, next) {
  const incoming = req.get('X-Request-Id');
  req.id = incoming && INCOMING_ID.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);

  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 500 && !res.locals.safeErrorBody) {
      logger.error(`${res.statusCode} sent by a handler — body replaced`, {
        requestId: req.id,
        method: req.method,
        url: req.originalUrl,
        error: body && typeof body === 'object' ? body.message || body.error : String(body),
      });
      return json(genericBody(req, res.statusCode));
    }
    return json(body);
  };
  next();
}

module.exports = { requestContext, genericBody };
