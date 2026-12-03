// server.js
/**
 * Shreeji Complex Finance — Express API & Web Server
 *
 * Security & Architecture Controls (OWASP API Top 10 & EHEv1-eBook):
 *   - Parameterized Neon/PostgreSQL queries across every endpoint
 *   - Dual JWT verification (Bearer header for Android Keystore + HttpOnly cookie for Web)
 *   - Strict server-side RBAC (secretary, treasurer, committee_member, resident)
 *   - Resident flat-number isolation preventing IDOR across apartments
 *   - Brute-force lockout, rate limiting, Helmet CSP, and Zod schema validation
 *   - Brevo SMTP/REST transactional email with HTML output escaping
 */

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");
const { z } = require("zod");

const { pool, query, initDB, recordAuditLog } = require("./backend/db");
const {
  PRIVILEGED_ROLES,
  VALID_MONTHS,
  VALID_FLAT_STATUSES,
  VALID_PAYMENT_MODES,
  VALID_COMPLAINT_CATEGORIES,
  VALID_PRIORITIES,
  sanitizePlainText,
  hashOtp,
  timingSafeHexEqual,
  isStrongPassword,
  isValidEmail,
  authenticateToken,
  requireRole,
  isPrivilegedRole,
  signSessionJwt,
} = require("./backend/security");
const {
  sendTransactionalEmail,
  buildOtpEmailHtml,
  buildReceiptEmailHtml,
} = require("./backend/emailService");

const app = express();
const port = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: "same-site" },
  })
);

const allowedOrigins = new Set([
  "https://localhost",
  "http://localhost",
  "http://localhost:5173",
  "http://localhost:3000",
  "capacitor://localhost",
  "https://shreejicomplexfinance.onrender.com",
]);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      if (process.env.CORS_ORIGIN && origin === process.env.CORS_ORIGIN.trim()) {
        return callback(null, true);
      }
      return callback(new Error("CORS origin not permitted."));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "8mb" }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "dist")));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many authentication attempts. Try again in 15 minutes." },
});

const otpLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many OTP requests. Please wait 5 minutes." },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api", apiLimiter);

const generateNumericOtp = () => crypto.randomInt(100000, 999999).toString();

/**
 * storeHashedOtp
 *
 * Persists a salted HMAC-SHA256 OTP digest valid for 5 minutes.
 */
async function storeHashedOtp(type, targetEmail, otpCode) {
  const normalizedEmail = targetEmail.toLowerCase().trim();
  const digest = hashOtp(otpCode, normalizedEmail);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await query(
    "INSERT INTO otp_store (target_email, otp_type, otp_code, expires_at) VALUES ($1, $2, $3, $4)",
    [normalizedEmail, type, digest, expiresAt]
  );
}

/**
 * verifyHashedOtp
 *
 * Verifies an OTP against the latest unexpired, unused row using constant-time equality.
 * Locks out after 5 failed attempts on the active challenge.
 */
async function verifyHashedOtp(type, targetEmail, otpCode) {
  const normalizedEmail = targetEmail.toLowerCase().trim();
  const latest = await query(
    `SELECT id, otp_code, attempts
     FROM otp_store
     WHERE otp_type = $1 AND target_email = $2 AND expires_at > NOW() AND verified = FALSE
     ORDER BY id DESC LIMIT 1`,
    [type, normalizedEmail]
  );

  if (latest.rowCount === 0) return false;
  const row = latest.rows[0];
  if (row.attempts >= 5) return false;

  const candidateDigest = hashOtp(otpCode, normalizedEmail);
  const matches = timingSafeHexEqual(candidateDigest, row.otp_code);

  if (!matches) {
    await query("UPDATE otp_store SET attempts = attempts + 1 WHERE id = $1", [row.id]);
    return false;
  }

  await query("UPDATE otp_store SET verified = TRUE WHERE id = $1", [row.id]);
  return true;
}

/**
 * setSessionCookie
 *
 * Sets an HttpOnly session cookie for web clients while also returning the Bearer token for mobile.
 */
function setSessionCookie(res, token) {
  res.cookie("shreeji_session", token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "strict" : "lax",
    maxAge: 12 * 60 * 60 * 1000,
  });
}

/**
 * pushNotificationRow
 *
 * Inserts an in-app and Android-pollable notification record into PostgreSQL.
 */
async function pushNotificationRow({ targetUsername = null, targetFlat = null, targetRole = null, title, message, eventType = "info" }) {
  await query(
    `INSERT INTO notifications (target_username, target_flat, target_role, title, message, event_type)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [targetUsername, targetFlat, targetRole, sanitizePlainText(title, 140), sanitizePlainText(message, 500), eventType]
  );
}

/* ============================================================================
   HEALTH & CAPABILITY ENDPOINT
   ============================================================================ */

app.get("/api/health", async (_req, res) => {
  try {
    await query("SELECT 1");
    return res.json({ status: "ok", database: "connected", version: "1.0.0" });
  } catch (err) {
    return res.status(503).json({
      status: "degraded",
      database: pool ? "error" : "unconfigured",
      version: "1.0.0",
    });
  }
});

/* ============================================================================
   AUTHENTICATION, REGISTRATION, OTP & CONSENT ROUTES
   ============================================================================ */

const loginSchema = z.object({
  username: z.string().trim().min(2).max(150),
  password: z.string().min(1).max(128),
});

async function handleLoginSendOtp(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Valid username/email and password required." });
  }

  const identifier = parsed.data.username.trim();
  const password = parsed.data.password;

  try {
    const userRes = await query(
      "SELECT * FROM users WHERE username = $1 OR LOWER(email) = $2 LIMIT 1",
      [identifier, identifier.toLowerCase()]
    );

    if (userRes.rowCount === 0) {
      return res.status(401).json({ success: false, message: "Invalid credentials." });
    }

    const user = userRes.rows[0];
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: "Account is deactivated. Contact the Society Secretary." });
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return res.status(423).json({ success: false, message: "Account temporarily locked after repeated failures. Try again later." });
    }

    const passwordMatch = bcrypt.compareSync(password, user.password_hash);
    if (!passwordMatch) {
      const nextFailures = (user.failed_login_attempts || 0) + 1;
      const lockUntil = nextFailures >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await query(
        "UPDATE users SET failed_login_attempts = $1, locked_until = $2 WHERE id = $3",
        [nextFailures, lockUntil, user.id]
      );
      await recordAuditLog({
        actorUsername: user.username,
        actorRole: user.role,
        action: "LOGIN_FAILED",
        ipAddress: req.ip,
      });
      return res.status(401).json({ success: false, message: "Invalid credentials." });
    }

    await query("UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1", [user.id]);

    const otp = generateNumericOtp();
    await storeHashedOtp("login", user.email, otp);

    const html = buildOtpEmailHtml(
      "Sign-In Two-Factor Verification",
      `Hello ${user.full_name}, enter this 6-digit code to finish signing in (${user.role.replace("_", " ").toUpperCase()}):`,
      otp
    );
    await sendTransactionalEmail(user.email, "Shreeji Complex — Sign-In Verification OTP", html);

    return res.json({
      success: true,
      message: "Verification OTP sent to your registered email.",
      maskedEmail: user.email.replace(/(^.).*(@.*$)/, "$1***$2"),
    });
  } catch (err) {
    console.error("[Auth] login-send-otp error:", err.message);
    return res.status(500).json({ success: false, message: "Could not dispatch verification OTP." });
  }
}

app.post("/api/auth/login-send-otp", authLimiter, handleLoginSendOtp);
app.post("/api/login-send-otp", authLimiter, handleLoginSendOtp);

const verifyOtpSchema = z.object({
  username: z.string().trim().min(2).max(150),
  otp: z.string().trim().regex(/^\d{6}$/),
});

async function handleLoginVerifyOtp(req, res) {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Valid username and 6-digit OTP required." });
  }

  const identifier = parsed.data.username.trim();
  const otp = parsed.data.otp.trim();

  try {
    const userRes = await query(
      "SELECT * FROM users WHERE username = $1 OR LOWER(email) = $2 LIMIT 1",
      [identifier, identifier.toLowerCase()]
    );
    if (userRes.rowCount === 0) {
      return res.status(401).json({ success: false, message: "Invalid verification request." });
    }

    const user = userRes.rows[0];
    const ok = await verifyHashedOtp("login", user.email, otp);
    if (!ok) {
      return res.status(400).json({ success: false, message: "Invalid or expired OTP." });
    }

    const token = signSessionJwt({
      username: user.username,
      role: user.role,
      flatNumber: user.flat_number,
      fullName: user.full_name,
    });

    setSessionCookie(res, token);

    const consentRes = await query(
      "SELECT policy_version, terms_version, accepted_at FROM legal_consents WHERE username = $1 ORDER BY accepted_at DESC LIMIT 1",
      [user.username]
    );

    await recordAuditLog({
      actorUsername: user.username,
      actorRole: user.role,
      action: "LOGIN_SUCCESS",
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      token,
      user: {
        username: user.username,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        flatNumber: user.flat_number,
        biometricMandatory: isPrivilegedRole(user.role),
        hasAcceptedLegal: consentRes.rowCount > 0,
      },
    });
  } catch (err) {
    console.error("[Auth] login-verify-otp error:", err.message);
    return res.status(500).json({ success: false, message: "Verification failed." });
  }
}

app.post("/api/auth/login-verify-otp", authLimiter, handleLoginVerifyOtp);
app.post("/api/login-verify-otp", authLimiter, handleLoginVerifyOtp);

// Resident self-registration (strictly restricted to 'resident' role — privileged roles created by Secretary only)
const registerSendSchema = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9_.-]{4,40}$/),
  email: z.string().trim().email().max(150),
  fullName: z.string().trim().min(2).max(100),
  flatNumber: z.string().trim().regex(/^[1-6]0[1-4]$/),
  phone: z.string().trim().min(8).max(20).optional(),
  password: z.string().min(8).max(128),
});

app.post("/api/auth/register-send-otp", otpLimiter, async (req, res) => {
  const parsed = registerSendSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Please provide valid flat number (101–604), email, and credentials." });
  }
  const { username, email, password, flatNumber } = parsed.data;
  if (!isStrongPassword(password)) {
    return res.status(400).json({
      success: false,
      message: "Password must be 8+ characters with uppercase, lowercase, digit, and special character.",
    });
  }

  try {
    const dup = await query(
      "SELECT username FROM users WHERE username = $1 OR LOWER(email) = $2 LIMIT 1",
      [username, email.toLowerCase()]
    );
    if (dup.rowCount > 0) {
      return res.status(409).json({ success: false, message: "Username or email is already registered." });
    }

    const flatCheck = await query("SELECT flat_number FROM flats WHERE flat_number = $1", [flatNumber]);
    if (flatCheck.rowCount === 0) {
      return res.status(400).json({ success: false, message: "Invalid flat number." });
    }

    const otp = generateNumericOtp();
    await storeHashedOtp("register", email, otp);

    const html = buildOtpEmailHtml(
      "Resident Account Registration",
      `Enter this OTP to activate your Shreeji Complex resident account for Flat ${flatNumber}:`,
      otp
    );
    await sendTransactionalEmail(email.toLowerCase(), "Shreeji Complex — Registration OTP", html);
    return res.json({ success: true, message: "Verification OTP sent to your email." });
  } catch (err) {
    console.error("[Auth] register-send-otp error:", err.message);
    return res.status(500).json({ success: false, message: "Unable to send registration OTP." });
  }
});

app.post("/api/auth/register-verify", authLimiter, async (req, res) => {
  const schema = registerSendSchema.extend({ otp: z.string().trim().regex(/^\d{6}$/) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "All registration fields and 6-digit OTP are required." });
  }

  const { username, email, fullName, flatNumber, phone, password, otp } = parsed.data;
  if (!isStrongPassword(password)) {
    return res.status(400).json({ success: false, message: "Password policy not met." });
  }

  try {
    const ok = await verifyHashedOtp("register", email, otp);
    if (!ok) {
      return res.status(400).json({ success: false, message: "Invalid or expired OTP." });
    }

    const passwordHash = bcrypt.hashSync(password, 12);
    await query(
      `INSERT INTO users (username, email, password_hash, full_name, role, flat_number, phone)
       VALUES ($1, $2, $3, $4, 'resident', $5, $6)`,
      [username, email.toLowerCase(), passwordHash, sanitizePlainText(fullName, 100), flatNumber, sanitizePlainText(phone || "", 20)]
    );

    await query(
      "INSERT INTO flat_emails (flat_number, email) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [flatNumber, email.toLowerCase()]
    );

    const token = signSessionJwt({ username, role: "resident", flatNumber, fullName });
    setSessionCookie(res, token);

    await recordAuditLog({
      actorUsername: username,
      actorRole: "resident",
      action: "RESIDENT_REGISTERED",
      targetEntity: flatNumber,
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      token,
      user: {
        username,
        email: email.toLowerCase(),
        fullName,
        role: "resident",
        flatNumber,
        biometricMandatory: false,
        hasAcceptedLegal: false,
      },
    });
  } catch (err) {
    console.error("[Auth] register-verify error:", err.message);
    return res.status(500).json({ success: false, message: "Registration failed." });
  }
});

// Forgot password (OTP + explicit new password; never exposes plaintext passwords)
app.post("/api/forgot-send-otp", otpLimiter, async (req, res) => {
  const email = sanitizePlainText(req.body?.email || "", 150).toLowerCase();
  if (!isValidEmail(email)) {
    return res.status(400).json({ success: false, message: "Valid email required." });
  }

  try {
    const userRes = await query("SELECT username, full_name FROM users WHERE LOWER(email) = $1 LIMIT 1", [email]);
    if (userRes.rowCount === 0) {
      return res.json({ success: true, message: "If the email is registered, a recovery OTP has been dispatched." });
    }

    const otp = generateNumericOtp();
    await storeHashedOtp("forgot", email, otp);
    const html = buildOtpEmailHtml(
      "Password Recovery Verification",
      "Use this 6-digit code to set a new strong password for your Shreeji Complex account:",
      otp,
      "#ba1a1a"
    );
    await sendTransactionalEmail(email, "Shreeji Complex — Password Recovery OTP", html);
    return res.json({ success: true, message: "If the email is registered, a recovery OTP has been dispatched." });
  } catch (err) {
    console.error("[Auth] forgot-send-otp error:", err.message);
    return res.status(500).json({ success: false, message: "Failed to dispatch recovery OTP." });
  }
});

app.post("/api/forgot-verify-otp", authLimiter, async (req, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    otp: z.string().trim().regex(/^\d{6}$/),
    newPassword: z.string().min(8).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !isStrongPassword(parsed.data.newPassword)) {
    return res.status(400).json({
      success: false,
      message: "Email, 6-digit OTP, and a strong new password (8+ chars, upper, lower, digit, symbol) are required.",
    });
  }

  const email = parsed.data.email.toLowerCase();
  try {
    const ok = await verifyHashedOtp("forgot", email, parsed.data.otp);
    if (!ok) {
      return res.status(400).json({ success: false, message: "Invalid or expired OTP." });
    }
    const newHash = bcrypt.hashSync(parsed.data.newPassword, 12);
    await query(
      "UPDATE users SET password_hash = $1, failed_login_attempts = 0, locked_until = NULL, updated_at = NOW() WHERE LOWER(email) = $2",
      [newHash, email]
    );
    await recordAuditLog({ action: "PASSWORD_RESET", targetEntity: email, ipAddress: req.ip });
    return res.json({ success: true, message: "Password updated successfully. You may now sign in." });
  } catch (err) {
    console.error("[Auth] forgot-verify-otp error:", err.message);
    return res.status(500).json({ success: false, message: "Password reset failed." });
  }
});

app.get("/api/check-auth", authenticateToken, async (req, res) => {
  try {
    const consentRes = await query(
      "SELECT policy_version, terms_version, accepted_at FROM legal_consents WHERE username = $1 ORDER BY accepted_at DESC LIMIT 1",
      [req.user.username]
    );
    return res.json({
      authenticated: true,
      user: {
        ...req.user,
        biometricMandatory: isPrivilegedRole(req.user.role),
        hasAcceptedLegal: consentRes.rowCount > 0,
      },
    });
  } catch (err) {
    return res.json({ authenticated: true, user: req.user });
  }
});

app.post("/api/logout", (_req, res) => {
  res.clearCookie("shreeji_session");
  res.clearCookie("admin_session");
  return res.json({ success: true, message: "Logged out." });
});

app.post("/api/auth/consent", authenticateToken, async (req, res) => {
  const schema = z.object({
    policyVersion: z.string().trim().min(1).max(20),
    termsVersion: z.string().trim().min(1).max(20),
    notificationPermissionGranted: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid consent payload." });
  }

  try {
    await query(
      `INSERT INTO legal_consents (username, policy_version, terms_version, notification_permission_granted)
       VALUES ($1, $2, $3, $4)`,
      [
        req.user.username,
        parsed.data.policyVersion,
        parsed.data.termsVersion,
        parsed.data.notificationPermissionGranted,
      ]
    );
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Could not record legal consent." });
  }
});

app.post("/api/auth/fcm-token", authenticateToken, async (req, res) => {
  const token = sanitizePlainText(req.body?.token || "", 512);
  if (!token) return res.status(400).json({ success: false, message: "Token required." });
  await query("UPDATE users SET fcm_token = $1, updated_at = NOW() WHERE username = $2", [token, req.user.username]);
  return res.json({ success: true });
});

/* ============================================================================
   FLATS & MAINTENANCE PORTAL ROUTES
   ============================================================================ */

app.get("/api/flats", authenticateToken, async (req, res) => {
  try {
    const privileged = isPrivilegedRole(req.user.role);
    if (!privileged && !req.user.flatNumber) {
      return res.status(403).json({ success: false, message: "No flat linked to your resident account." });
    }

    const flatsQuery = privileged
      ? "SELECT * FROM flats ORDER BY flat_number ASC"
      : "SELECT * FROM flats WHERE flat_number = $1";
    const flatsParams = privileged ? [] : [req.user.flatNumber];

    const flatsRes = await query(flatsQuery, flatsParams);
    const emailsRes = privileged
      ? await query("SELECT * FROM flat_emails")
      : await query("SELECT * FROM flat_emails WHERE flat_number = $1", [req.user.flatNumber]);
    const statusRes = privileged
      ? await query("SELECT * FROM maintenance_status")
      : await query("SELECT * FROM maintenance_status WHERE flat_number = $1", [req.user.flatNumber]);
    const historyRes = privileged
      ? await query("SELECT * FROM payment_history ORDER BY payment_date DESC, id DESC")
      : await query("SELECT * FROM payment_history WHERE flat_number = $1 ORDER BY payment_date DESC, id DESC", [req.user.flatNumber]);

    const emailMap = {};
    emailsRes.rows.forEach((r) => {
      if (!emailMap[r.flat_number]) emailMap[r.flat_number] = [];
      emailMap[r.flat_number].push(r.email);
    });

    const statusMap = {};
    statusRes.rows.forEach((r) => {
      if (!statusMap[r.flat_number]) statusMap[r.flat_number] = {};
      if (!statusMap[r.flat_number][r.year]) statusMap[r.flat_number][r.year] = {};
      statusMap[r.flat_number][r.year][r.month] = r.paid;
    });

    const historyMap = {};
    historyRes.rows.forEach((r) => {
      if (!historyMap[r.flat_number]) historyMap[r.flat_number] = [];
      let parsedMonths = r.months;
      try {
        parsedMonths = JSON.parse(r.months);
      } catch (_) {}
      historyMap[r.flat_number].push({
        id: r.id,
        date: r.payment_date,
        year: r.year,
        months: parsedMonths,
        amount: parseFloat(r.amount),
        mode: r.mode,
        utrNumber: r.utr_number,
        remarks: r.remarks,
        recordedBy: r.recorded_by,
      });
    });

    const formatted = {};
    flatsRes.rows.forEach((r) => {
      formatted[r.flat_number] = {
        id: r.flat_number,
        name: r.flat_number,
        floor: r.floor_label,
        status: r.status,
        maintenanceAmount: parseFloat(r.maintenance_amount),
        emails: emailMap[r.flat_number] || [],
        maintenanceStatus: statusMap[r.flat_number] || {},
        paymentHistory: historyMap[r.flat_number] || [],
      };
    });

    return res.json(formatted);
  } catch (err) {
    console.error("[Flats] GET error:", err.message);
    return res.status(500).json({ success: false, message: "Failed to load flats data." });
  }
});

app.put("/api/flats/:flatNumber", authenticateToken, requireRole("secretary", "treasurer", "committee_member"), async (req, res) => {
  const flatNumber = sanitizePlainText(req.params.flatNumber, 10);
  const status = sanitizePlainText(req.body?.status || "", 20);
  if (!VALID_FLAT_STATUSES.has(status)) {
    return res.status(400).json({ success: false, message: "Status must be Owned, Rented, or Empty." });
  }

  try {
    const upd = await query(
      "UPDATE flats SET status = $1, updated_at = NOW() WHERE flat_number = $2",
      [status, flatNumber]
    );
    if (upd.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Flat not found." });
    }
    await recordAuditLog({
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: "FLAT_STATUS_UPDATED",
      targetEntity: flatNumber,
      metadata: { status },
      ipAddress: req.ip,
    });
    return res.json({ success: true, message: `Flat ${flatNumber} updated to ${status}.` });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to update flat status." });
  }
});

/* ============================================================================
   PAYMENTS, RECEIPTS & RESIDENT UPI INTENT RECONCILIATION
   ============================================================================ */

const addPaymentSchema = z.object({
  flatNumber: z.string().trim().regex(/^[1-6]0[1-4]$/),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  year: z.number().int().min(2023).max(2040),
  months: z.array(z.string().trim()).min(1).max(12),
  amount: z.number().positive().max(1000000),
  mode: z.string().trim(),
  utrNumber: z.string().trim().max(64).optional(),
  remarks: z.string().trim().max(300).optional(),
});

app.post("/api/payments", authenticateToken, requireRole("secretary", "treasurer", "committee_member"), async (req, res) => {
  const parsed = addPaymentSchema.safeParse({
    ...req.body,
    year: Number(req.body?.year),
    amount: Number(req.body?.amount),
  });
  if (!parsed.success || !VALID_PAYMENT_MODES.has(parsed.data.mode) || parsed.data.months.some((m) => !VALID_MONTHS.has(m))) {
    return res.status(400).json({ success: false, message: "Invalid payment fields." });
  }

  const { flatNumber, date, year, months, amount, mode, utrNumber, remarks } = parsed.data;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const historyMonths = months.map((m) => `${m} (${year})`);
    await client.query(
      `INSERT INTO payment_history (flat_number, payment_date, year, months, amount, mode, utr_number, remarks, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        flatNumber,
        date,
        year,
        JSON.stringify(historyMonths),
        amount,
        mode,
        sanitizePlainText(utrNumber || "", 64) || null,
        sanitizePlainText(remarks || "N/A", 300),
        req.user.username,
      ]
    );

    for (const month of months) {
      await client.query(
        `INSERT INTO maintenance_status (flat_number, year, month, paid)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (flat_number, year, month) DO UPDATE SET paid = TRUE, updated_at = NOW()`,
        [flatNumber, year, month]
      );
    }

    await client.query(
      `INSERT INTO budget_transactions (type, txn_date, amount, reason, recorded_by)
       VALUES ('Addition', $1, $2, $3, $4)`,
      [date, amount, `Flat ${flatNumber} - ${months.join(", ")} (${year})`, req.user.username]
    );

    await client.query("COMMIT");

    await pushNotificationRow({
      targetFlat: flatNumber,
      title: `Maintenance Paid — Flat ${flatNumber}`,
      message: `Rs. ${amount.toFixed(2)} received for ${months.join(", ")} (${year}) via ${mode}.`,
      eventType: "payment_confirmed",
    });

    await recordAuditLog({
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: "PAYMENT_RECORDED",
      targetEntity: flatNumber,
      metadata: { year, months, amount, mode },
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: "Payment recorded and budget credited." });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[Payments] Error:", err.message);
    return res.status(500).json({ success: false, message: "Failed to record payment." });
  } finally {
    client.release();
  }
});

app.post("/api/send-receipt", authenticateToken, requireRole("secretary", "treasurer", "committee_member"), async (req, res) => {
  const { flatNumber, emails, date, months, year, amount, mode, remarks, utrNumber } = req.body || {};
  if (!flatNumber || !Array.isArray(emails) || emails.length === 0 || !date || !Array.isArray(months) || !year || !amount || !mode) {
    return res.status(400).json({ success: false, message: "Receipt fields required." });
  }

  try {
    const htmlReceipt = buildReceiptEmailHtml({ flatNumber, date, months, year, amount, mode, remarks, utrNumber });
    for (const email of emails) {
      if (isValidEmail(email)) {
        await sendTransactionalEmail(email.trim(), `Maintenance Payment Receipt — Flat ${flatNumber}`, htmlReceipt);
      }
    }
    return res.json({ success: true, message: "Email receipts dispatched." });
  } catch (err) {
    console.error("[Receipt] Error:", err.message);
    return res.status(500).json({ success: false, message: "Payment saved, but email delivery failed." });
  }
});

app.get("/api/upi/config", authenticateToken, async (_req, res) => {
  try {
    const rows = await query("SELECT key, value FROM settings");
    const cfg = {};
    rows.rows.forEach((r) => {
      cfg[r.key] = r.value;
    });
    const vpa = cfg.upiVpa || "shreejicomplex.dummy@okaxis";
    const pn = cfg.upiPayeeName || "Shreeji Complex CHS";
    const mc = cfg.upiMerchantCode || "0000";
    const amount = Number(cfg.maintenanceAmount || 500);
    const mode = cfg.upiQrMode || "DUMMY";
    const note = cfg.upiQrNote || "Dummy Society QR configured";

    const upiUri = `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(pn)}&mc=${encodeURIComponent(mc)}&am=${amount.toFixed(2)}&cu=INR`;

    return res.json({
      vpa,
      payeeName: pn,
      merchantCode: mc,
      monthlyAmount: amount,
      qrMode: mode,
      qrNote: note,
      sampleUpiUri: upiUri,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Could not load UPI settings." });
  }
});

app.post("/api/upi/initiate", authenticateToken, async (req, res) => {
  const schema = z.object({
    flatNumber: z.string().trim().regex(/^[1-6]0[1-4]$/),
    year: z.number().int().min(2023).max(2040),
    months: z.array(z.string().trim()).min(1).max(12),
    upiAppPackage: z.string().trim().max(120).optional(),
    upiAppName: z.string().trim().max(80).optional(),
  });
  const parsed = schema.safeParse({ ...req.body, year: Number(req.body?.year) });
  if (!parsed.success || parsed.data.months.some((m) => !VALID_MONTHS.has(m))) {
    return res.status(400).json({ success: false, message: "Valid flat and unpaid months required." });
  }

  const { flatNumber, year, months, upiAppPackage, upiAppName } = parsed.data;
  if (!isPrivilegedRole(req.user.role) && req.user.flatNumber !== flatNumber) {
    return res.status(403).json({ success: false, message: "You can only pay maintenance for your own flat." });
  }

  try {
    const settingsRes = await query("SELECT key, value FROM settings");
    const cfg = {};
    settingsRes.rows.forEach((r) => (cfg[r.key] = r.value));

    const unitAmount = Number(cfg.maintenanceAmount || 500);
    const totalAmount = Number((unitAmount * months.length).toFixed(2));
    const vpa = cfg.upiVpa || "shreejicomplex.dummy@okaxis";
    const payeeName = cfg.upiPayeeName || "Shreeji Complex CHS";
    const txnRef = `SJC${Date.now()}${crypto.randomInt(100, 999)}`;
    const tn = `Flat ${flatNumber} Maint ${months.join(",")} ${year}`.slice(0, 50);

    const inserted = await query(
      `INSERT INTO payment_attempts (txn_ref, flat_number, initiated_by, year, months, amount, upi_app_package, upi_app_name, status)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, 'INITIATED')
       RETURNING id, txn_ref, amount, status, created_at`,
      [txnRef, flatNumber, req.user.username, year, JSON.stringify(months), totalAmount, upiAppPackage || null, upiAppName || null]
    );

    const upiUri = `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(payeeName)}&tr=${encodeURIComponent(txnRef)}&tn=${encodeURIComponent(tn)}&am=${totalAmount.toFixed(2)}&cu=INR`;

    return res.status(201).json({
      success: true,
      attempt: inserted.rows[0],
      upiUri,
    });
  } catch (err) {
    console.error("[UPI] initiate error:", err.message);
    return res.status(500).json({ success: false, message: "Failed to initiate UPI transaction." });
  }
});

app.post("/api/upi/complete", authenticateToken, async (req, res) => {
  const schema = z.object({
    txnRef: z.string().trim().min(6).max(64),
    status: z.enum(["PENDING_VERIFICATION", "FAILED", "CANCELLED"]),
    utrNumber: z.string().trim().max(64).optional(),
    failureReason: z.string().trim().max(300).optional(),
    upiAppName: z.string().trim().max(80).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid UPI completion payload." });
  }

  try {
    const existing = await query("SELECT * FROM payment_attempts WHERE txn_ref = $1", [parsed.data.txnRef]);
    if (existing.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Transaction reference not found." });
    }
    const row = existing.rows[0];
    if (!isPrivilegedRole(req.user.role) && row.initiated_by !== req.user.username && req.user.flatNumber !== row.flat_number) {
      return res.status(403).json({ success: false, message: "Unauthorized transaction update." });
    }

    await query(
      `UPDATE payment_attempts
       SET status = $1, utr_number = COALESCE($2, utr_number), failure_reason = COALESCE($3, failure_reason), upi_app_name = COALESCE($4, upi_app_name), updated_at = NOW()
       WHERE txn_ref = $5`,
      [
        parsed.data.status,
        sanitizePlainText(parsed.data.utrNumber || "", 64) || null,
        sanitizePlainText(parsed.data.failureReason || "", 300) || null,
        sanitizePlainText(parsed.data.upiAppName || "", 80) || null,
        parsed.data.txnRef,
      ]
    );

    if (parsed.data.status === "PENDING_VERIFICATION") {
      await pushNotificationRow({
        targetRole: "treasurer",
        title: `UPI Verification Needed — Flat ${row.flat_number}`,
        message: `Resident submitted Rs. ${Number(row.amount).toFixed(2)} via ${parsed.data.upiAppName || "UPI"} (Ref: ${parsed.data.txnRef}).`,
        eventType: "upi_pending",
      });
    }

    return res.json({ success: true, status: parsed.data.status });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to log UPI outcome." });
  }
});

app.get("/api/upi/attempts", authenticateToken, async (req, res) => {
  try {
    const privileged = isPrivilegedRole(req.user.role);
    const result = privileged
      ? await query("SELECT * FROM payment_attempts ORDER BY created_at DESC LIMIT 200")
      : await query("SELECT * FROM payment_attempts WHERE flat_number = $1 ORDER BY created_at DESC LIMIT 100", [req.user.flatNumber]);
    return res.json({ attempts: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Could not load transaction attempts." });
  }
});

app.post("/api/upi/attempts/:id/verify", authenticateToken, requireRole("secretary", "treasurer"), async (req, res) => {
  const id = Number(req.params.id);
  const decision = req.body?.decision === "approve" ? "VERIFIED" : req.body?.decision === "reject" ? "FAILED" : null;
  if (!Number.isInteger(id) || !decision) {
    return res.status(400).json({ success: false, message: "Valid attempt ID and decision (approve/reject) required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rowRes = await client.query("SELECT * FROM payment_attempts WHERE id = $1 FOR UPDATE", [id]);
    if (rowRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "Transaction not found." });
    }
    const attempt = rowRes.rows[0];
    if (attempt.status === "VERIFIED") {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, message: "Transaction already verified." });
    }

    await client.query(
      "UPDATE payment_attempts SET status = $1, verified_by = $2, failure_reason = $3, updated_at = NOW() WHERE id = $4",
      [decision, req.user.username, decision === "FAILED" ? sanitizePlainText(req.body?.reason || "Rejected during bank reconciliation", 300) : null, id]
    );

    if (decision === "VERIFIED") {
      const monthsArr = Array.isArray(attempt.months) ? attempt.months : JSON.parse(attempt.months);
      const todayIso = new Date().toISOString().slice(0, 10);
      const historyMonths = monthsArr.map((m) => `${m} (${attempt.year})`);
      await client.query(
        `INSERT INTO payment_history (flat_number, payment_date, year, months, amount, mode, utr_number, remarks, recorded_by)
         VALUES ($1, $2, $3, $4, $5, 'UPI', $6, $7, $8)`,
        [
          attempt.flat_number,
          todayIso,
          attempt.year,
          JSON.stringify(historyMonths),
          attempt.amount,
          attempt.utr_number || attempt.txn_ref,
          `Verified UPI (${attempt.upi_app_name || "App"})`,
          req.user.username,
        ]
      );
      for (const month of monthsArr) {
        await client.query(
          `INSERT INTO maintenance_status (flat_number, year, month, paid)
           VALUES ($1, $2, $3, TRUE)
           ON CONFLICT (flat_number, year, month) DO UPDATE SET paid = TRUE, updated_at = NOW()`,
          [attempt.flat_number, attempt.year, month]
        );
      }
      await client.query(
        "INSERT INTO budget_transactions (type, txn_date, amount, reason, recorded_by) VALUES ('Addition', $1, $2, $3, $4)",
        [todayIso, attempt.amount, `UPI Flat ${attempt.flat_number} - ${monthsArr.join(", ")} (${attempt.year})`, req.user.username]
      );
    }

    await client.query("COMMIT");

    await pushNotificationRow({
      targetFlat: attempt.flat_number,
      title: decision === "VERIFIED" ? `UPI Payment Approved — Flat ${attempt.flat_number}` : `UPI Verification Failed — Flat ${attempt.flat_number}`,
      message: decision === "VERIFIED"
        ? `Your UPI payment of Rs. ${Number(attempt.amount).toFixed(2)} has been verified and credited.`
        : `Your UPI entry (${attempt.txn_ref}) could not be matched. Please retry or contact the Treasurer.`,
      eventType: decision === "VERIFIED" ? "payment_confirmed" : "payment_failed",
    });

    if (decision === "VERIFIED") {
      const emailRes = await query("SELECT email FROM flat_emails WHERE flat_number = $1", [attempt.flat_number]);
      const monthsArr = Array.isArray(attempt.months) ? attempt.months : JSON.parse(attempt.months);
      const htmlReceipt = buildReceiptEmailHtml({
        flatNumber: attempt.flat_number,
        date: new Date().toISOString().slice(0, 10),
        months: monthsArr,
        year: attempt.year,
        amount: attempt.amount,
        mode: "UPI",
        remarks: `Verified by ${req.user.username}`,
        utrNumber: attempt.utr_number || attempt.txn_ref,
      });
      for (const row of emailRes.rows) {
        sendTransactionalEmail(row.email, `Maintenance Payment Receipt — Flat ${attempt.flat_number}`, htmlReceipt).catch(() => {});
      }
    }

    return res.json({ success: true, status: decision });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[UPI] verify error:", err.message);
    return res.status(500).json({ success: false, message: "Verification failed." });
  } finally {
    client.release();
  }
});

/* ============================================================================
   BUDGET & EXPENSE LEDGER ROUTES
   ============================================================================ */

app.get("/api/budget", authenticateToken, async (_req, res) => {
  try {
    const listRes = await query("SELECT * FROM budget_transactions ORDER BY txn_date DESC, id DESC");
    const totals = await query(
      "SELECT COALESCE(SUM(CASE WHEN type = 'Addition' THEN amount ELSE -amount END), 0) AS total FROM budget_transactions"
    );
    return res.json({
      totalFunds: parseFloat(totals.rows[0].total || 0),
      history: listRes.rows.map((r) => ({
        id: r.id,
        type: r.type,
        date: r.txn_date,
        amount: parseFloat(r.amount),
        reason: r.reason,
        recordedBy: r.recorded_by,
      })),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to load budget ledger." });
  }
});

app.post("/api/budget", authenticateToken, requireRole("secretary", "treasurer", "committee_member"), async (req, res) => {
  const schema = z.object({
    type: z.enum(["Addition", "Deduction"]),
    amount: z.number().positive().max(100000000),
    date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: z.string().trim().min(2).max(500),
  });
  const parsed = schema.safeParse({ ...req.body, amount: Number(req.body?.amount) });
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Valid transaction type, positive amount, date, and reason required." });
  }

  try {
    await query(
      "INSERT INTO budget_transactions (type, amount, txn_date, reason, recorded_by) VALUES ($1, $2, $3, $4, $5)",
      [parsed.data.type, parsed.data.amount, parsed.data.date, sanitizePlainText(parsed.data.reason, 500), req.user.username]
    );
    await recordAuditLog({
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: "BUDGET_TRANSACTION_ADDED",
      metadata: parsed.data,
      ipAddress: req.ip,
    });
    return res.status(201).json({ success: true, message: "Budget transaction saved." });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to save budget transaction." });
  }
});

/* ============================================================================
   SHARED EXPENSE & MAINTENANCE REPORTS (WITH IN-APP PDF STORAGE)
   ============================================================================ */

app.get("/api/reports", authenticateToken, async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, title, report_type, period_label, file_name, summary_json, shared_by, shared_by_role, created_at
       FROM shared_reports ORDER BY created_at DESC LIMIT 100`
    );
    return res.json({ reports: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to load shared reports." });
  }
});

app.get("/api/reports/:id/pdf", authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ success: false, message: "Invalid report ID." });
  try {
    const result = await query("SELECT file_name, pdf_base64, title FROM shared_reports WHERE id = $1", [id]);
    if (result.rowCount === 0) return res.status(404).json({ success: false, message: "Report not found." });
    return res.json(result.rows[0]);
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to retrieve PDF." });
  }
});

app.post("/api/reports/share", authenticateToken, requireRole("secretary", "treasurer", "committee_member"), async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(3).max(180),
    reportType: z.enum(["pending_maintenance", "flat_history", "budget_transactions", "profit_loss", "annual_statement", "custom_expense"]),
    periodLabel: z.string().trim().min(2).max(60),
    fileName: z.string().trim().min(5).max(180),
    pdfBase64: z.string().min(40).max(7000000),
    summaryJson: z.record(z.any()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Valid report metadata and PDF content required." });
  }

  try {
    const inserted = await query(
      `INSERT INTO shared_reports (title, report_type, period_label, file_name, pdf_base64, summary_json, shared_by, shared_by_role)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
       RETURNING id, title, created_at`,
      [
        sanitizePlainText(parsed.data.title, 180),
        parsed.data.reportType,
        sanitizePlainText(parsed.data.periodLabel, 60),
        sanitizePlainText(parsed.data.fileName, 180),
        parsed.data.pdfBase64,
        JSON.stringify(parsed.data.summaryJson || {}),
        req.user.username,
        req.user.role,
      ]
    );

    await pushNotificationRow({
      title: "New Society Report Shared",
      message: `${parsed.data.title} (${parsed.data.periodLabel}) is now available in the Reports tab.`,
      eventType: "report_shared",
    });

    return res.status(201).json({ success: true, report: inserted.rows[0] });
  } catch (err) {
    console.error("[Reports] share error:", err.message);
    return res.status(500).json({ success: false, message: "Failed to share report." });
  }
});

/* ============================================================================
   RESIDENT COMPLAINTS & NOTICES
   ============================================================================ */

app.get("/api/complaints", authenticateToken, async (req, res) => {
  try {
    const privileged = isPrivilegedRole(req.user.role);
    const result = privileged
      ? await query("SELECT * FROM complaints ORDER BY created_at DESC LIMIT 200")
      : await query("SELECT * FROM complaints WHERE flat_number = $1 ORDER BY created_at DESC LIMIT 100", [req.user.flatNumber]);
    return res.json({ complaints: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Could not load complaints." });
  }
});

app.post("/api/complaints", authenticateToken, async (req, res) => {
  const schema = z.object({
    flatNumber: z.string().trim().regex(/^[1-6]0[1-4]$/),
    category: z.string().trim(),
    priority: z.string().trim().default("Medium"),
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(5).max(2000),
    photoBase64: z.string().max(1500000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !VALID_COMPLAINT_CATEGORIES.has(parsed.data.category) || !VALID_PRIORITIES.has(parsed.data.priority)) {
    return res.status(400).json({ success: false, message: "Invalid complaint details." });
  }

  if (!isPrivilegedRole(req.user.role) && req.user.flatNumber !== parsed.data.flatNumber) {
    return res.status(403).json({ success: false, message: "Residents can only lodge complaints for their own flat." });
  }

  try {
    const inserted = await query(
      `INSERT INTO complaints (flat_number, raised_by, category, priority, title, description, photo_base64)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        parsed.data.flatNumber,
        req.user.username,
        parsed.data.category,
        parsed.data.priority,
        sanitizePlainText(parsed.data.title, 160),
        sanitizePlainText(parsed.data.description, 2000),
        parsed.data.photoBase64 || null,
      ]
    );

    await pushNotificationRow({
      targetRole: "secretary",
      title: `New ${parsed.data.priority} Complaint — Flat ${parsed.data.flatNumber}`,
      message: `${parsed.data.category}: ${parsed.data.title}`,
      eventType: "complaint_created",
    });

    return res.status(201).json({ success: true, complaint: inserted.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Could not submit complaint." });
  }
});

app.patch("/api/complaints/:id/status", authenticateToken, requireRole("secretary", "treasurer", "committee_member"), async (req, res) => {
  const id = Number(req.params.id);
  const status = sanitizePlainText(req.body?.status || "", 25);
  const resolutionNote = sanitizePlainText(req.body?.resolutionNote || "", 600);
  if (!Number.isInteger(id) || !new Set(["Open", "In Progress", "Resolved", "Closed"]).has(status)) {
    return res.status(400).json({ success: false, message: "Valid complaint ID and status required." });
  }

  try {
    const updated = await query(
      `UPDATE complaints
       SET status = $1, resolution_note = $2, resolved_by = $3, updated_at = NOW()
       WHERE id = $4 RETURNING *`,
      [status, resolutionNote || null, req.user.username, id]
    );
    if (updated.rowCount === 0) return res.status(404).json({ success: false, message: "Complaint not found." });

    const row = updated.rows[0];
    await pushNotificationRow({
      targetFlat: row.flat_number,
      title: `Complaint ${status} — Flat ${row.flat_number}`,
      message: `${row.title}${resolutionNote ? `: ${resolutionNote}` : ""}`,
      eventType: "complaint_updated",
    });

    return res.json({ success: true, complaint: row });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to update complaint." });
  }
});

app.get("/api/notices", authenticateToken, async (_req, res) => {
  try {
    const result = await query("SELECT * FROM notices ORDER BY pinned DESC, created_at DESC LIMIT 50");
    return res.json({ notices: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Could not load notices." });
  }
});

app.post("/api/notices", authenticateToken, requireRole("secretary", "treasurer", "committee_member"), async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(3).max(180),
    body: z.string().trim().min(5).max(2000),
    category: z.enum(["General", "Maintenance", "Water", "Power", "Meeting", "Emergency"]).default("General"),
    pinned: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid notice fields." });

  try {
    const inserted = await query(
      "INSERT INTO notices (title, body, category, pinned, posted_by) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [sanitizePlainText(parsed.data.title, 180), sanitizePlainText(parsed.data.body, 2000), parsed.data.category, parsed.data.pinned, req.user.username]
    );
    await pushNotificationRow({
      title: `${parsed.data.category} Notice: ${parsed.data.title}`,
      message: parsed.data.body.slice(0, 140),
      eventType: "notice",
    });
    return res.status(201).json({ success: true, notice: inserted.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to publish notice." });
  }
});

/* ============================================================================
   NOTIFICATIONS, SETTINGS & USER MANAGEMENT
   ============================================================================ */

app.get("/api/notifications", authenticateToken, async (req, res) => {
  try {
    const privileged = isPrivilegedRole(req.user.role);
    const result = privileged
      ? await query(
          `SELECT * FROM notifications
           WHERE (target_username IS NULL OR target_username = $1)
           ORDER BY created_at DESC LIMIT 60`,
          [req.user.username]
        )
      : await query(
          `SELECT * FROM notifications
           WHERE target_username = $1
              OR target_flat = $2
              OR (target_username IS NULL AND target_flat IS NULL AND target_role IS NULL)
           ORDER BY created_at DESC LIMIT 60`,
          [req.user.username, req.user.flatNumber]
        );
    return res.json({ notifications: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to load notifications." });
  }
});

app.post("/api/notifications/:id/read", authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ success: false });
  await query("UPDATE notifications SET is_read = TRUE WHERE id = $1", [id]);
  return res.json({ success: true });
});

app.get("/api/settings", authenticateToken, async (_req, res) => {
  try {
    const rows = await query("SELECT key, value FROM settings");
    const out = {};
    rows.rows.forEach((r) => (out[r.key] = r.value));
    return res.json({
      maintenanceAmount: out.maintenanceAmount || "500",
      upiVpa: out.upiVpa || "shreejicomplex.dummy@okaxis",
      upiPayeeName: out.upiPayeeName || "Shreeji Complex CHS",
      upiMerchantCode: out.upiMerchantCode || "0000",
      upiQrMode: out.upiQrMode || "DUMMY",
      upiQrNote: out.upiQrNote || "Dummy Society QR configured",
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to load settings." });
  }
});

app.post("/api/send-settings-otp", authenticateToken, requireRole("secretary", "treasurer"), otpLimiter, async (req, res) => {
  try {
    const userRes = await query("SELECT email FROM users WHERE username = $1", [req.user.username]);
    const email = userRes.rows[0]?.email;
    if (!email) return res.status(404).json({ success: false, message: "User email not found." });

    const otp = generateNumericOtp();
    await storeHashedOtp("settings", email, otp);
    const html = buildOtpEmailHtml("Critical Settings Verification", "Enter this OTP to authorize changes to society billing or UPI QR settings:", otp);
    await sendTransactionalEmail(email, "Shreeji Complex — Settings OTP", html);
    return res.json({ success: true, message: "OTP sent to your registered email." });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to dispatch settings OTP." });
  }
});

app.put("/api/settings", authenticateToken, requireRole("secretary", "treasurer"), async (req, res) => {
  const schema = z.object({
    otp: z.string().trim().regex(/^\d{6}$/),
    maintenanceAmount: z.number().positive().max(100000).optional(),
    upiVpa: z.string().trim().min(5).max(100).optional(),
    upiPayeeName: z.string().trim().min(2).max(100).optional(),
    upiMerchantCode: z.string().trim().max(16).optional(),
    upiQrMode: z.enum(["DUMMY", "VERIFIED"]).optional(),
    upiQrNote: z.string().trim().max(240).optional(),
  });
  const parsed = schema.safeParse({
    ...req.body,
    maintenanceAmount: req.body?.maintenanceAmount !== undefined ? Number(req.body.maintenanceAmount) : undefined,
  });
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Valid settings fields and 6-digit OTP required." });
  }

  try {
    const userRes = await query("SELECT email FROM users WHERE username = $1", [req.user.username]);
    const email = userRes.rows[0]?.email || "";
    const verified = await verifyHashedOtp("settings", email, parsed.data.otp);
    if (!verified) {
      return res.status(400).json({ success: false, message: "Invalid or expired OTP." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      if (parsed.data.maintenanceAmount !== undefined) {
        await client.query(
          "INSERT INTO settings (key, value) VALUES ('maintenanceAmount', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()",
          [String(parsed.data.maintenanceAmount)]
        );
        await client.query("UPDATE flats SET maintenance_amount = $1, updated_at = NOW()", [parsed.data.maintenanceAmount]);
      }
      const pairs = [
        ["upiVpa", parsed.data.upiVpa],
        ["upiPayeeName", parsed.data.upiPayeeName],
        ["upiMerchantCode", parsed.data.upiMerchantCode],
        ["upiQrMode", parsed.data.upiQrMode],
        ["upiQrNote", parsed.data.upiQrNote],
      ];
      for (const [key, val] of pairs) {
        if (val !== undefined) {
          await client.query(
            "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()",
            [key, sanitizePlainText(val, 240)]
          );
        }
      }
      await client.query("COMMIT");
    } catch (innerErr) {
      await client.query("ROLLBACK");
      throw innerErr;
    } finally {
      client.release();
    }

    await recordAuditLog({
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: "SETTINGS_UPDATED",
      ipAddress: req.ip,
    });
    return res.json({ success: true, message: "Society settings updated securely." });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Settings update failed." });
  }
});

app.post("/api/verify-email-otp", authenticateToken, requireRole("secretary", "treasurer"), async (req, res) => {
  const { otp, flatNumber, email, action } = req.body || {};
  if (!otp || !flatNumber || !isValidEmail(email) || !["add", "remove"].includes(action)) {
    return res.status(400).json({ success: false, message: "Valid flat number, email, action, and OTP required." });
  }

  try {
    const userRes = await query("SELECT email FROM users WHERE username = $1", [req.user.username]);
    const verified = await verifyHashedOtp("settings", userRes.rows[0]?.email || "", String(otp));
    if (!verified) return res.status(400).json({ success: false, message: "Invalid or expired OTP." });

    if (action === "add") {
      await query("INSERT INTO flat_emails (flat_number, email) VALUES ($1, $2) ON CONFLICT DO NOTHING", [flatNumber, email.trim().toLowerCase()]);
    } else {
      await query("DELETE FROM flat_emails WHERE flat_number = $1 AND email = $2", [flatNumber, email.trim().toLowerCase()]);
    }
    return res.json({ success: true, message: "Resident email updated." });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Email update failed." });
  }
});

// Committee / Secretary user & role provisioning
app.get("/api/users", authenticateToken, requireRole("secretary", "treasurer"), async (_req, res) => {
  const result = await query(
    "SELECT id, username, email, full_name, role, flat_number, phone, is_active, created_at FROM users ORDER BY role, flat_number"
  );
  return res.json({ users: result.rows });
});

app.post("/api/users", authenticateToken, requireRole("secretary"), async (req, res) => {
  const schema = z.object({
    username: z.string().trim().regex(/^[a-zA-Z0-9_.-]{4,40}$/),
    email: z.string().trim().email().max(150),
    fullName: z.string().trim().min(2).max(100),
    role: z.enum(["secretary", "treasurer", "committee_member", "resident"]),
    flatNumber: z.string().trim().regex(/^[1-6]0[1-4]$/).nullable().optional(),
    phone: z.string().trim().max(20).optional(),
    password: z.string().min(8).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !isStrongPassword(parsed.data.password)) {
    return res.status(400).json({ success: false, message: "Valid user fields and strong password required." });
  }

  try {
    const hash = bcrypt.hashSync(parsed.data.password, 12);
    await query(
      `INSERT INTO users (username, email, password_hash, full_name, role, flat_number, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        parsed.data.username,
        parsed.data.email.toLowerCase(),
        hash,
        sanitizePlainText(parsed.data.fullName, 100),
        parsed.data.role,
        parsed.data.flatNumber || null,
        sanitizePlainText(parsed.data.phone || "", 20) || null,
      ]
    );
    await recordAuditLog({
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: "USER_PROVISIONED",
      targetEntity: parsed.data.username,
      metadata: { role: parsed.data.role, flatNumber: parsed.data.flatNumber },
      ipAddress: req.ip,
    });
    return res.status(201).json({ success: true, message: "Member credentials provisioned." });
  } catch (err) {
    return res.status(409).json({ success: false, message: "Username or email already exists." });
  }
});

app.get("/api/audit-logs", authenticateToken, requireRole("secretary", "treasurer"), async (_req, res) => {
  const result = await query("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100");
  return res.json({ logs: result.rows });
});

app.get("*", (_req, res) => {
  return res.sendFile(path.join(__dirname, "dist", "index.html"));
});

initDB()
  .then(() => {
    app.listen(port, () => {
      console.log(`Shreeji Complex Finance server listening on http://localhost:${port}`);
    });
  })
  .catch((err) => {
    console.error("[Server] Startup error:", err.message);
  });
