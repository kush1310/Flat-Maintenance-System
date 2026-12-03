# Solvance — Shreeji Complex Finance (Android App & Neon PostgreSQL Backend)

**Solvance** is an Android-only mobile application (Capacitor 6 + React 18 + TypeScript + Tailwind CSS + Motion + Native Kotlin Plugins) paired with a hardened Express + Neon Serverless PostgreSQL API and Brevo transactional email service for Shreeji Complex.

## Architecture Overview

- **Mobile Client (`src/` + `android/`)**:
  - Material 3 Expressive + Cyan Modernity (`#0891b2` / `#0d9488`) with glassmorphic navigation and tactile cards.
  - Responsive across Samsung (`OneUI`), Xiaomi/Redmi (`MIUI/HyperOS`), Realme/Oppo (`ColorOS`), Vivo/iQOO (`FuntouchOS`), and OnePlus (`OxygenOS`).
  - **Role-Based Access Control (RBAC)**: `Secretary`, `Treasurer`, `Committee Member`, and `Resident`.
  - **Mandatory Biometric Blur Gate**: Committee roles (`secretary`, `treasurer`, `committee_member`) must verify Android `BiometricPrompt` (Fingerprint or Device Credential) behind a full-screen blurred lock screen after login and on background resume; cannot be disabled in Settings.
  - **UPI Intent Payment Flow**: Preconfigured with a test dummy society UPI QR (`shreejicomplex.dummy@okaxis`) and a native Android UPI app picker (`Intent.ACTION_VIEW` / `Intent.createChooser`) pre-filling society VPA and locked monthly amount (`Rs. 500`) across GPay, PhonePe, HDFC PayZapp, ICICI iMobile, Navi, Paytm, and BHIM, logging `INITIATED`, `PENDING_VERIFICATION`, `FAILED`, and `CANCELLED` attempts.
  - **Shared Reports & Offline In-App PDF Preview**: Committee exports Pending Maintenance, Flat Statements, Expense Ledger, Profit & Loss, and Annual Financial Statement PDFs and shares them to the Society Reports tab, where residents preview pages natively via Android `PdfRenderer` or download locally.
  - **Complaints & Notices**: Residents lodge categorized issues with priority tracking; committee updates statuses and publishes notices with Android notifications.
- **Backend API (`server.js`, `backend/`)**:
  - Neon Serverless PostgreSQL (`PgBouncer` SSL pool) with idempotent schema & migrations in [backend/db.sql](file:///d:/A_Coding/FlatMaintenance_v1.3(LatestVersion)/backend/db.sql).
  - Parameterized SQL queries, Zod input validation, HMAC-SHA256 OTP hashing, account lockout, Helmet CSP, and Brevo SMTP/API transactional emails (`backend/emailService.js`).

## Security Controls (Aligned with EHEv1-eBook / OWASP MASVS)

- Android Keystore AES-256-GCM encrypted token vault (`ShreejiBridgePlugin.kt`) replacing `localStorage`.
- `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`, `FLAG_SECURE`, WebView sandbox restrictions, ProGuard/R8 release stripping, and root/device-lock posture inspection.
- No secrets, API keys, or keystores committed to Git.

## Quick Setup (Backend + Neon PostgreSQL)

1. Copy `.env.example` to `.env` and set your Neon `DATABASE_URL`, `JWT_SECRET` (32+ chars), `EMAIL_USER`, `SMTP_USER` (Brevo SMTP login ID), and `EMAIL_PASS` (Brevo SMTP `xsmtpsib-...` or API key `xkeysib-...`).
2. Install dependencies and verify tests:
   ```bash
   npm install
   npm test
   npm run build
   npm start
   ```

## Android Release Build & GitHub Release v1.0.0

```bash
npm run cap:sync
cd android
./gradlew assembleRelease --no-daemon
```
Pushing branch and tag `v1.0.0` triggers `.github/workflows/android.yml` and publishes `Solvance-v1.0.0.apk` under GitHub Releases.
