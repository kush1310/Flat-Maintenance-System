// backend/db.js
/**
 * PostgreSQL / Neon Serverless database pool, idempotent schema initializer,
 * and initial seed setup for Shreeji Complex Finance.
 *
 * Compatible with Neon PgBouncer pooled connection strings as well as standard PostgreSQL.
 */

const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");

const connectionString = process.env.DATABASE_URL;

/**
 * createPool
 *
 * Creates a PostgreSQL connection pool configured for Neon Serverless Postgres
 * or local PostgreSQL when DATABASE_URL is available.
 *
 * @returns {Pool|null} Configured Pool instance or null when unconfigured.
 */
function createPool() {
  if (!connectionString || connectionString.trim().length === 0) {
    console.warn("[DB] DATABASE_URL is not configured. Database routes will return 503 until configured.");
    return null;
  }

  const isLocal = connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
  const sslConfig = isLocal
    ? false
    : {
        rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false",
      };

  return new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: sslConfig,
  });
}

const pool = createPool();

/**
 * query
 *
 * Executes a parameterized SQL statement against the PostgreSQL pool.
 *
 * @param  {string} text   - Parameterized SQL query ($1, $2...).
 * @param  {Array}  params - Bound parameter values.
 * @returns {Promise<import('pg').QueryResult>} Query execution result.
 */
async function query(text, params = []) {
  if (!pool) {
    const err = new Error("Database not configured. Set DATABASE_URL to Neon PostgreSQL.");
    err.code = "DB_NOT_CONFIGURED";
    throw err;
  }
  return pool.query(text, params);
}

/**
 * recordAuditLog
 *
 * Persists an immutable security/financial audit event without crashing caller flows.
 *
 * @param {{ actorUsername?: string, actorRole?: string, action: string, targetEntity?: string, metadata?: Object, ipAddress?: string }} entry
 */
async function recordAuditLog(entry) {
  if (!pool) return;
  try {
    await pool.query(
      `INSERT INTO audit_logs (actor_username, actor_role, action, target_entity, metadata, ip_address)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
      [
        entry.actorUsername || null,
        entry.actorRole || null,
        entry.action,
        entry.targetEntity || null,
        JSON.stringify(entry.metadata || {}),
        entry.ipAddress || null,
      ]
    );
  } catch (err) {
    console.error("[Audit] Failed to write audit log:", err.message);
  }
}

/**
 * initDB
 *
 * Runs idempotent DDL migrations from backend/db.sql and seeds baseline
 * society data (24 flats across 6 floors, settings, default accounts, and initial notice).
 */
async function initDB() {
  if (!pool) {
    console.warn("[DB] Skipping initDB because DATABASE_URL is not set.");
    return false;
  }

  const client = await pool.connect();
  try {
    const sqlPath = path.join(__dirname, "db.sql");
    const sql = fs.readFileSync(sqlPath, "utf8");
    await client.query(sql);

    const floorMap = {
      "1st Floor": ["101", "102", "103", "104"],
      "2nd Floor": ["201", "202", "203", "204"],
      "3rd Floor": ["301", "302", "303", "304"],
      "4th Floor": ["401", "402", "403", "404"],
      "5th Floor": ["501", "502", "503", "504"],
      "6th Floor": ["601", "602", "603", "604"],
    };

    const defaultEmailMap = {
      "101": ["s22cp38@gmail.com"],
      "102": ["owner102@example.com"],
      "103": ["owner103-a@example.com", "owner103-b@example.com"],
      "104": ["owner104@example.com"],
      "201": ["owner201@example.com"],
      "202": ["owner202@example.com"],
      "203": ["owner203@example.com"],
      "204": ["owner204@example.com"],
      "301": ["owner301@example.com"],
      "302": ["owner302@example.com"],
      "303": ["kushshah900@gmail.com"],
      "304": ["owner304@example.com"],
      "401": ["owner401@example.com"],
      "402": ["owner402@example.com"],
      "403": ["owner403@example.com"],
      "404": ["owner404@example.com"],
      "501": ["owner501@example.com"],
      "502": ["owner502@example.com"],
      "503": ["owner503@example.com"],
      "504": ["owner504@example.com"],
      "601": ["owner601@example.com"],
      "602": ["owner602@example.com"],
      "603": ["owner603@example.com"],
      "604": ["owner604@example.com"],
    };

    const years = [2023, 2024, 2025, 2026, 2027, 2028];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    // Seed all 24 flats idempotently
    for (const [floorLabel, flatNumbers] of Object.entries(floorMap)) {
      for (const flatNum of flatNumbers) {
        await client.query(
          `INSERT INTO flats (flat_number, floor_label, status, maintenance_amount)
           VALUES ($1, $2, 'Owned', 500.00)
           ON CONFLICT (flat_number) DO UPDATE SET floor_label = EXCLUDED.floor_label`,
          [flatNum, floorLabel]
        );

        const existingEmails = await client.query(
          "SELECT COUNT(*) FROM flat_emails WHERE flat_number = $1",
          [flatNum]
        );
        if (Number(existingEmails.rows[0].count) === 0) {
          for (const email of defaultEmailMap[flatNum] || []) {
            await client.query(
              "INSERT INTO flat_emails (flat_number, email) VALUES ($1, $2) ON CONFLICT DO NOTHING",
              [flatNum, email]
            );
          }
        }

        for (const y of years) {
          for (const m of months) {
            await client.query(
              `INSERT INTO maintenance_status (flat_number, year, month, paid)
               VALUES ($1, $2, $3, FALSE)
               ON CONFLICT (flat_number, year, month) DO NOTHING`,
              [flatNum, y, m]
            );
          }
        }
      }
    }

    // Seed settings including dummy QR UPI defaults
    const defaultSettings = [
      ["maintenanceAmount", "500"],
      ["upiVpa", "shreejicomplex.dummy@okaxis"],
      ["upiPayeeName", "Shreeji Complex CHS"],
      ["upiMerchantCode", "0000"],
      ["upiQrMode", "DUMMY"],
      ["upiQrNote", "Dummy society UPI QR active for testing. Secretary can update real bank QR in Settings."],
    ];
    for (const [key, val] of defaultSettings) {
      await client.query(
        "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING",
        [key, val]
      );
    }

    // Seed Secretary user cleanly with bcrypt cost 12
    const secretaryCheck = await client.query(
      "SELECT id FROM users WHERE role = 'secretary' OR username = 'secretary' OR username = 'admin' LIMIT 1"
    );
    if (secretaryCheck.rowCount === 0) {
      const initialPass = process.env.ADMIN_INITIAL_PASSWORD || "Shreeji@Sec2026!";
      const secretaryHash = bcrypt.hashSync(initialPass, 12);
      const secretaryEmail = (process.env.EMAIL_USER || "kushshah.ce@gmail.com").trim().toLowerCase();
      await client.query(
        `INSERT INTO users (username, email, password_hash, full_name, role, flat_number)
         VALUES ($1, $2, $3, $4, 'secretary', '303')
         ON CONFLICT (username) DO NOTHING`,
        ["secretary", secretaryEmail, secretaryHash, "Kush Shah (Secretary)"]
      );
    } else {
      // Ensure existing legacy 'admin' user is mapped to 'secretary' role
      await client.query(
        "UPDATE users SET role = 'secretary' WHERE username = 'admin' AND role = 'resident'"
      );
    }

    // Seed baseline notice if none exist
    const noticeCount = await client.query("SELECT COUNT(*) FROM notices");
    if (Number(noticeCount.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO notices (title, body, category, pinned, posted_by)
         VALUES ($1, $2, 'General', TRUE, 'secretary')`,
        [
          "Welcome to Shreeji Complex Finance Mobile",
          "Residents can inspect flat maintenance dues, pay directly via any installed UPI app, preview shared society expense reports, and raise maintenance complaints.",
        ]
      );
    }

    console.log("[DB] PostgreSQL schema verified and ready.");
    return true;
  } catch (err) {
    console.error("[DB] Initialization error:", err.message);
    return false;
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  query,
  initDB,
  recordAuditLog,
};
