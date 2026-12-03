// tests/db.check.js
/**
 * Manual PostgreSQL / Neon connection diagnostic script.
 * Run with: node tests/db.check.js
 */
require("dotenv").config();
const { Pool } = require("pg");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("[DB Check] DATABASE_URL is missing in .env.");
  process.exit(1);
}

const isLocal = connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
const pool = new Pool({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" },
});

async function runCheck() {
  const start = Date.now();
  try {
    const res = await pool.query("SELECT NOW(), version();");
    console.log("[DB Check] Connected in", Date.now() - start, "ms");
    console.log("[DB Check] Engine:", res.rows[0].version);
    process.exit(0);
  } catch (err) {
    console.error("[DB Check] Connection failed:", err.message);
    process.exit(1);
  }
}

runCheck();
