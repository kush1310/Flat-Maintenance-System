/**
 * Layman-accessible Legal Policies, Permissions Disclosures, and Help Guides
 * for Shreeji Complex Finance Mobile Application.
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
  version: '1.0.0',
  lastUpdated: 'December 2026',
  summary:
    'Shreeji Complex Finance collects only the flat, billing, payment reference, and complaint details needed to run society maintenance transparently. Passwords are never stored in readable form and UPI payments occur solely inside your chosen bank or UPI app.',
  sections: [
    {
      heading: '1. Information Collected & Purpose',
      content:
        'When you sign in or register, we store your full name, flat number (101–604), verified email address, optional phone number, role (Resident, Committee Member, Treasurer, or Secretary), maintenance payment records, UTR transaction references, complaint tickets, and legal consent timestamps.',
    },
    {
      heading: '2. Zero Banking Credential Storage (UPI Intent Model)',
      content:
        'Shreeji Complex Finance never requests, reads, or stores your UPI PIN, bank account credentials, debit/credit card numbers, or OTPs from banking apps. Clicking "Pay Now" simply hands off the society UPI address and locked monthly amount to the UPI app installed on your phone (such as Google Pay, PhonePe, HDFC PayZapp, ICICI iMobile, or Navi).',
    },
    {
      heading: '3. Device Permissions & Android Notifications',
      content:
        'This app requests only Notification permission (POST_NOTIFICATIONS on Android 13+) to alert you when maintenance receipts are verified, society expense reports are shared, or your complaints are updated, plus Fingerprint/Screen Lock access for mandatory committee security. We never request access to your SMS inbox, contacts, call logs, or GPS location.',
    },
    {
      heading: '4. Local Device Security & Keystore Encryption',
      content:
        'Your active session token is encrypted using the hardware-backed Android Keystore (AES-256-GCM). Android cloud backups and ADB data extraction are explicitly disabled, and privileged screens block screenshots and task-switcher previews.',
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
  version: '1.0.0',
  lastUpdated: 'December 2026',
  summary:
    'By accessing Shreeji Complex Finance, residents and committee officers agree to use accurate flat details, authentic payment references, and respectful society communication.',
  sections: [
    {
      heading: '1. Authorised Society Membership',
      content:
        'Resident accounts are strictly bound to their assigned flat number (101–604). Privileged roles (Secretary, Treasurer, Committee Member) are provisioned exclusively by authorized society management.',
    },
    {
      heading: '2. Mandatory Committee Biometric Lock',
      content:
        'For society financial safety, accounts holding Secretary, Treasurer, or Committee Member privileges must verify fingerprint or Android device screen lock upon sign-in and after inactivity. This protection cannot be disabled in Settings.',
    },
    {
      heading: '3. UPI Payment Verification & Failed Transactions',
      content:
        'Because direct UPI app launches do not route through a commercial payment gateway, self-initiated resident UPI payments enter "Pending Verification" status until matched against society bank statements by the Treasurer or Secretary. Failed or cancelled attempts are logged transparently for your payment analytics.',
    },
    {
      heading: '4. Shared Financial Reports & Complaints',
      content:
        'Expense, Profit & Loss, and Annual statements shared by the Treasurer or Secretary are official society summaries intended solely for Shreeji Complex members. Do not submit abusive content or fabricated images in complaint tickets.',
    },
    {
      heading: '5. Availability & Device Compatibility',
      content:
        'Real-time Android alerts rely on your device notification permissions and battery settings (especially on Xiaomi/Redmi, Realme, Oppo, Vivo, and Samsung devices). Automated email receipts serve as an independent backup record.',
    },
  ],
};

export const LAYMAN_FAQ_ITEMS: ReadonlyArray<{ readonly q: string; readonly a: string }> = [
  {
    q: 'How do I pay my monthly ₹500 maintenance?',
    a: 'Open the Pay / Maintenance tab, pick the unpaid month(s), review the total amount, and tap "Pay Now". Choose GPay, PhonePe, HDFC PayZapp, ICICI iMobile, Navi, or any UPI app on your phone—the society UPI ID and exact amount will fill automatically. After paying, enter the 12-digit UTR number if asked so the Treasurer can verify and send your receipt.',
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
    a: 'Some Android brands pause background apps automatically to save battery. Open Settings → Android Notification & Battery Helper → tap "Open OEM Autostart / Battery Settings" and allow Shreeji Finance.',
  },
];
