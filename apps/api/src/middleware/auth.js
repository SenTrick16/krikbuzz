import { verifyAuthToken } from '../services/authService.js';
import { HttpError } from '../utils/httpError.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function requireAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new HttpError(401, 'Bearer authentication token required'));
  }
  try {
    req.user = verifyAuthToken(token);
    return next();
  } catch (err) {
    return next(err);
  }
}

export function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    req.user = verifyAuthToken(token);
  } catch {
    req.user = null;
  }
  return next();
}

export function requireRole(role) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new HttpError(401, 'Authentication required'));
    }
    if (req.user.role !== role) {
      return next(new HttpError(403, `Forbidden: ${role} role required`));
    }
    return next();
  };
}
