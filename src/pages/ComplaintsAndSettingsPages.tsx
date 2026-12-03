/**
 * Complaints Desk + Society Notice Board + Settings, Legal & OEM Reliability Pages
 */

import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Building2,
  CheckCircle2,
  FileText,
  HelpCircle,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessageSquareWarning,
  Phone,
  Server,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type {
  AuthUser,
  ComplaintCategory,
  ComplaintItem,
  ComplaintPriority,
  ComplaintStatus,
  DeviceSecurityStatus,
  FlatRecord,
  NoticeItem,
  UpiConfig,
} from '@/types';
import {
  createComplaint,
  getActiveAppMode,
  getConfiguredServerOrigin,
  publishNotice,
  sendSettingsOtp,
  setConfiguredServerOrigin,
  updateComplaintStatus,
  updateFlatEmailWithOtp,
  updateSocietySettings,
} from '@/services/api';
import {
  LAYMAN_FAQ_ITEMS,
  PRIVACY_POLICY,
  TERMS_OF_SERVICE,
  type LegalDocument,
} from '@/data/legalContent';
import { inspectDeviceSecurity, openOemAutostartSettings } from '@/services/nativeBridge';
import { LegalDocumentModal } from '@/components/common/BrandAndMotion';

const CATEGORIES: ComplaintCategory[] = [
  'Water',
  'Lift',
  'Electrical',
  'Plumbing',
  'Cleanliness',
  'Security',
  'Maintenance',
  'Other',
];

const PRIORITIES: ComplaintPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

export function ComplaintsPage({
  user,
  complaints,
  notices,
  onReload,
  showToast,
}: {
  readonly user: AuthUser;
  readonly complaints: ComplaintItem[];
  readonly notices: NoticeItem[];
  readonly onReload: () => Promise<void>;
  readonly showToast: (msg: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const isPrivileged = user.role !== 'resident';
  const [tab, setTab] = useState<'complaints' | 'notices'>('complaints');

  const [flatNo, setFlatNo] = useState(user.flatNumber || '101');
  const [category, setCategory] = useState<ComplaintCategory>('Water');
  const [priority, setPriority] = useState<ComplaintPriority>('Medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeCategory, setNoticeCategory] = useState<NoticeItem['category']>('General');

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || description.trim().length < 5) {
      showToast('Please enter a brief title and description.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await createComplaint({
        flatNumber: flatNo,
        category,
        priority,
        title: title.trim(),
        description: description.trim(),
        actor: user,
      });
      setTitle('');
      setDescription('');
      await onReload();
      showToast('Complaint submitted and committee notified.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: number, status: ComplaintStatus) => {
    const note = status === 'Resolved' ? 'Resolved by Society Committee' : 'Under inspection';
    await updateComplaintStatus(id, status, note);
    await onReload();
    showToast(`Complaint marked ${status}`, 'info');
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (noticeTitle.trim().length < 3 || noticeBody.trim().length < 5) return;
    await publishNotice({
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      category: noticeCategory,
      pinned: true,
    });
    setNoticeTitle('');
    setNoticeBody('');
    await onReload();
    showToast('Notice published to all society members.', 'success');
  };

  return (
    <div className="space-y-4 pb-28">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('complaints')}
          className={`flex-1 py-2.5 rounded-2xl text-xs font-extrabold ${
            tab === 'complaints' ? 'tactile-cta' : 'tactile-card text-on-surface-variant'
          }`}
        >
          Complaints ({complaints.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('notices')}
          className={`flex-1 py-2.5 rounded-2xl text-xs font-extrabold ${
            tab === 'notices' ? 'tactile-cta' : 'tactile-card text-on-surface-variant'
          }`}
        >
          Notices ({notices.length})
        </button>
      </div>

      {tab === 'complaints' ? (
        <div className="space-y-4">
          <form onSubmit={handleSubmitComplaint} className="tactile-card rounded-3xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquareWarning className="w-5 h-5 text-primary" />
              <h2 className="text-sm font-extrabold text-on-surface">Raise a Maintenance Complaint</h2>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                disabled={!isPrivileged}
                value={flatNo}
                onChange={(e) => setFlatNo(e.target.value)}
                placeholder="Flat"
                className="rounded-xl border-outline bg-surface text-xs font-bold disabled:opacity-75"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="rounded-xl border-outline bg-surface text-xs font-semibold"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                className="rounded-xl border-outline bg-surface text-xs font-semibold"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short summary (e.g. Basement light flickering)"
              className="w-full rounded-xl border-outline bg-surface text-sm"
            />

            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue clearly for the society team..."
              className="w-full rounded-xl border-outline bg-surface text-sm"
            />

            <button type="submit" disabled={submitting} className="tactile-cta w-full py-3 rounded-2xl text-xs font-extrabold">
              {submitting ? 'Submitting Ticket...' : 'Submit Complaint'}
            </button>
          </form>

          <div className="space-y-2.5">
            {complaints.map((c) => (
              <article key={c.id} className="tactile-card rounded-2xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-on-surface">{c.title}</h3>
                    <p className="text-2xs text-on-surface-variant">
                      Flat {c.flat_number} • {c.category} • {c.priority} Priority
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-container text-on-primary-container">
                    {c.status}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant">{c.description}</p>
                {c.resolution_note && (
                  <p className="text-2xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 rounded-xl p-2">
                    Update: {c.resolution_note}
                  </p>
                )}
                {isPrivileged && c.status !== 'Resolved' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(c.id, 'In Progress')}
                      className="flex-1 py-2 rounded-xl bg-amber-500/15 text-amber-700 text-2xs font-bold"
                    >
                      Mark In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(c.id, 'Resolved')}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-2xs font-bold"
                    >
                      Resolve
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {isPrivileged && (
            <form onSubmit={handlePublishNotice} className="tactile-card rounded-3xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-primary" />
                <h2 className="text-sm font-extrabold text-on-surface">Publish Society Notice</h2>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="Notice Title"
                  className="col-span-2 rounded-xl border-outline bg-surface text-sm"
                />
                <select
                  value={noticeCategory}
                  onChange={(e) => setNoticeCategory(e.target.value as NoticeItem['category'])}
                  className="rounded-xl border-outline bg-surface text-xs font-semibold"
                >
                  {(['General', 'Maintenance', 'Water', 'Power', 'Meeting', 'Emergency'] as const).map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                required
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder="Write clear announcement for all Shreeji Complex residents..."
                className="w-full rounded-xl border-outline bg-surface text-sm"
              />
              <button type="submit" className="tactile-cta w-full py-3 rounded-2xl text-xs font-extrabold">
                Publish & Notify Residents
              </button>
            </form>
          )}

          {notices.map((n) => (
            <article key={n.id} className="tactile-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-on-surface">{n.title}</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-container text-on-primary-container">
                  {n.category}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant leading-relaxed">{n.body}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function SettingsPage({
  user,
  flats,
  upiConfig,
  monthlyRate,
  darkMode,
  onToggleDark,
  onReload,
  onLogout,
  showToast,
}: {
  readonly user: AuthUser;
  readonly flats: Record<string, FlatRecord>;
  readonly upiConfig: UpiConfig;
  readonly monthlyRate: number;
  readonly darkMode: boolean;
  readonly onToggleDark: () => void;
  readonly onReload: () => Promise<void>;
  readonly onLogout: () => void;
  readonly showToast: (msg: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const isCommitteeLead = user.role === 'secretary' || user.role === 'treasurer';
  const [rateInput, setRateInput] = useState(String(monthlyRate));
  const [vpaInput, setVpaInput] = useState(upiConfig.vpa);
  const [payeeInput, setPayeeInput] = useState(upiConfig.payeeName);
  const [qrModeInput, setQrModeInput] = useState<'DUMMY' | 'VERIFIED'>(upiConfig.qrMode);
  const [settingsOtp, setSettingsOtp] = useState('');

  const [emailFlat, setEmailFlat] = useState('101');
  const [newEmail, setNewEmail] = useState('');
  const [emailOtp, setEmailOtp] = useState('');

  const [serverOrigin, setServerOrigin] = useState(getConfiguredServerOrigin());
  const [secStatus, setSecStatus] = useState<DeviceSecurityStatus | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocument | null>(null);
  const [showFaq, setShowFaq] = useState(false);

  useEffect(() => {
    setRateInput(String(monthlyRate));
    setVpaInput(upiConfig.vpa);
    setPayeeInput(upiConfig.payeeName);
    setQrModeInput(upiConfig.qrMode);
    inspectDeviceSecurity().then(setSecStatus);
  }, [monthlyRate, upiConfig]);

  const handleRequestOtp = async () => {
    await sendSettingsOtp();
    showToast(
      getActiveAppMode() === 'sandbox'
        ? 'Offline Preview: enter 123456 as test OTP.'
        : 'Verification OTP sent to your email.',
      'info'
    );
  };

  const handleSaveSocietySettings = async () => {
    try {
      await updateSocietySettings({
        otp: settingsOtp.trim() || '123456',
        maintenanceAmount: Number(rateInput),
        upiVpa: vpaInput.trim(),
        upiPayeeName: payeeInput.trim(),
        upiQrMode: qrModeInput,
        upiQrNote:
          qrModeInput === 'VERIFIED'
            ? 'Official Society Bank QR verified by committee'
            : 'Dummy Society QR active for testing.',
      });
      setSettingsOtp('');
      await onReload();
      showToast('Society rate & UPI settings updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Settings update failed.', 'error');
    }
  };

  const handleAddFlatEmail = async () => {
    try {
      await updateFlatEmailWithOtp({
        otp: emailOtp.trim() || '123456',
        flatNumber: emailFlat,
        email: newEmail.trim(),
        action: 'add',
      });
      setNewEmail('');
      setEmailOtp('');
      await onReload();
      showToast(`Email added for Flat ${emailFlat}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Email update failed.', 'error');
    }
  };

  const handleSaveServerUrl = () => {
    try {
      setConfiguredServerOrigin(serverOrigin);
      showToast('HTTPS backend endpoint updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid HTTPS URL.', 'error');
    }
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Account & Mandatory Biometric Posture */}
      <section className="tactile-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-on-surface">{user.fullName}</h2>
            <p className="text-2xs text-on-surface-variant">
              Role: {user.role.replace('_', ' ').toUpperCase()} • {getActiveAppMode() === 'sandbox' ? 'Offline Preview Mode' : 'Live Server'}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-primary-container text-on-primary-container">
            v1.0.0
          </span>
        </div>

        {user.biometricMandatory && (
          <div className="rounded-2xl p-3 bg-primary-container/60 text-on-primary-container text-xs font-semibold flex items-start gap-2">
            <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>
              Compulsory Fingerprint Lock is permanently active for Committee / Treasurer / Secretary accounts and cannot be disabled from Settings.
            </span>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-bold text-on-surface">Appearance Mode</span>
          <button
            type="button"
            onClick={onToggleDark}
            className="px-3.5 py-2 rounded-xl bg-surface-variant text-xs font-bold text-on-surface"
          >
            {darkMode ? 'Dark Mode On' : 'Light Mode On'}
          </button>
        </div>
      </section>

      {/* Committee Only: Maintenance Rate & Society UPI QR Config */}
      {isCommitteeLead && (
        <section className="tactile-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-on-surface">Billing & Society Bank UPI QR</h3>
            <button
              type="button"
              onClick={() => void handleRequestOtp()}
              className="text-xs font-bold text-primary underline"
            >
              Send OTP
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-on-surface-variant mb-1">Monthly Rate (Rs.)</label>
              <input
                type="number"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                className="w-full rounded-xl border-outline bg-surface text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-on-surface-variant mb-1">QR Status</label>
              <select
                value={qrModeInput}
                onChange={(e) => setQrModeInput(e.target.value as 'DUMMY' | 'VERIFIED')}
                className="w-full rounded-xl border-outline bg-surface text-sm"
              >
                <option value="DUMMY">DUMMY QR</option>
                <option value="VERIFIED">VERIFIED BANK QR</option>
              </select>
            </div>
          </div>

          <input
            type="text"
            value={vpaInput}
            onChange={(e) => setVpaInput(e.target.value)}
            placeholder="Society UPI ID (VPA)"
            className="w-full rounded-xl border-outline bg-surface text-sm font-mono"
          />
          <input
            type="text"
            value={payeeInput}
            onChange={(e) => setPayeeInput(e.target.value)}
            placeholder="Society Bank Payee Name"
            className="w-full rounded-xl border-outline bg-surface text-sm"
          />
          <input
            type="text"
            value={settingsOtp}
            onChange={(e) => setSettingsOtp(e.target.value)}
            placeholder="6-digit Verification OTP"
            className="w-full rounded-xl border-outline bg-surface text-sm font-mono"
          />
          <button type="button" onClick={() => void handleSaveSocietySettings()} className="tactile-cta w-full py-3 rounded-2xl text-xs font-extrabold">
            Verify OTP & Save Settings
          </button>
        </section>
      )}

      {/* Flat Owner Email Management (Committee Lead) */}
      {isCommitteeLead && (
        <section className="tactile-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-extrabold text-on-surface">Flat Owner Receipt Emails</h3>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={emailFlat}
              onChange={(e) => setEmailFlat(e.target.value)}
              className="rounded-xl border-outline bg-surface text-xs font-bold"
            >
              {Object.keys(flats)
                .sort()
                .map((f) => (
                  <option key={f} value={f}>Flat {f}</option>
                ))}
            </select>
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="New owner email"
              className="col-span-2 rounded-xl border-outline bg-surface text-xs"
            />
          </div>
          <p className="text-2xs text-on-surface-variant">
            Current: {(flats[emailFlat]?.emails || []).join(', ') || 'None'}
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={emailOtp}
              onChange={(e) => setEmailOtp(e.target.value)}
              placeholder="OTP"
              className="w-28 rounded-xl border-outline bg-surface text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => void handleAddFlatEmail()}
              className="flex-1 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold"
            >
              Add Owner Email
            </button>
          </div>
        </section>
      )}

      {/* Multi-OEM Battery & Notification Reliability + Device Security */}
      <section className="tactile-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-extrabold text-on-surface">Android Compatibility & Security Posture</h3>
        </div>
        {secStatus && (
          <div className="text-2xs space-y-1 text-on-surface-variant">
            <p>Device: <strong className="text-on-surface">{secStatus.manufacturer} {secStatus.model}</strong> (Android {secStatus.androidVersion})</p>
            <p>Screen Lock Enrolled: <strong className="text-on-surface">{secStatus.isDeviceSecure ? 'Yes' : 'Not Set'}</strong></p>
            <p>Root Integrity: <strong className={secStatus.isRooted ? 'text-error' : 'text-emerald-600'}>{secStatus.isRooted ? 'Root Artifacts Detected' : 'Verified Clean'}</strong></p>
          </div>
        )}
        <button
          type="button"
          onClick={() => void openOemAutostartSettings()}
          className="w-full py-2.5 px-3 rounded-xl bg-surface-variant text-xs font-bold text-on-surface flex items-center justify-center gap-1.5"
        >
          <BatteryCharging className="w-4 h-4 text-primary" />
          <span>Open Samsung / Redmi / Vivo / Oppo Autostart Settings</span>
        </button>

        <div className="pt-2 border-t border-outline-variant space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-bold text-on-surface">
            <Server className="w-4 h-4 text-primary" /> Backend API Origin (HTTPS)
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={serverOrigin}
              onChange={(e) => setServerOrigin(e.target.value)}
              placeholder="https://shreejicomplexfinance.onrender.com"
              className="flex-1 rounded-xl border-outline bg-surface text-xs"
            />
            <button
              type="button"
              onClick={handleSaveServerUrl}
              className="px-3 py-2 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold"
            >
              Save
            </button>
          </div>
        </div>
      </section>

      {/* Legal Documents, Layman Guide & Contact Us */}
      <section className="tactile-card rounded-3xl p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-extrabold text-on-surface">Legal, Help & Society Support</h3>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setLegalDoc(PRIVACY_POLICY)}
            className="py-2.5 px-3 rounded-xl bg-surface-variant text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <FileText className="w-4 h-4 text-primary" /> Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => setLegalDoc(TERMS_OF_SERVICE)}
            className="py-2.5 px-3 rounded-xl bg-surface-variant text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4 text-primary" /> Terms & Rules
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowFaq((v) => !v)}
          className="w-full py-2.5 px-3 rounded-xl bg-primary-container/50 text-on-primary-container text-xs font-bold flex items-center justify-center gap-1.5"
        >
          <HelpCircle className="w-4 h-4" />
          <span>{showFaq ? 'Hide Easy User Guide' : 'How to Use This App (Simple Guide)'}</span>
        </button>

        {showFaq && (
          <div className="space-y-2 pt-1">
            {LAYMAN_FAQ_ITEMS.map((item) => (
              <div key={item.q} className="rounded-2xl p-3 bg-surface-variant text-xs space-y-1">
                <p className="font-bold text-on-surface">{item.q}</p>
                <p className="text-2xs text-on-surface-variant leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-2xl p-3 bg-surface-variant text-xs space-y-1">
          <p className="font-extrabold text-on-surface flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-primary" /> Contact Shreeji Complex Helpdesk
          </p>
          <p className="text-2xs text-on-surface-variant flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5" /> +91 9426557314 • Developer: Kush Shah
          </p>
          <p className="text-2xs text-on-surface-variant">Email: kushshah.ce@gmail.com</p>
        </div>
      </section>

      <button
        type="button"
        onClick={onLogout}
        className="w-full py-3.5 rounded-2xl bg-error text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg"
      >
        <LogOut className="w-4 h-4" /> Sign Out
      </button>

      <LegalDocumentModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
