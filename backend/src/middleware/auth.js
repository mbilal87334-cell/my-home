import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';

const FALLBACK_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export function normalizeRole(role) {
  const r = String(role || '').trim().toUpperCase();
  if (r === 'ADMIN' || r === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (r === 'MANAGER' || r === 'PROJECT_ADMIN') return 'PROJECT_ADMIN';
  if (r === 'ENGINEER' || r === 'SITE_ENGINEER') return 'ENGINEER';
  if (r === 'ACCOUNTANT' || r === 'FINANCE') return 'ACCOUNTANT';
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

function safeParseJson(raw, fallback = {}) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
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
        `SELECT id, full_name, email, phone, role, preferred_lang, is_active, permissions_json FROM users WHERE id = $1`,
        [Number(payload.sub)]
      );
      if (!user || !user.is_active) {
        return res.status(401).json({ error: 'Invalid or deactivated user session.' });
      }
      req.user = {
        ...user,
        role: normalizeRole(user.role),
        permissions: safeParseJson(user.permissions_json, {}),
      };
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
export const requireStaffPortal = requireRoles('SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT');
export const requireFinanceAccess = requireRoles('SUPER_ADMIN', 'PROJECT_ADMIN', 'ACCOUNTANT');
export const requireEngineeringAccess = requireRoles('SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER');
export const requireAdminPortal = requireRoles('SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT');
export const requireAdmin = requireAdminPortal;

export function requireAdminWritesOnly(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const role = normalizeRole(req.user?.role);
  if (role === 'SUPER_ADMIN' || role === 'PROJECT_ADMIN' || role === 'ENGINEER' || role === 'ACCOUNTANT') {
    return next();
  }
  return res.status(403).json({
    error: 'Read-only House Owner access: authorized staff must make record changes.',
  });
}

export function requireFinanceWritesOnly(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const role = normalizeRole(req.user?.role);
  if (role === 'SUPER_ADMIN' || role === 'PROJECT_ADMIN' || role === 'ACCOUNTANT') {
    return next();
  }
  return res.status(403).json({
    error: 'Finance permission required: only Accountant, Project Admin, or Super Admin can modify financial records.',
  });
}

export function requireEngineeringWritesOnly(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const role = normalizeRole(req.user?.role);
  if (role === 'SUPER_ADMIN' || role === 'PROJECT_ADMIN' || role === 'ENGINEER') {
    return next();
  }
  return res.status(403).json({
    error: 'Site Engineering permission required: only Site Engineer, Project Admin, or Super Admin can modify site engineering records.',
  });
}

export function requireExpenseWriteOrPermittedOwner(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const role = normalizeRole(req.user?.role);
  if (role === 'SUPER_ADMIN' || role === 'PROJECT_ADMIN' || role === 'ACCOUNTANT') {
    return next();
  }
  if (
    role === 'HOUSE_OWNER' &&
    req.method === 'POST' &&
    Boolean(req.projectPermissions?.can_add_expense || req.user?.permissions?.can_add_expense)
  ) {
    return next();
  }
  return res.status(403).json({
    error:
      role === 'HOUSE_OWNER'
        ? 'Permission required: your House Owner account does not have permission to add expenses on this project.'
        : 'Finance permission required: only Accountant, Project Admin, or Super Admin can modify financial records.',
  });
}

export function requireBillWriteOrPermittedOwner(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const role = normalizeRole(req.user?.role);
  if (role === 'SUPER_ADMIN' || role === 'PROJECT_ADMIN' || role === 'ENGINEER' || role === 'ACCOUNTANT') {
    return next();
  }
  if (
    role === 'HOUSE_OWNER' &&
    req.method === 'POST' &&
    Boolean(req.projectPermissions?.can_upload_bill || req.user?.permissions?.can_upload_bill)
  ) {
    return next();
  }
  return res.status(403).json({
    error: 'Read-only House Owner access: bill upload permission is required from Administrator.',
  });
}
