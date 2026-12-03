/**
 * Core Brand Typography, Mandatory Committee Biometric Veil, Legal Onboarding,
 * Active-Payment Screen Protection, UPI App Chooser, and In-App PDF Viewer.
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { App as CapacitorApp } from '@capacitor/app';
import type { AuthUser, InstalledUpiApp } from '@/types';
import { PRIVACY_POLICY, TERMS_OF_SERVICE, type LegalDocument } from '@/data/legalContent';
import {
  authenticateWithBiometric,
  checkNotificationPermissionNative,
  getInstalledUpiApps,
  launchUpiPaymentIntent,
  openAppNotificationSettingsNative,
  renderPdfPreviewPages,
  requestNotificationPermissionNative,
  saveOrSharePdfNative,
  setScreenSecureFlag,
} from '@/services/nativeBridge';
import { MaterialIcon, useBodyScrollLock } from './AppleUI';

/**
 * Clean Editorial Brand Masthead without animated or decorative icons.
 */
export function AppBrand({
  subtitle = 'Shreeji Complex • Society Finance & Resident Portal',
  size = 'md',
}: {
  readonly subtitle?: string;
  readonly size?: 'md' | 'lg';
}) {
  return (
    <div className="flex flex-col items-center text-center gap-1">
      <span
        className={`baron-editorial-title font-semibold tracking-tight text-on-surface ${
          size === 'lg' ? 'text-4xl' : 'text-2xl'
        }`}
      >
        Solvance
      </span>
      {subtitle && <p className="text-xs font-medium text-on-surface-variant">{subtitle}</p>}
    </div>
  );
}

/**
 * Mandatory Non-Cancellable Backdrop Blur Biometric Lock Gate.
 * Enforced strictly for Secretary, Treasurer, and Committee Member roles.
 */
export function BackdropBlurBiometricLock({
  user,
  onUnlocked,
  onSignOut,
}: {
  readonly user: AuthUser;
  readonly onUnlocked: () => void;
  readonly onSignOut: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useBodyScrollLock(true);

  const triggerLockPrompt = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);

    let timedOut = false;
    const safetyTimer = setTimeout(() => {
      timedOut = true;
      setBusy(false);
    }, 20000);

    try {
      const result = await authenticateWithBiometric(
        'Committee Security Gate',
        `Mandatory fingerprint / device lock required for ${user.role.replace('_', ' ').toUpperCase()}`
      );
      clearTimeout(safetyTimer);
      if (timedOut) return;
      setBusy(false);

      if (result.success) {
        sessionStorage.setItem('shreeji_biometric_verified', user.username);
        onUnlocked();
        return;
      }
      setErrorMsg(
        result.error || 'Fingerprint verification is compulsory for committee roles and cannot be skipped.'
      );
    } catch {
      clearTimeout(safetyTimer);
      setBusy(false);
      setErrorMsg('Fingerprint prompt interrupted. Tap Unlock with Fingerprint to try again.');
    }
  };

  // Show the Lock Card first without auto-popping OS dialog on mount;
  // Reset any stale busy state when returning from background or app switcher.
  useEffect(() => {
    const subPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        setBusy(false);
      }
    });
    return () => {
      void subPromise.then((h) => h.remove()).catch(() => {});
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-5"
      style={{
        background: 'rgba(0, 0, 0, 0.56)',
        backdropFilter: 'blur(26px) saturate(140%)',
        WebkitBackdropFilter: 'blur(26px) saturate(140%)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Mandatory Biometric Verification"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm rounded-3xl bg-surface border border-outline-variant p-6 text-center space-y-5 shadow-2xl"
      >
        <div className="mx-auto w-16 h-16 rounded-2xl bg-primary-container flex items-center justify-center text-on-primary-container">
          <MaterialIcon name="fingerprint" className="w-9 h-9" />
        </div>

        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-2xs font-bold bg-surface-variant text-on-surface border border-outline-variant">
            <MaterialIcon name="lock" className="w-3.5 h-3.5" />
            <span>{user.role.replace('_', ' ').toUpperCase()} LOCKED</span>
          </span>
          <h2 className="text-xl font-bold text-on-surface pt-1">Biometric Lock Required</h2>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            Signed in as <strong className="text-on-surface">{user.fullName}</strong>. For society
            financial safety, fingerprint or Android device screen lock cannot be disabled or skipped.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl p-3 bg-error-container text-left text-xs font-medium text-[var(--md-sys-color-on-error-container)] flex items-start gap-2">
            <MaterialIcon name="warning" className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void triggerLockPrompt()}
            className="tactile-cta w-full rounded-2xl py-3.5 px-5 font-bold text-sm flex items-center justify-center gap-2 touch-target"
          >
            <MaterialIcon name="fingerprint" className="w-5 h-5" />
            <span>{busy ? 'Waiting for Fingerprint...' : 'Unlock with Fingerprint'}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full py-2.5 rounded-2xl text-xs font-semibold text-on-surface-variant hover:text-error transition-colors flex items-center justify-center gap-1.5"
          >
            <MaterialIcon name="logout" className="w-4 h-4" />
            <span>Sign Out & Switch Account</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}

/**
 * Scroll-locked modal for reading Privacy Policy & Terms and Conditions.
 */
export function LegalDocumentModal({
  doc,
  onClose,
}: {
  readonly doc: LegalDocument | null;
  readonly onClose: () => void;
}) {
  useBodyScrollLock(Boolean(doc));

  return (
    <AnimatePresence>
      {doc && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 28 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[86vh] rounded-t-3xl sm:rounded-3xl bg-surface border border-outline-variant flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant">
              <div>
                <h3 className="text-lg font-bold text-on-surface">{doc.title}</h3>
                <p className="text-2xs text-on-surface-variant">
                  Version {doc.version} - Updated {doc.lastUpdated}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="touch-target flex items-center justify-center rounded-xl text-on-surface hover:bg-surface-variant"
                aria-label="Close legal document"
              >
                <MaterialIcon name="close" className="w-5 h-5" />
              </button>
            </div>
            <div
              className="p-5 overflow-y-auto modal-scroll-region space-y-4 text-xs leading-relaxed text-on-surface-variant"
              data-lenis-prevent
            >
              <div className="p-3.5 rounded-2xl bg-surface-variant border border-outline-variant text-on-surface font-medium">
                {doc.summary}
              </div>
              {doc.sections.map((sec) => (
                <section key={sec.heading} className="space-y-1">
                  <h4 className="text-sm font-bold text-on-surface">{sec.heading}</h4>
                  <p>{sec.content}</p>
                </section>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/**
 * First-login Legal Consent + Mandatory Android Notification Permission Gate.
 */
export function LegalConsentOnboardingModal({
  user,
  onComplete,
}: {
  readonly user: AuthUser;
  readonly onComplete: (notifGranted: boolean) => Promise<void>;
}) {
  const [notifGranted, setNotifGranted] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [activeDoc, setActiveDoc] = useState<LegalDocument | null>(null);
  const [saving, setSaving] = useState(false);

  useBodyScrollLock(true);

  useEffect(() => {
    checkNotificationPermissionNative().then(setNotifGranted);
  }, []);

  const handleEnableNotif = async () => {
    const ok = await requestNotificationPermissionNative();
    if (!ok) {
      await openAppNotificationSettingsNative();
      const refreshed = await checkNotificationPermissionNative();
      setNotifGranted(refreshed);
      return;
    }
    setNotifGranted(ok);
  };

  const handleContinue = async () => {
    if (!agreedTerms || !notifGranted) return;
    setSaving(true);
    try {
      await onComplete(notifGranted);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md max-h-[88vh] overflow-y-auto modal-scroll-region rounded-3xl bg-surface border border-outline-variant p-6 space-y-5 shadow-2xl"
        data-lenis-prevent
      >
        <div className="space-y-1">
          <p className="text-2xs font-bold uppercase tracking-wider text-on-surface-variant">
            Account Setup
          </p>
          <h2 className="text-xl font-bold text-on-surface">
            Permissions & Society Terms
          </h2>
          <p className="text-xs text-on-surface-variant">
            Welcome {user.fullName}. Notifications and society terms are required for Shreeji Complex alerts.
          </p>
        </div>

        <div className="space-y-3">
          <div className="rounded-2xl p-4 bg-surface-variant border border-outline-variant space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-on-surface">Android Notifications (Mandatory)</p>
                <p className="text-xs text-on-surface-variant">
                  Required for payment approvals, rate updates, shared reports, and complaint alerts.
                </p>
              </div>
              {notifGranted && <MaterialIcon name="check" className="w-5 h-5 text-success flex-shrink-0" />}
            </div>

            {!notifGranted ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleEnableNotif()}
                  className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-bold"
                >
                  Allow Notifications
                </button>
                <button
                  type="button"
                  onClick={() => void checkNotificationPermissionNative().then(setNotifGranted)}
                  className="px-3 py-2.5 rounded-xl border border-outline text-xs font-semibold text-on-surface"
                >
                  Recheck
                </button>
              </div>
            ) : (
              <p className="text-2xs font-semibold text-success">
                Notifications active on this device
              </p>
            )}
          </div>

          <div className="rounded-2xl p-4 bg-surface-variant border border-outline-variant space-y-2.5">
            <div className="flex items-center gap-3 text-xs font-bold text-on-surface">
              <button
                type="button"
                onClick={() => setActiveDoc(PRIVACY_POLICY)}
                className="underline underline-offset-4"
              >
                Read Privacy Policy
              </button>
              <span className="text-on-surface-variant">/</span>
              <button
                type="button"
                onClick={() => setActiveDoc(TERMS_OF_SERVICE)}
                className="underline underline-offset-4"
              >
                Read Terms & Conditions
              </button>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={agreedTerms}
                onChange={(e) => setAgreedTerms(e.target.checked)}
                className="mt-0.5 rounded border-outline w-4 h-4 accent-black dark:accent-white"
              />
              <span className="text-xs text-on-surface leading-snug">
                I agree to the Privacy Policy and Terms & Conditions of Solvance.
              </span>
            </label>
          </div>
        </div>

        <button
          type="button"
          disabled={!agreedTerms || !notifGranted || saving}
          onClick={() => void handleContinue()}
          className="tactile-cta w-full rounded-2xl py-3.5 font-bold text-sm disabled:opacity-40"
        >
          {saving ? 'Saving Consent...' : 'Accept & Enter Portal'}
        </button>
      </motion.div>
      <LegalDocumentModal doc={activeDoc} onClose={() => setActiveDoc(null)} />
    </div>
  );
}

/**
 * In-App Offline PDF Viewer Modal using Android PdfRenderer or Browser Blob Preview
 * with background scroll locked strictly inside the preview container.
 */
export function PdfInAppPreviewModal({
  report,
  onClose,
}: {
  readonly report: { title: string; fileName: string; base64Pdf: string } | null;
  readonly onClose: () => void;
}) {
  const [pages, setPages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useBodyScrollLock(Boolean(report));

  useEffect(() => {
    if (!report) {
      setPages([]);
      setBlobUrl(null);
      setStatusMsg(null);
      return;
    }

    let createdUrl: string | null = null;
    setLoading(true);
    renderPdfPreviewPages(report.base64Pdf)
      .then((rendered) => {
        if (rendered.length > 0) {
          setPages(rendered);
        } else {
          const clean = report.base64Pdf.includes('base64,')
            ? report.base64Pdf.split('base64,')[1]
            : report.base64Pdf;
          const bin = atob(clean);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          createdUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
          setBlobUrl(createdUrl);
        }
      })
      .finally(() => setLoading(false));

    return () => {
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [report]);

  if (!report) return null;

  const handleSave = async (share: boolean) => {
    const res = await saveOrSharePdfNative(report.base64Pdf, report.fileName, share);
    if (res.saved) {
      setStatusMsg(`Saved to ${res.location}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 pt-safe pb-safe">
      <div className="flex items-center justify-between px-4 py-3 bg-surface border-b border-outline-variant">
        <div className="min-w-0 pr-3">
          <h3 className="text-sm font-bold text-on-surface truncate">{report.title}</h3>
          <p className="text-2xs text-on-surface-variant truncate">{report.fileName}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleSave(false)}
            className="touch-target px-3 rounded-xl bg-primary text-on-primary text-xs font-bold flex items-center gap-1"
          >
            <MaterialIcon name="download" className="w-4 h-4" />
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave(true)}
            className="touch-target px-3 rounded-xl bg-surface-variant border border-outline-variant text-on-surface text-xs font-bold flex items-center gap-1"
            aria-label="Share PDF"
          >
            <MaterialIcon name="share" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="touch-target flex items-center justify-center rounded-xl text-on-surface"
            aria-label="Close preview"
          >
            <MaterialIcon name="close" className="w-5 h-5" />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2 bg-surface-variant text-success text-xs font-semibold border-b border-outline-variant">
          {statusMsg}
        </div>
      )}

      <div
        className="flex-1 overflow-y-auto modal-scroll-region p-4 space-y-4"
        data-lenis-prevent
      >
        {loading && (
          <div className="space-y-3">
            <div className="h-72 rounded-2xl bg-surface animate-pulse" />
            <div className="h-72 rounded-2xl bg-surface animate-pulse" />
          </div>
        )}
        {!loading &&
          pages.map((src, idx) => (
            <div key={idx} className="rounded-xl overflow-hidden border border-outline-variant bg-white">
              <img src={src} alt={`Report page ${idx + 1}`} className="w-full h-auto block" />
            </div>
          ))}
        {!loading && pages.length === 0 && blobUrl && (
          <iframe
            title={report.title}
            src={blobUrl}
            className="w-full h-[78vh] rounded-xl bg-white border border-outline-variant"
          />
        )}
        {!loading && pages.length === 0 && !blobUrl && (
          <div className="tactile-card rounded-2xl p-6 text-center space-y-2">
            <p className="text-sm font-bold text-on-surface">Preview not supported in this browser</p>
            <p className="text-xs text-on-surface-variant">Tap Save above to download the PDF.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * UPI App Chooser + Return Transaction Logger Sheet.
 * Enables Android FLAG_SECURE strictly while this payment sheet is active,
 * disabling FLAG_SECURE immediately when closed.
 */
export function UpiAppPickerSheet({
  open,
  amount,
  flatNumber,
  months,
  onStartLaunch,
  onCompleteAttempt,
  onClose,
}: {
  readonly open: boolean;
  readonly amount: number;
  readonly flatNumber: string;
  readonly months: string[];
  readonly onStartLaunch: (pkg?: string, appName?: string) => Promise<{ txnRef: string; upiUri: string }>;
  readonly onCompleteAttempt: (payload: {
    txnRef: string;
    status: 'PENDING_VERIFICATION' | 'FAILED' | 'CANCELLED';
    utrNumber?: string;
    failureReason?: string;
    upiAppName?: string;
  }) => Promise<void>;
  readonly onClose: () => void;
}) {
  const [apps, setApps] = useState<InstalledUpiApp[]>([]);
  const [step, setStep] = useState<'pick' | 'confirm'>('pick');
  const [activeTxnRef, setActiveTxnRef] = useState('');
  const [selectedAppName, setSelectedAppName] = useState('UPI App');
  const [utrInput, setUtrInput] = useState('');
  const [outcome, setOutcome] = useState<'PENDING_VERIFICATION' | 'FAILED' | 'CANCELLED'>('PENDING_VERIFICATION');
  const [failureNote, setFailureNote] = useState('');
  const [busy, setBusy] = useState(false);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;

    setStep('pick');
    setUtrInput('');
    setFailureNote('');
    void setScreenSecureFlag(true);
    getInstalledUpiApps().then(setApps);

    return () => {
      void setScreenSecureFlag(false);
    };
  }, [open]);

  if (!open) return null;

  const handleLaunch = async (pkg?: string, appName = 'System UPI Chooser') => {
    setBusy(true);
    setSelectedAppName(appName);
    try {
      const { txnRef, upiUri } = await onStartLaunch(pkg, appName);
      setActiveTxnRef(txnRef);
      const result = await launchUpiPaymentIntent(upiUri, pkg, appName);
      if (result.txnId || result.approvalRefNo) {
        setUtrInput(result.approvalRefNo || result.txnId || '');
      }
      setOutcome(result.status);
      if (result.status === 'FAILED') {
        setFailureNote(result.error || 'Payment declined or cancelled inside UPI app');
      }
      setStep('confirm');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOutcome = async () => {
    setBusy(true);
    try {
      await onCompleteAttempt({
        txnRef: activeTxnRef,
        status: outcome,
        utrNumber: utrInput.trim() || undefined,
        failureReason: outcome === 'FAILED' ? failureNote.trim() || 'Transaction failed' : undefined,
        upiAppName: selectedAppName,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-surface border border-outline-variant p-5 pb-safe space-y-4 max-h-[86vh] overflow-y-auto modal-scroll-region shadow-2xl"
        data-lenis-prevent
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-on-surface">
              {step === 'pick' ? 'Select UPI App to Pay' : 'Confirm Payment Outcome'}
            </h3>
            <p className="text-xs text-on-surface-variant">
              Flat {flatNumber} ({months.join(', ')}) • Rs. {amount.toFixed(2)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="touch-target flex items-center justify-center">
            <MaterialIcon name="close" className="w-5 h-5 text-on-surface" />
          </button>
        </div>

        <p className="text-2xs font-medium text-on-surface-variant border-l-2 border-on-surface pl-2.5">
          Screen protection is active while completing this payment.
        </p>

        {step === 'pick' ? (
          <div className="space-y-3">
            <p className="text-xs text-on-surface-variant">
              Society bank VPA and locked Rs. {amount} amount are pre-filled automatically inside the UPI app you choose:
            </p>

            {apps.length > 0 ? (
              <div className="grid grid-cols-2 gap-2.5">
                {apps.map((app) => (
                  <button
                    key={app.packageName}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleLaunch(app.packageName, app.appName)}
                    className="tactile-card rounded-2xl p-3 flex items-center gap-2.5 text-left hover:border-on-surface transition-colors"
                  >
                    {app.iconBase64 ? (
                      <img src={app.iconBase64} alt={app.appName} className="w-8 h-8 rounded-xl flex-shrink-0" />
                    ) : (
                      <MaterialIcon name="smartphone" className="w-7 h-7 text-on-surface flex-shrink-0" />
                    )}
                    <span className="text-xs font-bold text-on-surface line-clamp-2">{app.appName}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl p-3 bg-surface-variant border border-outline-variant text-xs text-on-surface-variant">
                Tap below to open your Android system UPI app chooser (GPay, HDFC PayZapp, ICICI iMobile, Navi, PhonePe, Paytm).
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleLaunch(undefined, 'System UPI Chooser')}
              className="tactile-cta w-full rounded-2xl py-3.5 text-sm font-bold"
            >
              {busy ? 'Opening UPI App...' : 'Open Android UPI App Chooser'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl p-3 bg-surface-variant border border-outline-variant text-xs">
              <span className="text-on-surface-variant">Txn Ref:</span>{' '}
              <strong className="font-mono text-on-surface">{activeTxnRef}</strong>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['PENDING_VERIFICATION', 'FAILED', 'CANCELLED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOutcome(st)}
                  className={`py-2.5 px-2 rounded-xl text-2xs font-bold border transition-colors ${
                    outcome === st
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface border-outline-variant text-on-surface-variant'
                  }`}
                >
                  {st === 'PENDING_VERIFICATION' ? 'Paid' : st === 'FAILED' ? 'Failed' : 'Cancelled'}
                </button>
              ))}
            </div>

            {outcome === 'PENDING_VERIFICATION' && (
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  12-Digit UTR / UPI Ref (Optional, speeds up committee approval)
                </label>
                <input
                  type="text"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="e.g. 634012349876"
                  className="w-full rounded-xl text-sm"
                />
              </div>
            )}

            {outcome === 'FAILED' && (
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Failure Reason (Logged in Payment Analytics)
                </label>
                <input
                  type="text"
                  value={failureNote}
                  onChange={(e) => setFailureNote(e.target.value)}
                  placeholder="Bank timeout / insufficient balance"
                  className="w-full rounded-xl text-sm"
                />
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveOutcome()}
              className="tactile-cta w-full rounded-2xl py-3.5 text-sm font-bold"
            >
              {busy ? 'Saving Status...' : 'Save Transaction Status'}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
