// backend/db.js
/**
 * PostgreSQL / Neon Serverless database pool and idempotent schema initializer
 * for Solvance (Shreeji Complex Finance).
 */

const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");

const connectionString = process.env.DATABASE_URL;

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

async function query(text, params = []) {
  if (!pool) {
    const err = new Error("Database not configured. Set DATABASE_URL to Neon PostgreSQL.");
    err.code = "DB_NOT_CONFIGURED";
    throw err;
  }
  return pool.query(text, params);
}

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

    const flatProfiles = {
      "101": { ownerName: "Nikhil Patel", ownerPhone: "+91 9825140112", status: "Owned" },
      "102": { ownerName: "Bhavna Shah", ownerPhone: "+91 9879231045", status: "Owned" },
      "103": { ownerName: "Mahesh Desai", ownerPhone: "+91 9924187630", status: "Rented" },
      "104": { ownerName: "Kavita Joshi", ownerPhone: "+91 9898345129", status: "Owned" },
      "201": { ownerName: "Sandeep Mehta", ownerPhone: "+91 9725091844", status: "Owned" },
      "202": { ownerName: "Hitesh Trivedi", ownerPhone: "+91 9824512098", status: "Owned" },
      "203": { ownerName: "Ritu Parikh", ownerPhone: "+91 9909432187", status: "Owned" },
      "204": { ownerName: "Devendra Bhatt", ownerPhone: "+91 9879654321", status: "Rented" },
      "301": { ownerName: "Prakash Dave", ownerPhone: "+91 9978123490", status: "Owned" },
      "302": { ownerName: "Anjali Pandya", ownerPhone: "+91 9825678912", status: "Owned" },
      "303": { ownerName: "Kush Shah", ownerPhone: "+91 9426557314", status: "Owned" },
      "304": { ownerName: "Jignesh Modi", ownerPhone: "+91 9712345689", status: "Empty" },
      "401": { ownerName: "Chirag Panchal", ownerPhone: "+91 9824789012", status: "Owned" },
      "402": { ownerName: "Meena Solanki", ownerPhone: "+91 9925112233", status: "Owned" },
      "403": { ownerName: "Rakesh Vyas", ownerPhone: "+91 9898776655", status: "Rented" },
      "404": { ownerName: "Sonal Raval", ownerPhone: "+91 9727889900", status: "Owned" },
      "501": { ownerName: "Paresh Upadhyay", ownerPhone: "+91 9825334455", status: "Owned" },
      "502": { ownerName: "Neha Chauhan", ownerPhone: "+91 9904556677", status: "Owned" },
      "503": { ownerName: "Ketan Gohil", ownerPhone: "+91 9879110022", status: "Owned" },
      "504": { ownerName: "Dharmesh Kothari", ownerPhone: "+91 9979445566", status: "Empty" },
      "601": { ownerName: "Sunita Thakkar", ownerPhone: "+91 9824998877", status: "Owned" },
      "602": { ownerName: "Vikram Jadeja", ownerPhone: "+91 9924223344", status: "Owned" },
      "603": { ownerName: "Pooja Barot", ownerPhone: "+91 9898119922", status: "Rented" },
      "604": { ownerName: "Ashok Nayak", ownerPhone: "+91 9725667788", status: "Owned" },
    };

    const assignedEmailMap = {
      "101": ["linuxuser.sys@gmail.com"],
      "202": ["kush.work1310@gmail.com"],
      "303": ["kushshah.ce@gmail.com"],
      "401": ["s22cp38@gmail.com"],
      "503": ["try.gpt1310@gmail.com"],
    };

    const years = [2023, 2024, 2025, 2026, 2027, 2028];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    const flatNumbersList = [];
    const floorLabelsList = [];
    const statusesList = [];
    const ownerNamesList = [];
    const ownerPhonesList = [];

    for (const [floorLabel, flatNumbers] of Object.entries(floorMap)) {
      for (const flatNum of flatNumbers) {
        const profile = flatProfiles[flatNum];
        flatNumbersList.push(flatNum);
        floorLabelsList.push(floorLabel);
        statusesList.push(profile.status);
        ownerNamesList.push(profile.ownerName);
        ownerPhonesList.push(profile.ownerPhone);
      }
    }

    await client.query(
      `INSERT INTO flats (flat_number, floor_label, status, owner_name, owner_phone, maintenance_amount)
       SELECT f_num, f_floor, f_status, f_owner, f_phone, 500.00
       FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])
         AS t(f_num, f_floor, f_status, f_owner, f_phone)
       ON CONFLICT (flat_number) DO UPDATE SET floor_label = EXCLUDED.floor_label`,
      [flatNumbersList, floorLabelsList, statusesList, ownerNamesList, ownerPhonesList]
    );

    const existingMaint = await client.query("SELECT COUNT(*) FROM maintenance_status");
    if (Number(existingMaint.rows[0].count) < flatNumbersList.length * years.length * months.length) {
      await client.query(
        `INSERT INTO maintenance_status (flat_number, year, month, paid)
         SELECT f.flat_number, y, m, FALSE
         FROM flats f
         CROSS JOIN UNNEST($1::int[]) AS y
         CROSS JOIN UNNEST($2::text[]) AS m
         ON CONFLICT (flat_number, year, month) DO NOTHING`,
        [years, months]
      );
    }

    const defaultSettings = [
      ["maintenanceAmount", "500"],
      ["upiVpa", "9428900314m@pnb"],
      ["upiPayeeName", "SHRIJI COMPLEX FLAT OWNERS ASSOCIATION"],
      ["upiMerchantCode", "1520"],
      ["upiQrMode", "VERIFIED"],
      ["upiQrNote", "Official PNB Bank QR (9428900314m@pnb) verified for SHRIJI COMPLEX FLAT OWNERS ASSOCIATION."],
    ];
    for (const [key, val] of defaultSettings) {
      await client.query(
        "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING",
        [key, val]
      );
    }

    const seedMarker = await client.query(
      "SELECT value FROM settings WHERE key = 'seed_v3_accounts_qr_applied' LIMIT 1"
    );
    if (seedMarker.rowCount === 0 || seedMarker.rows[0].value !== "true") {
      await client.query("BEGIN");
      try {
        await client.query("DELETE FROM flat_emails WHERE email LIKE '%@example.com' OR email IN ('shreeji1@gmail.com', 'shreeji2@gmail.com', 'shreeji3@gmail.com', 'shreeji4@gmail.com', 's22cp38@gmail.com', 'kushshah900@gmail.com')");

        for (const [flatNum, profile] of Object.entries(flatProfiles)) {
          await client.query(
            `UPDATE flats
             SET owner_name = CASE WHEN owner_name LIKE 'Owner Flat %' OR owner_name = 'Flat Owner' THEN $2 ELSE owner_name END,
                 owner_phone = CASE WHEN owner_phone = '' THEN $3 ELSE owner_phone END,
                 status = CASE WHEN owner_name LIKE 'Owner Flat %' THEN $4 ELSE status END
             WHERE flat_number = $1`,
            [flatNum, profile.ownerName, profile.ownerPhone, profile.status]
          );
          for (const email of assignedEmailMap[flatNum] || []) {
            await client.query(
              "INSERT INTO flat_emails (flat_number, email) VALUES ($1, $2) ON CONFLICT DO NOTHING",
              [flatNum, email]
            );
          }
        }

        // Remove legacy seeded accounts cleanly before inserting updated production emails/roles
        await client.query(
          `DELETE FROM users
           WHERE username IN ('admin', 'secretary', 'treasurer', 'committee_member', 'resident_101')
              OR LOWER(email) IN (
                'kushshah.ce@gmail.com',
                'shreeji1@gmail.com', 'shreeji2@gmail.com', 'shreeji3@gmail.com', 'shreeji4@gmail.com',
                'kush.work1310@gmail.com', 's22cp38@gmail.com', 'try.gpt1310@gmail.com', 'linuxuser.sys@gmail.com'
              )`
        );

        const initialAccounts = [
          {
            username: "admin",
            email: "kushshah.ce@gmail.com",
            password: process.env.ADMIN_INITIAL_PASSWORD || "CyberKush_Shreeji",
            fullName: "Kush Shah (Admin)",
            role: "admin",
            flatNumber: "303",
            phone: flatProfiles["303"].ownerPhone,
          },
          {
            username: "secretary",
            email: "kush.work1310@gmail.com",
            password: process.env.SECRETARY_INITIAL_PASSWORD || "CyberKush",
            fullName: `${flatProfiles["202"].ownerName} (Secretary)`,
            role: "secretary",
            flatNumber: "202",
            phone: flatProfiles["202"].ownerPhone,
          },
          {
            username: "treasurer",
            email: "s22cp38@gmail.com",
            password: process.env.TREASURER_INITIAL_PASSWORD || "CyberKush",
            fullName: `${flatProfiles["401"].ownerName} (Treasurer)`,
            role: "treasurer",
            flatNumber: "401",
            phone: flatProfiles["401"].ownerPhone,
          },
          {
            username: "committee_member",
            email: "try.gpt1310@gmail.com",
            password: process.env.COMMITTEE_INITIAL_PASSWORD || "CyberKush",
            fullName: `${flatProfiles["503"].ownerName} (Committee)`,
            role: "committee_member",
            flatNumber: "503",
            phone: flatProfiles["503"].ownerPhone,
          },
          {
            username: "resident_101",
            email: "linuxuser.sys@gmail.com",
            password: process.env.RESIDENT101_INITIAL_PASSWORD || "CyberKush",
            fullName: flatProfiles["101"].ownerName,
            role: "resident",
            flatNumber: "101",
            phone: flatProfiles["101"].ownerPhone,
          },
        ];

        for (const acc of initialAccounts) {
          const passwordHash = bcrypt.hashSync(acc.password, 12);
          await client.query(
            `INSERT INTO users (username, email, password_hash, full_name, role, flat_number, phone)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [acc.username, acc.email, passwordHash, acc.fullName, acc.role, acc.flatNumber, acc.phone]
          );
        }

        // Apply Official PNB Merchant QR configuration to settings
        for (const [key, val] of defaultSettings) {
          await client.query(
            "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()",
            [key, val]
          );
        }

        await client.query(
          `INSERT INTO settings (key, value) VALUES ('seed_v3_accounts_qr_applied', 'true')
           ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = NOW()`
        );
        await client.query("COMMIT");
      } catch (migrationErr) {
        await client.query("ROLLBACK");
        throw migrationErr;
      }
    }

    const noticeCount = await client.query("SELECT COUNT(*) FROM notices");
    if (Number(noticeCount.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO notices (title, body, category, pinned, posted_by)
         VALUES ($1, $2, 'General', TRUE, 'secretary')`,
        [
          "Welcome to Solvance | Shreeji Complex",
          "Pay monthly maintenance directly via your UPI app, view 5th-to-5th monthly expense reports, and track society complaints.",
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
