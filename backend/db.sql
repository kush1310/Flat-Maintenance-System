-- backend/db.sql
-- Solvance (Shreeji Complex Finance) - PostgreSQL / Neon Serverless Schema

CREATE TABLE IF NOT EXISTS flats (
    flat_number VARCHAR(10) PRIMARY KEY,
    floor_label VARCHAR(20) NOT NULL DEFAULT '1st Floor',
    status VARCHAR(20) NOT NULL DEFAULT 'Owned' CHECK (status IN ('Owned', 'Rented', 'Empty')),
    owner_name VARCHAR(120) NOT NULL DEFAULT 'Flat Owner',
    owner_phone VARCHAR(25) NOT NULL DEFAULT '',
    maintenance_amount NUMERIC(12, 2) NOT NULL DEFAULT 500.00 CHECK (maintenance_amount > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE flats ADD COLUMN IF NOT EXISTS floor_label VARCHAR(20) NOT NULL DEFAULT '1st Floor';
ALTER TABLE flats ADD COLUMN IF NOT EXISTS owner_name VARCHAR(120) NOT NULL DEFAULT 'Flat Owner';
ALTER TABLE flats ADD COLUMN IF NOT EXISTS owner_phone VARCHAR(25) NOT NULL DEFAULT '';
ALTER TABLE flats ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username VARCHAR(60) UNIQUE NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(120) NOT NULL DEFAULT 'Society Member',
    role VARCHAR(30) NOT NULL DEFAULT 'resident' CHECK (role IN ('admin', 'secretary', 'treasurer', 'committee_member', 'resident')),
    flat_number VARCHAR(10) REFERENCES flats(flat_number) ON DELETE SET NULL,
    phone VARCHAR(20),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    fcm_token TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
    ADD CONSTRAINT users_role_check
    CHECK (role IN ('admin', 'secretary', 'treasurer', 'committee_member', 'resident'));

ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(120) NOT NULL DEFAULT 'Society Member';
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(30) NOT NULL DEFAULT 'resident';
ALTER TABLE users ADD COLUMN IF NOT EXISTS flat_number VARCHAR(10) REFERENCES flats(flat_number) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS fcm_token TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_flat_number ON users (flat_number);

CREATE TABLE IF NOT EXISTS flat_emails (
    flat_number VARCHAR(10) NOT NULL REFERENCES flats(flat_number) ON DELETE CASCADE,
    email VARCHAR(150) NOT NULL,
    PRIMARY KEY (flat_number, email)
);

CREATE TABLE IF NOT EXISTS maintenance_status (
    flat_number VARCHAR(10) NOT NULL REFERENCES flats(flat_number) ON DELETE CASCADE,
    year INTEGER NOT NULL CHECK (year BETWEEN 2023 AND 2040),
    month VARCHAR(5) NOT NULL CHECK (month IN ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')),
    paid BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (flat_number, year, month)
);

CREATE INDEX IF NOT EXISTS idx_maintenance_status_year ON maintenance_status (year, paid);

CREATE TABLE IF NOT EXISTS payment_history (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    flat_number VARCHAR(10) NOT NULL REFERENCES flats(flat_number) ON DELETE CASCADE,
    payment_date DATE NOT NULL,
    year INTEGER NOT NULL DEFAULT 2026,
    months TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    mode VARCHAR(30) NOT NULL CHECK (mode IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque')),
    utr_number VARCHAR(64),
    remarks TEXT NOT NULL DEFAULT 'N/A',
    recorded_by VARCHAR(60),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE payment_history ADD COLUMN IF NOT EXISTS year INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE payment_history ADD COLUMN IF NOT EXISTS utr_number VARCHAR(64);
ALTER TABLE payment_history ADD COLUMN IF NOT EXISTS recorded_by VARCHAR(60);
ALTER TABLE payment_history ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_payment_history_flat ON payment_history (flat_number, payment_date DESC);

CREATE TABLE IF NOT EXISTS payment_attempts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    txn_ref VARCHAR(64) UNIQUE NOT NULL,
    flat_number VARCHAR(10) NOT NULL REFERENCES flats(flat_number) ON DELETE CASCADE,
    initiated_by VARCHAR(60) NOT NULL,
    year INTEGER NOT NULL CHECK (year BETWEEN 2023 AND 2040),
    months JSONB NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    upi_app_package VARCHAR(120),
    upi_app_name VARCHAR(80),
    utr_number VARCHAR(64),
    proof_note TEXT,
    status VARCHAR(30) NOT NULL CHECK (status IN ('INITIATED', 'PENDING_VERIFICATION', 'VERIFIED', 'FAILED', 'CANCELLED')),
    failure_reason TEXT,
    verified_by VARCHAR(60),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_attempts_flat ON payment_attempts (flat_number, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_status ON payment_attempts (status, created_at DESC);

CREATE TABLE IF NOT EXISTS budget_transactions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    type VARCHAR(15) NOT NULL CHECK (type IN ('Addition', 'Deduction')),
    txn_date DATE NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    reason TEXT NOT NULL,
    recorded_by VARCHAR(60),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE budget_transactions ADD COLUMN IF NOT EXISTS recorded_by VARCHAR(60);
ALTER TABLE budget_transactions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_budget_txn_date ON budget_transactions (txn_date DESC, id DESC);

CREATE TABLE IF NOT EXISTS complaints (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    flat_number VARCHAR(10) NOT NULL REFERENCES flats(flat_number) ON DELETE CASCADE,
    raised_by VARCHAR(60) NOT NULL,
    category VARCHAR(40) NOT NULL CHECK (category IN ('Water', 'Lift', 'Electrical', 'Plumbing', 'Cleanliness', 'Security', 'Maintenance', 'Other')),
    priority VARCHAR(20) NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
    title VARCHAR(160) NOT NULL,
    description TEXT NOT NULL,
    photo_base64 TEXT,
    status VARCHAR(25) NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Resolved', 'Closed')),
    resolution_note TEXT,
    resolved_by VARCHAR(60),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_complaints_flat ON complaints (flat_number, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints (status, created_at DESC);

CREATE TABLE IF NOT EXISTS shared_reports (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    report_type VARCHAR(40) NOT NULL,
    period_label VARCHAR(60) NOT NULL,
    file_name VARCHAR(180) NOT NULL,
    pdf_base64 TEXT NOT NULL,
    summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    shared_by VARCHAR(60) NOT NULL,
    shared_by_role VARCHAR(30) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE shared_reports DROP CONSTRAINT IF EXISTS shared_reports_report_type_check;
ALTER TABLE shared_reports
    ADD CONSTRAINT shared_reports_report_type_check
    CHECK (report_type IN ('pending_maintenance', 'flat_history', 'budget_transactions', 'profit_loss', 'annual_statement', 'monthly_cycle', 'english_year_statement', 'custom_expense'));

CREATE INDEX IF NOT EXISTS idx_shared_reports_created ON shared_reports (created_at DESC);

CREATE TABLE IF NOT EXISTS notices (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    body TEXT NOT NULL,
    category VARCHAR(30) NOT NULL DEFAULT 'General' CHECK (category IN ('General', 'Maintenance', 'Water', 'Power', 'Meeting', 'Emergency')),
    pinned BOOLEAN NOT NULL DEFAULT FALSE,
    posted_by VARCHAR(60) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    target_username VARCHAR(60),
    target_flat VARCHAR(10),
    target_role VARCHAR(30),
    title VARCHAR(140) NOT NULL,
    message TEXT NOT NULL,
    event_type VARCHAR(40) NOT NULL DEFAULT 'info',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications (created_at DESC);

CREATE TABLE IF NOT EXISTS legal_consents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username VARCHAR(60) NOT NULL,
    policy_version VARCHAR(20) NOT NULL,
    terms_version VARCHAR(20) NOT NULL,
    notification_permission_granted BOOLEAN NOT NULL DEFAULT FALSE,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_username VARCHAR(60),
    actor_role VARCHAR(30),
    action VARCHAR(80) NOT NULL,
    target_entity VARCHAR(120),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS settings (
    key VARCHAR(64) PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS otp_store (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    target_email VARCHAR(150) NOT NULL DEFAULT '',
    otp_type VARCHAR(20) NOT NULL CHECK (otp_type IN ('login', 'register', 'forgot', 'settings')),
    otp_code VARCHAR(128) NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE otp_store ADD COLUMN IF NOT EXISTS target_email VARCHAR(150) NOT NULL DEFAULT '';
ALTER TABLE otp_store ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE otp_store ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
