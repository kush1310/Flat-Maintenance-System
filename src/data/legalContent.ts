/**
 * Layman-accessible Legal Policies, Permissions Disclosures, and Help Guides
 * for Solvance (Shreeji Complex Finance Mobile Application).
 */

export interface LegalDocument {
  readonly title: string;
  readonly version: string;
  readonly lastUpdated: string;
  readonly summary: string;
  readonly sections: ReadonlyArray<{
    readonly heading: string;
    readonly content: string;
  }>;
}

export const PRIVACY_POLICY: LegalDocument = {
  title: 'Privacy Policy',
  version: '1.0.1',
  lastUpdated: 'December 2026',
  summary:
    'Solvance collects only the flat, billing, payment reference, and complaint details needed to run Shreeji Complex maintenance transparently. Passwords are never stored in readable form and UPI payments occur solely inside your chosen bank or UPI app.',
  sections: [
    {
      heading: '1. Information Collected & Purpose',
      content:
        'When you sign in or register, we store your full name, flat number (101 to 604), verified email address, optional phone number, role (Resident, Committee Member, Treasurer, or Secretary), maintenance payment records, UTR transaction references, complaint tickets, and legal consent timestamps.',
    },
    {
      heading: '2. Zero Banking Credential Storage (UPI Intent Model)',
      content:
        'Solvance never requests, reads, or stores your UPI PIN, bank account credentials, debit/credit card numbers, or OTPs from banking apps. Clicking "Pay Now" simply hands off the society UPI address and locked monthly amount to the UPI app installed on your phone (such as Google Pay, PhonePe, HDFC PayZapp, ICICI iMobile, or Navi).',
    },
    {
      heading: '3. Device Permissions & Android Notifications',
      content:
        'This app requests only Notification permission (POST_NOTIFICATIONS on Android 13+) to alert you when maintenance receipts are verified, society expense reports are shared, or your complaints are updated, plus Fingerprint/Screen Lock access for mandatory committee security. We never request access to your SMS inbox, contacts, call logs, or GPS location.',
    },
    {
      heading: '4. Local Device Security & Selective Screen Protection',
      content:
        'Your active session token is encrypted using the hardware-backed Android Keystore (AES-256-GCM). Android cloud backups and ADB data extraction are explicitly disabled. Screenshots remain permitted throughout general dashboards and receipts, while active UPI payment handoff screens temporarily enforce FLAG_SECURE screen protection.',
    },
    {
      heading: '5. Email Receipts & Data Retention',
      content:
        'Official payment receipts and OTP verification emails are dispatched via Brevo TLS-encrypted mail servers using the verified sender Kush | Shreeji Complex (kushshah.ce@gmail.com). Financial ledger records are retained for society auditing under applicable co-operative housing rules.',
    },
    {
      heading: '6. Contact & Grievance Officer',
      content:
        'For corrections to flat owner emails, account deactivation, or privacy questions, contact the Society Secretary via the Contact Us screen or at kushshah.ce@gmail.com (+91 9426557314).',
    },
  ],
};

export const TERMS_OF_SERVICE: LegalDocument = {
  title: 'Terms & Conditions',
  version: '1.0.1',
  lastUpdated: 'December 2026',
  summary:
    'By installing, signing into, or operating Solvance (Shreeji Complex Finance), every resident and society office bearer agrees to these binding operational, financial verification, security, and communication terms.',
  sections: [
    {
      heading: '1. Authorised Society Membership & Ownership Accuracy',
      content:
        'User accounts are strictly mapped to Shreeji Complex residential units (Flats 101 to 604). Flat owners and tenants are responsible for ensuring their registered email address and phone number match society records so OTP password resets, payment receipts, and notices reach the rightful flat holder.',
    },
    {
      heading: '2. Mandatory Committee Biometric Lock & Equal Officer Rights',
      content:
        'Accounts holding Secretary, Treasurer, or Committee Member privileges share equal administrative authority to maintain flat records (owner name, contact phone, occupancy status, and notification emails), review complaints, and verify maintenance payments, while also retaining personal resident payment access for their assigned flat. Because committee accounts govern society funds, hardware biometric or Android device lock verification is permanently enforced upon login and cannot be disabled.',
    },
    {
      heading: '3. Screenshot Policy (Allowed Everywhere Except Active Payments)',
      content:
        'For day-to-day convenience, residents and committee officers may take screenshots of maintenance histories, notices, complaints, and shared financial statements. Strictly during active UPI payment handoff steps, Android FLAG_SECURE protection is temporarily activated to safeguard transaction references from screen capture.',
    },
    {
      heading: '4. Mandatory Notification Permission & Delivery Discipline',
      content:
        'Real-time Android alerts are mandatory for safe society operation. Every payment confirmation, UPI review request, rate revision, monthly financial report, and complaint status update relies on active system notification permissions. Disabling notifications restricts login access until permissions are restored.',
    },
    {
      heading: '5. Direct UPI Payment Intent & UTR Verification Model',
      content:
        'Solvance routes maintenance dues directly to the Shreeji Complex bank UPI address through UPI apps installed on your Android device without gateway fees or third-party card storage. Self-initiated resident payments enter Pending Verification until reconciled by the Secretary, Treasurer, or Committee Member against the bank statement using the 12-digit UTR number.',
    },
    {
      heading: '6. Automated 5th-to-5th Monthly & Dual Yearly Reporting',
      content:
        'Society monthly financial summaries follow the automatic 5th-to-5th settlement cycle (e.g., 5th November to 5th December) alongside selectable yearly statements in either Indian Financial Year (April to March) or English Calendar Year (January to December) formats. All digitally generated statements are issued in archival black-and-white format without requiring manual signatures.',
    },
    {
      heading: '7. Resident Complaints, Privacy Respect & Fair Conduct',
      content:
        'Residents may raise maintenance, water, lift, electrical, cleanliness, and security tickets along with optional site photographs. Defamatory language, fabricated payment proofs, or repeated spam submissions may lead to account suspension by the Managing Committee.',
    },
    {
      heading: '8. Data Integrity, Governing Law & Binding Acceptance',
      content:
        'Committee members may never view or retrieve any user password, which remains one-way salted and hashed. Financial audit entries remain immutable once recorded. Continued use of Solvance signifies full acceptance of these terms under applicable Indian co-operative housing society governance standards and IT regulations.',
    },
  ],
};

export const LAYMAN_FAQ_ITEMS: ReadonlyArray<{ readonly q: string; readonly a: string }> = [
  {
    q: 'How do I pay my monthly ₹500 maintenance?',
    a: 'Open the Pay / Maintenance tab, pick the unpaid month(s), review the total amount, and tap "Pay Now". Choose GPay, PhonePe, HDFC PayZapp, ICICI iMobile, Navi, or any UPI app on your phone, the society UPI ID and exact amount will fill automatically. After paying, enter the 12-digit UTR number if asked so the Treasurer can verify and send your receipt.',
  },
  {
    q: 'Why does the app ask for my fingerprint after login?',
    a: 'If you are the Secretary, Treasurer, or a Committee Member, you can modify society finances and approve payments. To protect society funds even if your phone is left unlocked, fingerprint or phone PIN lock is mandatory and stays blurred until verified.',
  },
  {
    q: 'Where can I see monthly expense reports shared by the committee?',
    a: 'Tap the Reports tab in the bottom bar. Every Expense, Profit & Loss, or Annual Statement shared by the Secretary or Treasurer appears there. You can read it directly inside the app ("Preview") or save a PDF copy to your Downloads folder.',
  },
  {
    q: 'Why did I not receive a notification on my Redmi / Vivo / Oppo / Realme phone?',
    a: 'Some Android brands pause background apps automatically to save battery. Open Settings → Android Notification & Battery Helper → tap "Open OEM Autostart / Battery Settings" and allow Solvance.',
  },
];
