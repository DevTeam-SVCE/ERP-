/**
 * Access rules — deny by default (BACKEND_PLAN §2.4).
 *
 *   router.get('/x', access({ roles: ['hod'], scope: hodOfSection }), handler)
 *
 *   - authenticates (once per request) and requires one of `roles`, held
 *     actively, on this session's portal → otherwise 403 FORBIDDEN;
 *   - `scope(req, principal, matchingRoles)` must resolve truthy → otherwise
 *     404 NOT_FOUND (records outside the caller's scope are not revealed).
 *
 * assertRouteCoverage(app) refuses to start the app when any /api route has
 * no access rule on its own stack or on a router it is mounted under.
 */

const { ApiError } = require('../utils/response');
const { resolvePrincipal } = require('./authenticate');
const { activeRoles } = require('../services/portalGate');

const ACCESS = Symbol.for('svce.erp.access');

const tag = (fn, rule) => Object.assign(fn, { [ACCESS]: rule });

function access({ roles, scope } = {}) {
  if (!Array.isArray(roles) || roles.length === 0) {
    throw new Error('access(): `roles` must list at least one role');
  }
  if (scope && typeof scope !== 'function') throw new Error('access(): `scope` must be a function');

  return tag(async function accessRule(req, res, next) {
    try {
      const principal = await resolvePrincipal(req);
      const matching = activeRoles(principal, principal.portal).filter((r) => roles.includes(r.role));
      if (matching.length === 0) {
        throw new ApiError(403, 'You do not have access to this resource.', null, 'FORBIDDEN');
      }
      if (scope && !(await scope(req, principal, matching))) {
        throw new ApiError(404, 'Not found.', null, 'NOT_FOUND');
      }
      return next();
    } catch (err) {
      return next(err);
    }
  }, { roles, scoped: !!scope });
}

/** Explicitly public (login, health). Routes below may still authenticate. */
access.public = () => tag(function publicAccess(req, res, next) { next(); }, { public: true });

/** Any valid session, any role. Use sparingly (/auth/me, notifications). */
access.authenticated = () => tag(function anySession(req, res, next) {
  resolvePrincipal(req).then(() => next(), next);
}, { authenticated: true });

const isAccess = (fn) => !!(fn && fn[ACCESS]);

function layerPrefix(layer) {
  if (!layer.regexp || layer.regexp.fast_slash) return '';
  return layer.regexp.source
    .replace(/^\^/, '')
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
    .replace(/\\\//g, '/');
}

/** Every route under /api without an access rule, as "METHOD /path". */
function listUncoveredRoutes(app) {
  const missing = [];

  const walk = (stack, inheritedCover, prefix) => {
    let coverAll = inheritedCover;
    const coveredMounts = new Set();
    for (const layer of stack) {
      if (layer.route) {
        const covered = coverAll
          || coveredMounts.has(String(layer.regexp))
          || layer.route.stack.some((l) => isAccess(l.handle));
        if (!covered && `${prefix}${layer.route.path}`.startsWith('/api')) {
          const methods = Object.keys(layer.route.methods).map((m) => m.toUpperCase()).join(',');
          missing.push(`${methods} ${prefix}${layer.route.path}`);
        }
      } else if (layer.name === 'router' && layer.handle && Array.isArray(layer.handle.stack)) {
        walk(layer.handle.stack, coverAll || coveredMounts.has(String(layer.regexp)), prefix + layerPrefix(layer));
      } else if (isAccess(layer.handle)) {
        if (layer.regexp.fast_slash) coverAll = true;
        else coveredMounts.add(String(layer.regexp));
      }
    }
  };

  walk(app._router.stack, false, '');
  return missing;
}

function assertRouteCoverage(app) {
  const missing = listUncoveredRoutes(app);
  if (missing.length) {
    throw new Error(`Routes without an access rule (deny by default):\n  ${missing.join('\n  ')}`);
  }
}

module.exports = {
  access, isAccess, listUncoveredRoutes, assertRouteCoverage,
};
