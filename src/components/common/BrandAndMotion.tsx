/**
 * Core Brand, Security Veil, Legal Onboarding, UPI Chooser, and In-App PDF Viewer
 * Styled in Cyan Modernity (#0891b2 / #0d9488) + Material 3 Expressive Glassmorphism
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Fingerprint,
  Lock,
  LogOut,
  Share2,
  ShieldCheck,
  Smartphone,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { AuthUser, InstalledUpiApp } from '@/types';
import { PRIVACY_POLICY, TERMS_OF_SERVICE, type LegalDocument } from '@/data/legalContent';
import {
  authenticateWithBiometric,
  checkNotificationPermissionNative,
  getInstalledUpiApps,
  launchUpiPaymentIntent,
  openOemAutostartSettings,
  renderPdfPreviewPages,
  requestNotificationPermissionNative,
  saveOrSharePdfNative,
} from '@/services/nativeBridge';

export function ShreejiLogo({ size = 34 }: { readonly size?: number }) {
  return (
    <div
      className="rounded-2xl cyan-hero-gradient flex items-center justify-center shadow-lg flex-shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        width={Math.round(size * 0.58)}
        height={Math.round(size * 0.58)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <motion.path
          d="M12 2L2 9l3 2 7-4.5L19 11l3-2-10-7z"
          initial={{ pathLength: 0, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        />
        <motion.path
          d="M6 19V10.5M12 19V9M18 19V10.5M3 20h18"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.75, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
    </div>
  );
}

export function AppBrand({
  subtitle = 'Society Finance & Resident Portal',
  size = 'md',
}: {
  readonly subtitle?: string;
  readonly size?: 'md' | 'lg';
}) {
  return (
    <div className="flex flex-col items-center text-center gap-1.5">
      <div className="flex items-center gap-2.5">
        <ShreejiLogo size={size === 'lg' ? 42 : 32} />
        <span
          className={`font-extrabold tracking-tight text-on-surface ${
            size === 'lg' ? 'text-2xl' : 'text-lg'
          }`}
        >
          Shreeji Complex
        </span>
      </div>
      {subtitle && (
        <p className="text-xs font-medium text-on-surface-variant">{subtitle}</p>
      )}
    </div>
  );
}

/**
 * Mandatory Non-Cancellable Backdrop Blur Biometric Lock Gate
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

  const triggerLockPrompt = async () => {
    setBusy(true);
    setErrorMsg(null);
    const result = await authenticateWithBiometric(
      'Committee Security Gate',
      `Mandatory fingerprint / device lock required for ${user.role.replace('_', ' ').toUpperCase()}`
    );
    setBusy(false);

    if (result.success) {
      sessionStorage.setItem('shreeji_biometric_verified', user.username);
      onUnlocked();
      return;
    }
    setErrorMsg(
      result.error || 'Fingerprint verification is compulsory for committee roles and cannot be skipped.'
    );
  };

  useEffect(() => {
    void triggerLockPrompt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-5"
      style={{
        background: 'rgba(15, 23, 42, 0.46)',
        backdropFilter: 'blur(24px) saturate(150%)',
        WebkitBackdropFilter: 'blur(24px) saturate(150%)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Mandatory Biometric Verification"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="glass-surface-strong w-full max-w-sm rounded-3xl p-6 text-center space-y-5"
      >
        <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-cyan-500/20 animate-pulse-ring" />
          <div className="w-20 h-20 rounded-full cyan-hero-gradient flex items-center justify-center shadow-lg">
            <Fingerprint className="w-10 h-10 text-white" />
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-2xs font-bold bg-primary-container text-on-primary-container">
            <Lock className="w-3 h-3" />
            {user.role.replace('_', ' ').toUpperCase()} ACCESS LOCKED
          </span>
          <h2 className="text-xl font-extrabold text-on-surface pt-1">
            Biometric Lock Required
          </h2>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            Signed in as <strong className="text-on-surface">{user.fullName}</strong>. For society
            financial safety, fingerprint or Android device screen lock cannot be disabled or skipped.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl p-3 bg-error-container text-left text-xs font-medium text-[var(--md-sys-color-on-error-container)] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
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
            <Fingerprint className="w-5 h-5" />
            <span>{busy ? 'Waiting for Fingerprint...' : 'Unlock with Fingerprint'}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full py-3 rounded-2xl text-xs font-semibold text-on-surface-variant hover:text-error transition-colors flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out & Switch Account</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function LegalDocumentModal({
  doc,
  onClose,
}: {
  readonly doc: LegalDocument | null;
  readonly onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {doc && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            className="glass-surface-strong w-full sm:max-w-lg max-h-[88vh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant">
              <div>
                <h3 className="text-lg font-extrabold text-on-surface">{doc.title}</h3>
                <p className="text-2xs text-on-surface-variant">
                  Version {doc.version} — Updated {doc.lastUpdated}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="touch-target flex items-center justify-center rounded-full hover:bg-surface-variant"
                aria-label="Close legal document"
              >
                <X className="w-5 h-5 text-on-surface-variant" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs leading-relaxed text-on-surface-variant">
              <div className="p-3.5 rounded-2xl bg-primary-container/50 text-on-primary-container font-medium">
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
 * First-login Legal Consent + Android Notification Permission Gate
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

  useEffect(() => {
    checkNotificationPermissionNative().then(setNotifGranted);
  }, []);

  const handleEnableNotif = async () => {
    const ok = await requestNotificationPermissionNative();
    setNotifGranted(ok);
  };

  const handleContinue = async () => {
    if (!agreedTerms) return;
    setSaving(true);
    try {
      await onComplete(notifGranted);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-surface-strong w-full max-w-md rounded-3xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl cyan-hero-gradient flex items-center justify-center text-white">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-on-surface">Welcome, {user.fullName}</h2>
            <p className="text-xs text-on-surface-variant">
              Complete quick permissions & policy consent once
            </p>
          </div>
        </div>

        <div className="rounded-2xl p-3.5 bg-surface border border-outline-variant space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-primary" />
              <div>
                <p className="text-xs font-bold text-on-surface">Android Alerts & Receipts</p>
                <p className="text-2xs text-on-surface-variant">
                  Required for payment updates, circulars & complaint alerts
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleEnableNotif()}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                notifGranted
                  ? 'bg-emerald-500/15 text-emerald-600'
                  : 'bg-primary text-on-primary'
              }`}
            >
              {notifGranted ? 'Granted' : 'Allow'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void openOemAutostartSettings()}
            className="w-full text-left text-2xs font-semibold text-primary flex items-center gap-1.5 pt-1"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Samsung / Redmi / Vivo / Oppo / Realme Battery Autostart Tip</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>

        <div className="rounded-2xl p-3.5 bg-surface border border-outline-variant space-y-2 text-xs">
          <p className="text-on-surface-variant leading-relaxed">
            Review how flat details, UPI handoffs, and society reports are protected:
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setActiveDoc(PRIVACY_POLICY)}
              className="text-primary font-bold underline"
            >
              Read Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc(TERMS_OF_SERVICE)}
              className="text-primary font-bold underline"
            >
              Read Terms & Conditions
            </button>
          </div>

          <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
            <input
              type="checkbox"
              checked={agreedTerms}
              onChange={(e) => setAgreedTerms(e.target.checked)}
              className="mt-0.5 rounded text-primary focus:ring-primary"
            />
            <span className="text-xs font-medium text-on-surface">
              I agree to the Privacy Policy and Terms & Conditions of Shreeji Complex Finance.
            </span>
          </label>
        </div>

        <button
          type="button"
          disabled={!agreedTerms || saving}
          onClick={() => void handleContinue()}
          className="tactile-cta w-full rounded-2xl py-3.5 font-bold text-sm disabled:opacity-50"
        >
          {saving ? 'Saving Consent...' : 'Accept & Enter Portal'}
        </button>
      </motion.div>
      <LegalDocumentModal doc={activeDoc} onClose={() => setActiveDoc(null)} />
    </div>
  );
}

/**
 * In-App Offline PDF Viewer Modal using Android PdfRenderer (native) or Blob Object URL (web)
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

  useEffect(() => {
    if (!report) {
      setPages([]);
      setBlobUrl(null);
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
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-md pt-safe pb-safe">
      <div className="flex items-center justify-between px-4 py-3 bg-surface border-b border-outline-variant">
        <div className="min-w-0 pr-3">
          <h3 className="text-sm font-extrabold text-on-surface truncate">{report.title}</h3>
          <p className="text-2xs text-on-surface-variant truncate">{report.fileName}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleSave(false)}
            className="touch-target px-3 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold flex items-center gap-1"
          >
            <Download className="w-4 h-4" />
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave(true)}
            className="touch-target px-3 rounded-xl bg-surface-variant text-on-surface text-xs font-bold flex items-center gap-1"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="touch-target flex items-center justify-center rounded-xl text-on-surface-variant"
            aria-label="Close preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading && (
          <div className="space-y-3">
            <div className="h-72 rounded-2xl shimmer-skeleton" />
            <div className="h-72 rounded-2xl shimmer-skeleton" />
          </div>
        )}
        {!loading &&
          pages.map((src, idx) => (
            <div key={idx} className="rounded-2xl overflow-hidden shadow-lg bg-white">
              <img src={src} alt={`Report page ${idx + 1}`} className="w-full h-auto block" />
            </div>
          ))}
        {!loading && pages.length === 0 && blobUrl && (
          <iframe
            title={report.title}
            src={blobUrl}
            className="w-full h-[78vh] rounded-2xl bg-white border border-outline-variant"
          />
        )}
        {!loading && pages.length === 0 && !blobUrl && (
          <div className="tactile-card rounded-2xl p-6 text-center space-y-2">
            <FileText className="w-10 h-10 text-primary mx-auto" />
            <p className="text-sm font-bold text-on-surface">Preview not supported in this browser</p>
            <p className="text-xs text-on-surface-variant">Tap Save above to download the PDF.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * UPI App Chooser + Return Transaction Logger Sheet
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

  useEffect(() => {
    if (open) {
      setStep('pick');
      setUtrInput('');
      setFailureNote('');
      getInstalledUpiApps().then(setApps);
    }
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm">
      <motion.div
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="glass-surface-strong w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-4 max-h-[88vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-on-surface">
              {step === 'pick' ? 'Select UPI App to Pay' : 'Confirm Payment Outcome'}
            </h3>
            <p className="text-xs text-on-surface-variant">
              Flat {flatNumber} ({months.join(', ')}) • Rs. {amount.toFixed(2)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="touch-target flex items-center justify-center">
            <X className="w-5 h-5 text-on-surface-variant" />
          </button>
        </div>

        {step === 'pick' ? (
          <div className="space-y-2.5">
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
                    className="tactile-card rounded-2xl p-3 flex items-center gap-2.5 text-left hover:border-primary transition-colors"
                  >
                    {app.iconBase64 ? (
                      <img src={app.iconBase64} alt={app.appName} className="w-9 h-9 rounded-xl flex-shrink-0" />
                    ) : (
                      <Smartphone className="w-8 h-8 text-primary flex-shrink-0" />
                    )}
                    <span className="text-xs font-bold text-on-surface line-clamp-2">{app.appName}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl p-3 bg-surface-variant text-xs text-on-surface-variant">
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
            <div className="rounded-2xl p-3 bg-surface border border-outline-variant text-xs">
              <span className="text-on-surface-variant">Txn Ref:</span>{' '}
              <strong className="font-mono text-on-surface">{activeTxnRef}</strong>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['PENDING_VERIFICATION', 'FAILED', 'CANCELLED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOutcome(st)}
                  className={`py-2.5 px-2 rounded-xl text-2xs font-bold border transition-all ${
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
                  12-Digit UTR / UPI Ref (Optional, speeds up Treasurer approval)
                </label>
                <input
                  type="text"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="e.g. 634012349876"
                  className="w-full rounded-xl border-outline bg-surface text-sm text-on-surface"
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
                  className="w-full rounded-xl border-outline bg-surface text-sm text-on-surface"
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
