/**
 * Unified API Service Layer for Shreeji Complex Finance (Web + Android).
 *
 * - Supports Live Server Mode (Neon PostgreSQL + Express REST API over HTTPS)
 *   storing session JWTs strictly inside Android Keystore EncryptedSharedPreferences.
 * - Supports explicit Offline Preview Sandbox Mode so every role and feature
 *   works out-of-the-box on Android devices before NeonDB is linked.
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
  UserRole,
} from '@/types';
import {
  fireAndroidNotification,
  getSecureToken,
  isNativeAndroid,
  removeSecureToken,
  saveSecureToken,
} from './nativeBridge';
import { getSandboxPersona, getSandboxState } from './sandboxStore';

const DEFAULT_NATIVE_SERVER = 'https://shreejicomplexfinance.onrender.com';
const SERVER_URL_STORAGE_KEY = 'shreeji_server_url_v1';
const FAILOVER_URL_STORAGE_KEY = 'shreeji_failover_url_v1';
const MODE_STORAGE_KEY = 'shreeji_auth_mode_v1';

const authCooldownBuckets = new Map<string, number[]>();

/**
 * Enforces a client-side request window on auth endpoints to pair with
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

export type AppMode = 'live' | 'sandbox';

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

export function getActiveAppMode(): AppMode {
  try {
    return localStorage.getItem(MODE_STORAGE_KEY) === 'sandbox' ? 'sandbox' : 'live';
  } catch {
    return 'live';
  }
}

export function setActiveAppMode(mode: AppMode): void {
  localStorage.setItem(MODE_STORAGE_KEY, mode);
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
  setActiveAppMode('live');
  return apiFetch('/auth/login-send-otp', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function loginVerifyOtp(username: string, otp: string): Promise<AuthUser> {
  setActiveAppMode('live');
  const res = await apiFetch<{ success: boolean; token: string; user: AuthUser }>('/auth/login-verify-otp', {
    method: 'POST',
    body: JSON.stringify({ username, otp }),
  });
  await saveSecureToken('jwt', res.token);
  await saveSecureToken('sandbox_role', '');
  return res.user;
}

export async function enterSandboxSession(role: UserRole): Promise<AuthUser> {
  setActiveAppMode('sandbox');
  const persona = getSandboxPersona(role);
  await saveSecureToken('sandbox_role', role);
  try {
    const accepted = localStorage.getItem(`shreeji_legal_${persona.username}`) === 'true';
    return { ...persona, hasAcceptedLegal: accepted };
  } catch {
    return persona;
  }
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
  setActiveAppMode('live');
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
): Promise<{ simulated?: boolean; maskedEmail?: string }> {
  enforceClientAuthWindow('forgot_otp', 4, 60000);
  const cleanFlat = flatNumber.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (getActiveAppMode() === 'sandbox') {
    const flat = getSandboxState().flats[cleanFlat];
    const linked = (flat?.emails || []).map((item) => item.trim().toLowerCase());
    if (!flat || !linked.includes(cleanEmail)) {
      throw new Error(
        'Please enter the correct email address. This email address is not linked with the selected flat number.'
      );
    }
    return { simulated: true, maskedEmail: cleanEmail };
  }

  await apiFetch('/forgot-send-otp', {
    method: 'POST',
    body: JSON.stringify({ flatNumber: cleanFlat, email: cleanEmail }),
  });
  return { simulated: false, maskedEmail: cleanEmail };
}

export async function forgotVerifyReset(
  flatNumber: string,
  email: string,
  otp: string,
  newPassword: string
): Promise<void> {
  const cleanFlat = flatNumber.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (getActiveAppMode() === 'sandbox') {
    const flat = getSandboxState().flats[cleanFlat];
    const linked = (flat?.emails || []).map((item) => item.trim().toLowerCase());
    if (!flat || !linked.includes(cleanEmail)) {
      throw new Error(
        'Please enter the correct email address. This email address is not linked with the selected flat number.'
      );
    }
    if (!/^\d{6}$/.test(otp.trim())) {
      throw new Error('Please enter the 6-digit OTP code (use 123456 in Offline Preview).');
    }
    return;
  }

  await apiFetch('/forgot-verify-otp', {
    method: 'POST',
    body: JSON.stringify({ flatNumber: cleanFlat, email: cleanEmail, otp, newPassword }),
  });
}

export async function checkActiveSession(): Promise<AuthUser | null> {
  if (getActiveAppMode() === 'sandbox') {
    const role = (await getSecureToken('sandbox_role')) as UserRole | null;
    if (!role) return null;
    const persona = getSandboxPersona(role);
    const accepted = localStorage.getItem(`shreeji_legal_${persona.username}`) === 'true';
    return { ...persona, hasAcceptedLegal: accepted };
  }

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
  if (getActiveAppMode() === 'live') {
    await apiFetch('/logout', { method: 'POST' }).catch(() => {});
  }
  await removeSecureToken('jwt');
  await removeSecureToken('sandbox_role');
  sessionStorage.removeItem('shreeji_biometric_verified');
}

export async function recordLegalConsent(
  user: AuthUser,
  policyVersion: string,
  termsVersion: string,
  notificationPermissionGranted: boolean
): Promise<void> {
  localStorage.setItem(`shreeji_legal_${user.username}`, 'true');
  if (getActiveAppMode() === 'sandbox') {
    return;
  }
  await apiFetch('/auth/consent', {
    method: 'POST',
    body: JSON.stringify({ policyVersion, termsVersion, notificationPermissionGranted }),
  });
}

/* ============================================================================
   FLATS, MAINTENANCE & RECEIPTS
   ============================================================================ */

export async function fetchFlats(currentUser: AuthUser): Promise<Record<string, FlatRecord>> {
  if (getActiveAppMode() === 'sandbox') {
    const all = getSandboxState().flats;
    if (currentUser.role !== 'resident') return { ...all };
    const flatId = currentUser.flatNumber || '101';
    return all[flatId] ? { [flatId]: all[flatId] } : {};
  }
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
  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    const current = st.flats[flatNumber];
    if (current) {
      st.flats[flatNumber] = {
        ...current,
        status: payload.status ?? current.status,
        ownerName: payload.ownerName !== undefined ? payload.ownerName : current.ownerName,
        ownerPhone: payload.ownerPhone !== undefined ? payload.ownerPhone : current.ownerPhone,
        emails:
          payload.emails !== undefined
            ? payload.emails.map((e) => e.trim().toLowerCase()).filter(Boolean)
            : current.emails,
      };
    }
    return;
  }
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
  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    const flat = st.flats[payload.flatNumber];
    if (flat) {
      const yKey = String(payload.year);
      const yMap = { ...(flat.maintenanceStatus[yKey] || {}) };
      payload.months.forEach((m) => {
        yMap[m] = true;
      });
      const newEntry = {
        id: Date.now(),
        date: payload.date,
        year: payload.year,
        months: payload.months.map((m) => `${m} (${payload.year})`),
        amount: payload.amount,
        mode: payload.mode,
        utrNumber: payload.utrNumber || null,
        remarks: payload.remarks || 'N/A',
        recordedBy: 'committee',
      };
      st.flats[payload.flatNumber] = {
        ...flat,
        maintenanceStatus: { ...flat.maintenanceStatus, [yKey]: yMap },
        paymentHistory: [newEntry, ...flat.paymentHistory],
      };
    }
    st.budget = {
      totalFunds: st.budget.totalFunds + payload.amount,
      history: [
        {
          id: Date.now(),
          type: 'Addition',
          date: payload.date,
          amount: payload.amount,
          reason: `Flat ${payload.flatNumber} - ${payload.months.join(', ')} (${payload.year})`,
          recordedBy: 'committee',
        },
        ...st.budget.history,
      ],
    };
    st.notifications.unshift({
      id: Date.now(),
      title: `Maintenance Paid - Flat ${payload.flatNumber}`,
      message: `Rs. ${payload.amount} recorded for ${payload.months.join(', ')} (${payload.year}).`,
      event_type: 'payment_confirmed',
      is_read: false,
      created_at: new Date().toISOString(),
    });
    await fireAndroidNotification(
      `Payment Recorded - Flat ${payload.flatNumber}`,
      `Rs. ${payload.amount} confirmed for ${payload.months.join(', ')} (${payload.year}).`
    );
    return;
  }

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
}): Promise<{ simulated?: boolean }> {
  if (getActiveAppMode() === 'sandbox') {
    return { simulated: true };
  }
  await apiFetch('/send-receipt', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return { simulated: false };
}

/* ============================================================================
   UPI QR, PAYMENT CHOOSER & VERIFICATION QUEUE
   ============================================================================ */

export async function fetchUpiConfig(): Promise<UpiConfig> {
  if (getActiveAppMode() === 'sandbox') {
    return getSandboxState().upiConfig;
  }
  return apiFetch('/upi/config');
}

export async function initiateUpiAttempt(payload: {
  flatNumber: string;
  year: number;
  months: string[];
  upiAppPackage?: string;
  upiAppName?: string;
}): Promise<{ txnRef: string; upiUri: string; amount: number }> {
  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    const amount = st.upiConfig.monthlyAmount * payload.months.length;
    const txnRef = `SJC${Date.now()}`;
    st.upiAttempts.unshift({
      id: Date.now(),
      txn_ref: txnRef,
      flat_number: payload.flatNumber,
      initiated_by: 'resident',
      year: payload.year,
      months: payload.months,
      amount,
      upi_app_package: payload.upiAppPackage || null,
      upi_app_name: payload.upiAppName || null,
      status: 'INITIATED',
      created_at: new Date().toISOString(),
    });
    const tn = `Flat ${payload.flatNumber} Maint ${payload.months.join(',')} ${payload.year}`.slice(0, 50);
    const upiUri = `upi://pay?pa=${encodeURIComponent(st.upiConfig.vpa)}&pn=${encodeURIComponent(
      st.upiConfig.payeeName
    )}&tr=${encodeURIComponent(txnRef)}&tn=${encodeURIComponent(tn)}&am=${amount.toFixed(2)}&cu=INR`;
    return { txnRef, upiUri, amount };
  }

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
  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    st.upiAttempts = st.upiAttempts.map((a) =>
      a.txn_ref === payload.txnRef
        ? {
            ...a,
            status: payload.status,
            utr_number: payload.utrNumber || a.utr_number,
            failure_reason: payload.failureReason || a.failure_reason,
            upi_app_name: payload.upiAppName || a.upi_app_name,
          }
        : a
    );
    if (payload.status === 'PENDING_VERIFICATION') {
      const targetAttempt = st.upiAttempts.find((a) => a.txn_ref === payload.txnRef);
      st.notifications.unshift({
        id: Date.now(),
        title: `UPI Review Required - Flat ${targetAttempt?.flat_number || ''}`,
        message: `UTR ${payload.utrNumber || payload.txnRef} submitted for committee verification.`,
        event_type: 'upi_pending',
        is_read: false,
        created_at: new Date().toISOString(),
      });
      await fireAndroidNotification(
        'UPI Payment Submitted',
        `Reference ${payload.txnRef} sent for Secretary, Treasurer & Committee verification.`
      );
    } else if (payload.status === 'FAILED') {
      st.notifications.unshift({
        id: Date.now(),
        title: 'UPI Transaction Failed',
        message: `Reference ${payload.txnRef} logged as Failed.`,
        event_type: 'upi_failed',
        is_read: false,
        created_at: new Date().toISOString(),
      });
      await fireAndroidNotification(
        'UPI Transaction Failed',
        `Reference ${payload.txnRef} logged as Failed.`
      );
    }
    return;
  }

  await apiFetch('/upi/complete', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchUpiAttempts(currentUser: AuthUser): Promise<UpiAttemptRecord[]> {
  if (getActiveAppMode() === 'sandbox') {
    const all = getSandboxState().upiAttempts;
    if (currentUser.role !== 'resident') return [...all];
    return all.filter((a) => a.flat_number === currentUser.flatNumber);
  }
  const res = await apiFetch<{ attempts: UpiAttemptRecord[] }>('/upi/attempts');
  return res.attempts;
}

export async function verifyUpiAttemptDecision(
  id: number,
  decision: 'approve' | 'reject',
  reason?: string
): Promise<void> {
  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    const target = st.upiAttempts.find((a) => a.id === id);
    if (!target) return;
    st.upiAttempts = st.upiAttempts.map((a) =>
      a.id === id
        ? {
            ...a,
            status: decision === 'approve' ? 'VERIFIED' : 'FAILED',
            verified_by: 'treasurer',
            failure_reason: decision === 'reject' ? reason || 'Rejected by Treasurer' : null,
          }
        : a
    );
    if (decision === 'approve') {
      await submitManualPayment({
        flatNumber: target.flat_number,
        date: new Date().toISOString().slice(0, 10),
        year: target.year,
        months: target.months,
        amount: target.amount,
        mode: 'UPI',
        utrNumber: target.utr_number || target.txn_ref,
        remarks: `Verified UPI (${target.upi_app_name || 'App'})`,
      });
    } else {
      st.notifications.unshift({
        id: Date.now(),
        title: `UPI Verification Rejected - Flat ${target.flat_number}`,
        message: reason || 'Payment could not be matched against bank statement.',
        event_type: 'upi_rejected',
        is_read: false,
        created_at: new Date().toISOString(),
      });
      await fireAndroidNotification(
        `UPI Rejected - Flat ${target.flat_number}`,
        reason || 'Payment proof was rejected by society committee.'
      );
    }
    return;
  }
  await apiFetch(`/upi/attempts/${id}/verify`, {
    method: 'POST',
    body: JSON.stringify({ decision, reason }),
  });
}

/* ============================================================================
   BUDGET, SHARED REPORTS, COMPLAINTS, NOTICES & SETTINGS
   ============================================================================ */

export async function fetchBudget(): Promise<BudgetSummary> {
  if (getActiveAppMode() === 'sandbox') {
    return { ...getSandboxState().budget };
  }
  return apiFetch('/budget');
}

export async function addBudgetEntry(
  type: 'Addition' | 'Deduction',
  amount: number,
  date: string,
  reason: string
): Promise<void> {
  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    const delta = type === 'Addition' ? amount : -amount;
    st.budget = {
      totalFunds: st.budget.totalFunds + delta,
      history: [{ id: Date.now(), type, date, amount, reason, recordedBy: 'treasurer' }, ...st.budget.history],
    };
    return;
  }
  await apiFetch('/budget', {
    method: 'POST',
    body: JSON.stringify({ type, amount, date, reason }),
  });
}

export async function fetchSharedReports(currentUser?: AuthUser): Promise<SharedReportSummary[]> {
  if (getActiveAppMode() === 'sandbox') {
    const all = getSandboxState().reports;
    if (currentUser?.role === 'resident') {
      return all.filter((r) => (r.summary_json?.audience || 'all') === 'all');
    }
    return [...all];
  }
  const res = await apiFetch<{ reports: SharedReportSummary[] }>('/reports');
  return res.reports;
}

export async function fetchReportPdfBase64(id: number): Promise<{ file_name: string; pdf_base64: string; title: string }> {
  if (getActiveAppMode() === 'sandbox') {
    const r = getSandboxState().reports.find((item) => item.id === id);
    if (!r || !r.pdf_base64) throw new Error('Report PDF unavailable in preview.');
    return { file_name: r.file_name, pdf_base64: r.pdf_base64, title: r.title };
  }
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
  actor: AuthUser;
}): Promise<void> {
  const audience = payload.audience || 'all';
  const mergedSummary = { ...(payload.summaryJson || {}), audience };

  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    st.reports = st.reports.filter(
      (r) => !(r.file_name === payload.fileName && r.report_type === payload.reportType)
    );
    st.reports.unshift({
      id: Date.now(),
      title: payload.title,
      report_type: payload.reportType,
      period_label: payload.periodLabel,
      file_name: payload.fileName,
      summary_json: mergedSummary,
      shared_by: payload.actor.username,
      shared_by_role: payload.actor.role,
      created_at: new Date().toISOString(),
      pdf_base64: payload.pdfBase64,
    });
    if (audience === 'all') {
      st.notifications.unshift({
        id: Date.now(),
        title: 'New Society Report Shared',
        message: `${payload.title} is now available in Reports.`,
        event_type: 'report_shared',
        is_read: false,
        created_at: new Date().toISOString(),
      });
      await fireAndroidNotification('New Society Report Shared', `${payload.title} (${payload.periodLabel})`);
    }
    return;
  }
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

export async function fetchComplaints(currentUser: AuthUser): Promise<ComplaintItem[]> {
  if (getActiveAppMode() === 'sandbox') {
    const all = getSandboxState().complaints;
    if (currentUser.role !== 'resident') return [...all];
    return all.filter((c) => c.flat_number === currentUser.flatNumber);
  }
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
  actor: AuthUser;
}): Promise<void> {
  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    st.complaints.unshift({
      id: Date.now(),
      flat_number: payload.flatNumber,
      raised_by: payload.actor.username,
      category: payload.category,
      priority: payload.priority,
      title: payload.title,
      description: payload.description,
      photo_base64: payload.photoBase64 || null,
      status: 'Open',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    st.notifications.unshift({
      id: Date.now() + 1,
      title: `[Open] Complaint - Flat ${payload.flatNumber} (${payload.priority})`,
      message: `${payload.category}: ${payload.title}`,
      event_type: 'complaint_created',
      is_read: false,
      created_at: new Date().toISOString(),
    });
    await fireAndroidNotification(
      `New Complaint - Flat ${payload.flatNumber}`,
      `[${payload.priority}] ${payload.title}`
    );
    return;
  }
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
  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    const target = st.complaints.find((c) => c.id === id);
    st.complaints = st.complaints.map((c) =>
      c.id === id
        ? { ...c, status, resolution_note: resolutionNote, resolved_by: 'committee', updated_at: new Date().toISOString() }
        : c
    );
    st.notifications.unshift({
      id: Date.now(),
      title: `[${status}] Complaint - Flat ${target?.flat_number || ''}`,
      message: resolutionNote || `Ticket #${id} "${target?.title || ''}" marked as ${status}.`,
      event_type: 'complaint_updated',
      is_read: false,
      created_at: new Date().toISOString(),
    });
    await fireAndroidNotification(
      `Complaint ${status} - Flat ${target?.flat_number || ''}`,
      resolutionNote || `Ticket #${id} status changed to ${status}.`
    );
    return;
  }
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
  if (getActiveAppMode() === 'sandbox') {
    return [...getSandboxState().notices];
  }
  const res = await apiFetch<{ notices: NoticeItem[] }>('/notices');
  return res.notices;
}

export async function publishNotice(payload: {
  title: string;
  body: string;
  category: NoticeItem['category'];
  pinned: boolean;
}): Promise<void> {
  if (getActiveAppMode() === 'sandbox') {
    getSandboxState().notices.unshift({
      id: Date.now(),
      ...payload,
      posted_by: 'secretary',
      created_at: new Date().toISOString(),
    });
    getSandboxState().notifications.unshift({
      id: Date.now() + 2,
      title: `Society Notice: ${payload.title}`,
      message: payload.body.slice(0, 110),
      event_type: 'notice_published',
      is_read: false,
      created_at: new Date().toISOString(),
    });
    await fireAndroidNotification(`Society Notice: ${payload.title}`, payload.body.slice(0, 100));
    return;
  }
  await apiFetch('/notices', { method: 'POST', body: JSON.stringify(payload) });
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  if (getActiveAppMode() === 'sandbox') {
    return [...getSandboxState().notifications];
  }
  const res = await apiFetch<{ notifications: NotificationItem[] }>('/notifications');
  return res.notifications;
}

export async function markNotificationRead(id: number): Promise<void> {
  if (getActiveAppMode() === 'sandbox') {
    getSandboxState().notifications = getSandboxState().notifications.map((n) =>
      n.id === id ? { ...n, is_read: true } : n
    );
    return;
  }
  await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
}

export async function markAllNotificationsRead(): Promise<void> {
  if (getActiveAppMode() === 'sandbox') {
    getSandboxState().notifications = getSandboxState().notifications.map((n) => ({ ...n, is_read: true }));
    return;
  }
  await apiFetch('/notifications/read-all', { method: 'POST' });
}

export async function sendSettingsOtp(): Promise<void> {
  if (getActiveAppMode() === 'sandbox') return;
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
  if (getActiveAppMode() === 'sandbox') {
    const st = getSandboxState();
    if (payload.maintenanceAmount) {
      st.upiConfig = { ...st.upiConfig, monthlyAmount: payload.maintenanceAmount };
      Object.keys(st.flats).forEach((k) => {
        st.flats[k] = { ...st.flats[k], maintenanceAmount: payload.maintenanceAmount! };
      });
      st.notifications.unshift({
        id: Date.now(),
        title: 'Monthly Maintenance Rate Updated',
        message: `Society monthly maintenance rate updated to Rs. ${payload.maintenanceAmount} per flat.`,
        event_type: 'rate_updated',
        is_read: false,
        created_at: new Date().toISOString(),
      });
      await fireAndroidNotification(
        'Maintenance Rate Revised',
        `New monthly maintenance amount is Rs. ${payload.maintenanceAmount}.`
      );
    }
    if (payload.upiVpa || payload.upiPayeeName || payload.upiQrMode) {
      const nextVpa = payload.upiVpa || st.upiConfig.vpa;
      const nextPn = payload.upiPayeeName || st.upiConfig.payeeName;
      const nextAmt = st.upiConfig.monthlyAmount;
      st.upiConfig = {
        ...st.upiConfig,
        vpa: nextVpa,
        payeeName: nextPn,
        qrMode: payload.upiQrMode || st.upiConfig.qrMode,
        qrNote: payload.upiQrNote || st.upiConfig.qrNote,
        sampleUpiUri: `upi://pay?pa=${encodeURIComponent(nextVpa)}&pn=${encodeURIComponent(nextPn)}&am=${nextAmt.toFixed(2)}&cu=INR`,
      };
    }
    return;
  }
  await apiFetch('/settings', { method: 'PUT', body: JSON.stringify(payload) });
}

export async function updateFlatEmailWithOtp(payload: {
  otp: string;
  flatNumber: string;
  email: string;
  action: 'add' | 'remove';
}): Promise<void> {
  if (getActiveAppMode() === 'sandbox') {
    const flat = getSandboxState().flats[payload.flatNumber];
    if (flat) {
      const nextEmails =
        payload.action === 'add'
          ? Array.from(new Set([...flat.emails, payload.email.toLowerCase()]))
          : flat.emails.filter((e) => e.toLowerCase() !== payload.email.toLowerCase());
      getSandboxState().flats[payload.flatNumber] = { ...flat, emails: nextEmails };
    }
    return;
  }
  await apiFetch('/verify-email-otp', { method: 'POST', body: JSON.stringify(payload) });
}
