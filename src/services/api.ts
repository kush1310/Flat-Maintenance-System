/**
 * Unified API Service Layer for Solvance (Shreeji Complex Finance - Web + Android).
 *
 * Communicates exclusively with the hardened Express + Neon PostgreSQL backend over HTTPS,
 * storing session JWTs inside Android Keystore AES-256-GCM EncryptedSharedPreferences
 * and supporting an optional failover HTTPS mirror on transient 502/503/504/network errors.
 */

import type {
  AuthUser,
  BudgetSummary,
  ComplaintCategory,
  ComplaintItem,
  ComplaintPriority,
  ComplaintStatus,
  FlatOccupancy,
  FlatRecord,
  NoticeItem,
  NotificationItem,
  PaymentMode,
  ReportType,
  SharedReportSummary,
  UpiAttemptRecord,
  UpiConfig,
} from '@/types';
import {
  fireAndroidNotification,
  getSecureToken,
  isNativeAndroid,
  removeSecureToken,
  saveSecureToken,
} from './nativeBridge';

const DEFAULT_NATIVE_SERVER = 'https://shreejicomplexfinance.onrender.com';
const SERVER_URL_STORAGE_KEY = 'shreeji_server_url_v1';
const FAILOVER_URL_STORAGE_KEY = 'shreeji_failover_url_v1';

const authCooldownBuckets = new Map<string, number[]>();

/**
 * enforces client-side request window on auth endpoints to pair with
 * server-side rate limiting and prevent rapid accidental double submits.
 */
function enforceClientAuthWindow(bucket: string, limit: number, windowMs: number): void {
  const now = Date.now();
  const recent = (authCooldownBuckets.get(bucket) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= limit) {
    throw new Error('Too many consecutive attempts. Please wait a few seconds before trying again.');
  }
  recent.push(now);
  authCooldownBuckets.set(bucket, recent);
}

export function getFailoverServerOrigin(): string {
  if (!isNativeAndroid()) return '';
  try {
    const saved = localStorage.getItem(FAILOVER_URL_STORAGE_KEY);
    if (saved && /^https:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(saved.trim())) {
      return saved.trim();
    }
  } catch {
    /* ignore */
  }
  return '';
}

export function setFailoverServerOrigin(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (!cleaned) {
    localStorage.removeItem(FAILOVER_URL_STORAGE_KEY);
    return;
  }
  if (!/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(cleaned)) {
    throw new Error('Failover URL must begin with https:// and contain a valid host.');
  }
  localStorage.setItem(FAILOVER_URL_STORAGE_KEY, cleaned);
}

export function getConfiguredServerOrigin(): string {
  if (!isNativeAndroid()) {
    return '';
  }
  try {
    const saved = localStorage.getItem(SERVER_URL_STORAGE_KEY);
    if (saved && /^https:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(saved.trim())) {
      return saved.trim();
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_NATIVE_SERVER;
}

export function setConfiguredServerOrigin(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(cleaned)) {
    throw new Error('Server URL must begin with https:// and contain a valid host.');
  }
  localStorage.setItem(SERVER_URL_STORAGE_KEY, cleaned);
}

async function executeFetchWithOrigin<T>(origin: string, path: string, init: RequestInit): Promise<T> {
  const base = `${origin}/api`;
  const token = await getSecureToken('jwt');
  const headers = new Headers(init.headers || {});

  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 14000) : null;

  try {
    const response = await fetch(`${base}${path}`, {
      ...init,
      headers,
      signal: controller?.signal,
      credentials: isNativeAndroid() ? 'omit' : 'include',
    });

    const isJson = response.headers.get('content-type')?.includes('application/json');
    const data = isJson ? await response.json() : null;

    if (!response.ok) {
      const err = new Error(data?.message || `Server returned status ${response.status}`) as Error & {
        status?: number;
      };
      err.status = response.status;
      throw err;
    }
    return data as T;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const primaryOrigin = getConfiguredServerOrigin();
  const failoverOrigin = getFailoverServerOrigin();

  try {
    return await executeFetchWithOrigin<T>(primaryOrigin, path, init);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const isTransientFailure = !status || status === 502 || status === 503 || status === 504;
    if (failoverOrigin && failoverOrigin !== primaryOrigin && isTransientFailure) {
      return await executeFetchWithOrigin<T>(failoverOrigin, path, init);
    }
    throw err;
  }
}

/* ============================================================================
   AUTHENTICATION & ONBOARDING
   ============================================================================ */

export async function loginSendOtp(username: string, password: string): Promise<{ maskedEmail?: string }> {
  enforceClientAuthWindow('login_otp', 5, 60000);
  return apiFetch('/auth/login-send-otp', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function loginVerifyOtp(username: string, otp: string): Promise<AuthUser> {
  const res = await apiFetch<{ success: boolean; token: string; user: AuthUser }>('/auth/login-verify-otp', {
    method: 'POST',
    body: JSON.stringify({ username, otp }),
  });
  await saveSecureToken('jwt', res.token);
  return res.user;
}

export async function registerSendOtp(payload: {
  username: string;
  email: string;
  fullName: string;
  flatNumber: string;
  phone?: string;
  password: string;
}): Promise<void> {
  enforceClientAuthWindow('register_otp', 4, 60000);
  await apiFetch('/auth/register-send-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function registerVerifyOtp(payload: {
  username: string;
  email: string;
  fullName: string;
  flatNumber: string;
  phone?: string;
  password: string;
  otp: string;
}): Promise<AuthUser> {
  const res = await apiFetch<{ success: boolean; token: string; user: AuthUser }>('/auth/register-verify', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  await saveSecureToken('jwt', res.token);
  return res.user;
}

export async function forgotSendOtp(
  flatNumber: string,
  email: string
): Promise<{ maskedEmail?: string }> {
  enforceClientAuthWindow('forgot_otp', 4, 60000);
  const cleanFlat = flatNumber.trim();
  const cleanEmail = email.trim().toLowerCase();

  await apiFetch('/forgot-send-otp', {
    method: 'POST',
    body: JSON.stringify({ flatNumber: cleanFlat, email: cleanEmail }),
  });
  return { maskedEmail: cleanEmail };
}

export async function forgotVerifyReset(
  flatNumber: string,
  email: string,
  otp: string,
  newPassword: string
): Promise<void> {
  const cleanFlat = flatNumber.trim();
  const cleanEmail = email.trim().toLowerCase();

  await apiFetch('/forgot-verify-otp', {
    method: 'POST',
    body: JSON.stringify({ flatNumber: cleanFlat, email: cleanEmail, otp, newPassword }),
  });
}

export async function checkActiveSession(): Promise<AuthUser | null> {
  const token = await getSecureToken('jwt');
  if (!token && isNativeAndroid()) return null;

  try {
    const res = await apiFetch<{ authenticated: boolean; user?: AuthUser }>('/check-auth');
    return res.authenticated && res.user ? res.user : null;
  } catch {
    return null;
  }
}

export async function logoutSession(): Promise<void> {
  await apiFetch('/logout', { method: 'POST' }).catch(() => {});
  await removeSecureToken('jwt');
  sessionStorage.removeItem('shreeji_biometric_verified');
}

export async function recordLegalConsent(
  user: AuthUser,
  policyVersion: string,
  termsVersion: string,
  notificationPermissionGranted: boolean
): Promise<void> {
  localStorage.setItem(`shreeji_legal_${user.username}`, 'true');
  await apiFetch('/auth/consent', {
    method: 'POST',
    body: JSON.stringify({ policyVersion, termsVersion, notificationPermissionGranted }),
  });
}

/* ============================================================================
   FLATS, MAINTENANCE & RECEIPTS
   ============================================================================ */

export async function fetchFlats(): Promise<Record<string, FlatRecord>> {
  return apiFetch('/flats');
}

export async function updateFlatDetails(
  flatNumber: string,
  payload: {
    status?: FlatOccupancy;
    ownerName?: string;
    ownerPhone?: string;
    emails?: string[];
  }
): Promise<void> {
  await apiFetch(`/flats/${encodeURIComponent(flatNumber)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateFlatOccupancy(flatNumber: string, status: FlatOccupancy): Promise<void> {
  await updateFlatDetails(flatNumber, { status });
}

export async function submitManualPayment(payload: {
  flatNumber: string;
  date: string;
  year: number;
  months: string[];
  amount: number;
  mode: PaymentMode;
  utrNumber?: string;
  remarks?: string;
}): Promise<void> {
  await apiFetch('/payments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  await fireAndroidNotification(
    `Payment Recorded - Flat ${payload.flatNumber}`,
    `Rs. ${payload.amount} confirmed via ${payload.mode}.`
  );
}

export async function dispatchEmailReceipt(payload: {
  flatNumber: string;
  emails: string[];
  date: string;
  months: string[];
  year: number;
  amount: number;
  mode: PaymentMode;
  remarks?: string;
  utrNumber?: string;
}): Promise<void> {
  await apiFetch('/send-receipt', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/* ============================================================================
   UPI QR, PAYMENT CHOOSER & VERIFICATION QUEUE
   ============================================================================ */

export async function fetchUpiConfig(): Promise<UpiConfig> {
  return apiFetch('/upi/config');
}

export async function initiateUpiAttempt(payload: {
  flatNumber: string;
  year: number;
  months: string[];
  upiAppPackage?: string;
  upiAppName?: string;
}): Promise<{ txnRef: string; upiUri: string; amount: number }> {
  const res = await apiFetch<{
    success: boolean;
    attempt: { txn_ref: string; amount: number };
    upiUri: string;
  }>('/upi/initiate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    txnRef: res.attempt.txn_ref,
    upiUri: res.upiUri,
    amount: Number(res.attempt.amount),
  };
}

export async function completeUpiAttempt(payload: {
  txnRef: string;
  status: 'PENDING_VERIFICATION' | 'FAILED' | 'CANCELLED';
  utrNumber?: string;
  failureReason?: string;
  upiAppName?: string;
}): Promise<void> {
  await apiFetch('/upi/complete', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchUpiAttempts(): Promise<UpiAttemptRecord[]> {
  const res = await apiFetch<{ attempts: UpiAttemptRecord[] }>('/upi/attempts');
  return res.attempts;
}

export async function verifyUpiAttemptDecision(
  id: number,
  decision: 'approve' | 'reject',
  reason?: string
): Promise<void> {
  await apiFetch(`/upi/attempts/${id}/verify`, {
    method: 'POST',
    body: JSON.stringify({ decision, reason }),
  });
}

/* ============================================================================
   BUDGET, SHARED REPORTS, COMPLAINTS, NOTICES & SETTINGS
   ============================================================================ */

export async function fetchBudget(): Promise<BudgetSummary> {
  return apiFetch('/budget');
}

export async function addBudgetEntry(
  type: 'Addition' | 'Deduction',
  amount: number,
  date: string,
  reason: string
): Promise<void> {
  await apiFetch('/budget', {
    method: 'POST',
    body: JSON.stringify({ type, amount, date, reason }),
  });
}

export async function fetchSharedReports(): Promise<SharedReportSummary[]> {
  const res = await apiFetch<{ reports: SharedReportSummary[] }>('/reports');
  return res.reports;
}

export async function fetchReportPdfBase64(id: number): Promise<{ file_name: string; pdf_base64: string; title: string }> {
  return apiFetch(`/reports/${id}/pdf`);
}

export async function shareReportToSociety(payload: {
  title: string;
  reportType: ReportType;
  periodLabel: string;
  fileName: string;
  pdfBase64: string;
  summaryJson?: Record<string, unknown>;
  audience?: 'all' | 'committee';
  actor?: AuthUser;
}): Promise<void> {
  const audience = payload.audience || 'all';
  const mergedSummary = { ...(payload.summaryJson || {}), audience };

  await apiFetch('/reports/share', {
    method: 'POST',
    body: JSON.stringify({
      title: payload.title,
      reportType: payload.reportType,
      periodLabel: payload.periodLabel,
      fileName: payload.fileName,
      pdfBase64: payload.pdfBase64,
      summaryJson: mergedSummary,
    }),
  });
  if (audience === 'all') {
    await fireAndroidNotification('Report Shared', `${payload.title} published to Society Reports.`);
  }
}

export async function fetchComplaints(): Promise<ComplaintItem[]> {
  const res = await apiFetch<{ complaints: ComplaintItem[] }>('/complaints');
  return res.complaints;
}

export async function createComplaint(payload: {
  flatNumber: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  title: string;
  description: string;
  photoBase64?: string;
  actor?: AuthUser;
}): Promise<void> {
  await apiFetch('/complaints', {
    method: 'POST',
    body: JSON.stringify({
      flatNumber: payload.flatNumber,
      category: payload.category,
      priority: payload.priority,
      title: payload.title,
      description: payload.description,
      photoBase64: payload.photoBase64,
    }),
  });
  await fireAndroidNotification(`Complaint Logged - Flat ${payload.flatNumber}`, payload.title);
}

export async function updateComplaintStatus(
  id: number,
  status: ComplaintStatus,
  resolutionNote: string
): Promise<void> {
  await apiFetch(`/complaints/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, resolutionNote }),
  });
  await fireAndroidNotification(
    `Complaint ${status}`,
    resolutionNote || `Complaint ticket #${id} marked ${status}.`
  );
}

export async function fetchNotices(): Promise<NoticeItem[]> {
  const res = await apiFetch<{ notices: NoticeItem[] }>('/notices');
  return res.notices;
}

export async function publishNotice(payload: {
  title: string;
  body: string;
  category: NoticeItem['category'];
  pinned: boolean;
}): Promise<void> {
  await apiFetch('/notices', { method: 'POST', body: JSON.stringify(payload) });
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const res = await apiFetch<{ notifications: NotificationItem[] }>('/notifications');
  return res.notifications;
}

export async function markNotificationRead(id: number): Promise<void> {
  await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch('/notifications/read-all', { method: 'POST' });
}

export async function sendSettingsOtp(): Promise<void> {
  await apiFetch('/send-settings-otp', { method: 'POST' });
}

export async function updateSocietySettings(payload: {
  otp: string;
  maintenanceAmount?: number;
  upiVpa?: string;
  upiPayeeName?: string;
  upiQrMode?: 'DUMMY' | 'VERIFIED';
  upiQrNote?: string;
}): Promise<void> {
  await apiFetch('/settings', { method: 'PUT', body: JSON.stringify(payload) });
}

export async function updateFlatEmailWithOtp(payload: {
  otp: string;
  flatNumber: string;
  email: string;
  action: 'add' | 'remove';
}): Promise<void> {
  await apiFetch('/verify-email-otp', { method: 'POST', body: JSON.stringify(payload) });
}
