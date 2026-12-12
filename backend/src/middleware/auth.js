import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';

const FALLBACK_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export function normalizeRole(role) {
  const r = String(role || '').trim();
  if (r === 'admin' || r === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (r === 'manager' || r === 'PROJECT_ADMIN') return 'PROJECT_ADMIN';
  return 'HOUSE_OWNER';
}

export function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable (min 16 chars) is required in production.');
  }
  return process.env.DEV_JWT_SECRET || FALLBACK_DEV_SECRET;
}

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: normalizeRole(user.role),
      name: user.full_name,
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret());
}

export function extractTokenFromRequest(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.hct_token) {
    return req.cookies.hct_token;
  }
  return null;
}

export function requireAuth(db) {
  return async (req, res, next) => {
    try {
      const token = extractTokenFromRequest(req);
      if (!token) {
        return res.status(401).json({ error: 'Authentication required. Please log in.' });
      }
      const payload = verifyAuthToken(token);
      const user = await db.get(
        `SELECT id, full_name, email, phone, role, preferred_lang, is_active FROM users WHERE id = $1`,
        [Number(payload.sub)]
      );
      if (!user || !user.is_active) {
        return res.status(401).json({ error: 'Invalid or deactivated user session.' });
      }
      req.user = { ...user, role: normalizeRole(user.role) };
      next();
    } catch (_err) {
      return res.status(401).json({ error: 'Session expired or invalid token. Please log in again.' });
    }
  };
}

export function requireRoles(...allowedRoles) {
  const set = new Set(allowedRoles.map(normalizeRole));
  return (req, res, next) => {
    const role = normalizeRole(req.user?.role);
    if (!req.user || !set.has(role)) {
      return res.status(403).json({
        error: `Permission denied: requires ${allowedRoles.join(' or ')} access.`,
      });
    }
    next();
  };
}

export const requireSuperAdmin = requireRoles('SUPER_ADMIN');
export const requireAdminPortal = requireRoles('SUPER_ADMIN', 'PROJECT_ADMIN');
export const requireAdmin = requireAdminPortal;

export function requireAdminWritesOnly(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const role = normalizeRole(req.user?.role);
  if (role === 'SUPER_ADMIN' || role === 'PROJECT_ADMIN') {
    return next();
  }
  return res.status(403).json({
    error: 'Read-only House Owner access: administrators must make record changes.',
  });
}
