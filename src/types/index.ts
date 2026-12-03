/**
 * Shared domain types for Shreeji Complex Finance (Web + Android).
 */

export type UserRole = 'admin' | 'secretary' | 'treasurer' | 'committee_member' | 'resident';

export type UiColorTheme =
  | 'monochrome_bw'
  | 'ocean_teal'
  | 'cobalt_royal'
  | 'emerald_mint'
  | 'amber_sunset';

export type FlatOccupancy = 'Owned' | 'Rented' | 'Empty';

export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';

export type UpiAttemptStatus =
  | 'INITIATED'
  | 'PENDING_VERIFICATION'
  | 'VERIFIED'
  | 'FAILED'
  | 'CANCELLED';

export type ComplaintCategory =
  | 'Water'
  | 'Lift'
  | 'Electrical'
  | 'Plumbing'
  | 'Cleanliness'
  | 'Security'
  | 'Maintenance'
  | 'Other';

export type ComplaintPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type ComplaintStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';

export type ReportType =
  | 'pending_maintenance'
  | 'flat_history'
  | 'budget_transactions'
  | 'profit_loss'
  | 'annual_statement'
  | 'monthly_cycle'
  | 'english_year_statement'
  | 'custom_expense';

export interface FontCustomization {
  readonly family: 'apple' | 'inter' | 'plus_jakarta' | 'serif' | 'mono';
  readonly scale: 'compact' | 'standard' | 'large' | 'xlarge';
  readonly weight: '400' | '500' | '600' | '700';
  readonly color: 'monochrome' | 'graphite' | 'emerald' | 'amber' | 'ocean';
  readonly uiTheme: UiColorTheme;
}

export interface AppUpdateCheckResult {
  readonly offline: boolean;
  readonly hasUpdate: boolean;
  readonly currentVersion: string;
  readonly latestVersion?: string;
  readonly tagName?: string;
  readonly releaseTitle?: string;
  readonly releaseNotes?: string;
  readonly downloadUrl?: string;
  readonly assetName?: string;
  readonly assetSizeBytes?: number;
  readonly releasePageUrl?: string;
  readonly error?: string;
}

export interface UpdateDownloadProgress {
  readonly percent: number;
  readonly downloadedBytes: number;
  readonly totalBytes: number;
}

export type NavTab = 'home' | 'maintenance' | 'budget' | 'reports' | 'complaints' | 'settings';

export interface AuthUser {
  readonly username: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: UserRole;
  readonly flatNumber: string | null;
  readonly biometricMandatory: boolean;
  readonly hasAcceptedLegal: boolean;
}

export interface PaymentHistoryEntry {
  readonly id?: number;
  readonly date: string;
  readonly year?: number;
  readonly months: string[] | string;
  readonly amount: number;
  readonly mode: PaymentMode;
  readonly utrNumber?: string | null;
  readonly remarks: string;
  readonly recordedBy?: string | null;
}

export interface FlatRecord {
  readonly id: string;
  readonly name: string;
  readonly floor: string;
  readonly status: FlatOccupancy;
  readonly ownerName: string;
  readonly ownerPhone: string;
  readonly maintenanceAmount: number;
  readonly emails: string[];
  readonly maintenanceStatus: Record<string, Record<string, boolean>>;
  readonly paymentHistory: PaymentHistoryEntry[];
}

export interface UpiConfig {
  readonly vpa: string;
  readonly payeeName: string;
  readonly merchantCode: string;
  readonly monthlyAmount: number;
  readonly qrMode: 'DUMMY' | 'VERIFIED';
  readonly qrNote: string;
  readonly sampleUpiUri: string;
}

export interface InstalledUpiApp {
  readonly packageName: string;
  readonly appName: string;
  readonly iconBase64: string;
}

export interface UpiAttemptRecord {
  readonly id: number;
  readonly txn_ref: string;
  readonly flat_number: string;
  readonly initiated_by: string;
  readonly year: number;
  readonly months: string[];
  readonly amount: number;
  readonly upi_app_package?: string | null;
  readonly upi_app_name?: string | null;
  readonly utr_number?: string | null;
  readonly status: UpiAttemptStatus;
  readonly failure_reason?: string | null;
  readonly verified_by?: string | null;
  readonly created_at: string;
}

export interface BudgetTransaction {
  readonly id: number;
  readonly type: 'Addition' | 'Deduction';
  readonly date: string;
  readonly amount: number;
  readonly reason: string;
  readonly recordedBy?: string | null;
}

export interface BudgetSummary {
  readonly totalFunds: number;
  readonly history: BudgetTransaction[];
}

export interface SharedReportSummary {
  readonly id: number;
  readonly title: string;
  readonly report_type: ReportType;
  readonly period_label: string;
  readonly file_name: string;
  readonly summary_json: Record<string, unknown>;
  readonly shared_by: string;
  readonly shared_by_role: UserRole;
  readonly created_at: string;
  readonly pdf_base64?: string;
}

export interface ComplaintItem {
  readonly id: number;
  readonly flat_number: string;
  readonly raised_by: string;
  readonly category: ComplaintCategory;
  readonly priority: ComplaintPriority;
  readonly title: string;
  readonly description: string;
  readonly photo_base64?: string | null;
  readonly status: ComplaintStatus;
  readonly resolution_note?: string | null;
  readonly resolved_by?: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface NoticeItem {
  readonly id: number;
  readonly title: string;
  readonly body: string;
  readonly category: 'General' | 'Maintenance' | 'Water' | 'Power' | 'Meeting' | 'Emergency';
  readonly pinned: boolean;
  readonly posted_by: string;
  readonly created_at: string;
}

export interface NotificationItem {
  readonly id: number;
  readonly title: string;
  readonly message: string;
  readonly event_type: string;
  readonly is_read: boolean;
  readonly created_at: string;
}

export interface DeviceSecurityStatus {
  readonly isRooted: boolean;
  readonly isEmulator: boolean;
  readonly isDeviceSecure: boolean;
  readonly manufacturer: string;
  readonly model: string;
  readonly androidVersion: string;
}

export interface ToastMessage {
  readonly id: string;
  readonly message: string;
  readonly severity: 'success' | 'error' | 'info' | 'warning';
  readonly expiresAt?: number;
}
