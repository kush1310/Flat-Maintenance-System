// backend/security.js
/**
 * Security utilities, RBAC middleware, Zod schemas, and cryptographic helpers
 * aligned with OWASP API Top 10 and EHEv1-eBook security countermeasures.
 */

const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const PRIVILEGED_ROLES = new Set(["admin", "secretary", "treasurer", "committee_member"]);
const ALL_ROLES = new Set(["admin", "secretary", "treasurer", "committee_member", "resident"]);
const VALID_MONTHS = new Set(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
const VALID_FLAT_STATUSES = new Set(["Owned", "Rented", "Empty"]);
const VALID_PAYMENT_MODES = new Set(["Cash", "UPI", "Bank Transfer", "Cheque"]);
const VALID_COMPLAINT_CATEGORIES = new Set(["Water", "Lift", "Electrical", "Plumbing", "Cleanliness", "Security", "Maintenance", "Other"]);
const VALID_PRIORITIES = new Set(["Low", "Medium", "High", "Urgent"]);

let runtimeDevSecret = null;

/**
 * getJwtSecret
 *
 * Resolves the 512-bit (64-byte) symmetric JWT signing key strictly from environment configuration.
 * Paired with HS512, a 512-bit random secret retains 256 bits of effective security
 * against Grover's quantum key-search algorithm.
 *
 * @returns {string} Active 512-bit HMAC-SHA512 signing secret.
 * @throws {Error} In production when JWT_SECRET is missing or shorter than 64 chars.
 */
function getJwtSecret() {
  const envSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : "";
  if (envSecret.length >= 64) {
    return envSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: JWT_SECRET must be at least 64 characters (512-bit entropy) for HS512 in production.");
  }
  if (!runtimeDevSecret) {
    runtimeDevSecret = crypto.randomBytes(64).toString("hex");
    console.warn("[Security] JWT_SECRET missing or under 64 chars; using ephemeral 512-bit CSPRNG secret for local dev.");
  }
  return runtimeDevSecret;
}

/**
 * escapeHtml
 *
 * Neutralizes HTML metacharacters before template interpolation to block XSS.
 *
 * @param  {unknown} input - Untrusted value.
 * @returns {string} Escaped string safe for HTML body interpolation.
 */
function escapeHtml(input) {
  const str = String(input ?? "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * sanitizePlainText
 *
 * Removes control characters and bounds length to prevent payload bloat.
 *
 * @param  {unknown} input  - User-supplied string.
 * @param  {number}  maxLen - Maximum permitted length.
 * @returns {string} Trimmed sanitized text.
 */
function sanitizePlainText(input, maxLen = 500) {
  return String(input ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim()
    .slice(0, maxLen);
}

/**
 * hashOtp
 *
 * Computes a salted SHA-256 hash of a 6-digit OTP so raw OTP values are never persisted.
 *
 * @param  {string} otpCode - Plain 6-digit OTP.
 * @param  {string} email   - Target normalized email.
 * @returns {string} Hex digest.
 */
function hashOtp(otpCode, email) {
  return crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${email.toLowerCase().trim()}:${otpCode.trim()}`)
    .digest("hex");
}

/**
 * timingSafeHexEqual
 *
 * Constant-time comparison preventing timing side-channel verification attacks.
 *
 * @param  {string} hexA - First hex digest.
 * @param  {string} hexB - Second hex digest.
 * @returns {boolean} True when lengths and bytes match exactly.
 */
function timingSafeHexEqual(hexA, hexB) {
  if (typeof hexA !== "string" || typeof hexB !== "string") return false;
  if (hexA.length !== hexB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(hexA, "utf8"), Buffer.from(hexB, "utf8"));
}

/**
 * isStrongPassword
 *
 * Enforces EHEv1-eBook Module 04 password policy (>= 8 chars, upper, lower, digit, symbol).
 *
 * @param  {string} password - Candidate password.
 * @returns {boolean} True if strong.
 */
function isStrongPassword(password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 128) return false;
  return /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password);
}

/**
 * isValidEmail
 *
 * @param  {string} email - Email address candidate.
 * @returns {boolean} True if RFC-compatible format.
 */
function isValidEmail(email) {
  if (typeof email !== "string") return false;
  const trimmed = email.trim();
  return trimmed.length >= 5 && trimmed.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * extractBearerOrCookieToken
 *
 * Extracts JWT from Authorization: Bearer header (mobile native storage) or httpOnly cookie (web).
 *
 * @param  {import('express').Request} req - Express request.
 * @returns {string|null} Raw JWT string or null.
 */
function extractBearerOrCookieToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.length > 10) return token;
  }
  if (req.cookies && req.cookies.shreeji_session) {
    return req.cookies.shreeji_session;
  }
  if (req.cookies && req.cookies.admin_session) {
    return req.cookies.admin_session;
  }
  return null;
}

/**
 * authenticateToken
 *
 * Express middleware validating JWT integrity, issuer, and role membership.
 */
function authenticateToken(req, res, next) {
  const token = extractBearerOrCookieToken(req);
  if (!token) {
    return res.status(401).json({ success: false, message: "Authentication required." });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ["HS512"],
      issuer: "shreeji-complex-finance",
    });

    if (!decoded || !decoded.username || !ALL_ROLES.has(decoded.role)) {
      return res.status(403).json({ success: false, message: "Invalid session claims." });
    }

    req.user = {
      username: decoded.username,
      role: decoded.role,
      flatNumber: decoded.flatNumber || null,
      fullName: decoded.fullName || decoded.username,
    };
    return next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Session expired or invalid. Please sign in again." });
  }
}

/**
 * requireRole
 *
 * Express middleware enforcing RBAC authorization strictly on the server.
 *
 * @param  {...string} allowedRoles - Permitted role identifiers.
 * @returns {import('express').RequestHandler} Authorization middleware.
 */
function requireRole(...allowedRoles) {
  const roleSet = new Set(allowedRoles);
  return (req, res, next) => {
    if (!req.user || !roleSet.has(req.user.role)) {
      return res.status(403).json({ success: false, message: "Access denied for your role." });
    }
    return next();
  };
}

/**
 * isPrivilegedRole
 *
 * Determines whether a user role holds society management authority.
 *
 * @param  {string} role - Account role identifier.
 * @returns {boolean} True for admin, secretary, treasurer, or committee_member.
 */
function isPrivilegedRole(role) {
  return PRIVILEGED_ROLES.has(role);
}

/**
 * signSessionJwt
 *
 * Generates a signed JWT carrying strict identity, role, and flat assignment claims.
 *
 * @param  {{ username: string, role: string, flatNumber: string|null, fullName: string }} userPayload
 * @returns {string} Signed JWT valid for 12 hours.
 */
function signSessionJwt(userPayload) {
  return jwt.sign(
    {
      username: userPayload.username,
      role: userPayload.role,
      flatNumber: userPayload.flatNumber || null,
      fullName: userPayload.fullName || userPayload.username,
    },
    getJwtSecret(),
    {
      algorithm: "HS512",
      expiresIn: "12h",
      issuer: "shreeji-complex-finance",
    }
  );
}

module.exports = {
  PRIVILEGED_ROLES,
  ALL_ROLES,
  VALID_MONTHS,
  VALID_FLAT_STATUSES,
  VALID_PAYMENT_MODES,
  VALID_COMPLAINT_CATEGORIES,
  VALID_PRIORITIES,
  getJwtSecret,
  escapeHtml,
  sanitizePlainText,
  hashOtp,
  timingSafeHexEqual,
  isStrongPassword,
  isValidEmail,
  extractBearerOrCookieToken,
  authenticateToken,
  requireRole,
  isPrivilegedRole,
  signSessionJwt,
};
