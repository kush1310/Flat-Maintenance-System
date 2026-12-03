/**
 * Complaints Desk + Society Notice Board + Settings, Dynamic Font Controls,
 * Legal Disclosures, Failover Backend Config, and Sign-Out Confirmation.
 */

import React, { useEffect, useState } from 'react';
import type {
  AuthUser,
  ComplaintCategory,
  ComplaintItem,
  ComplaintPriority,
  ComplaintStatus,
  DeviceSecurityStatus,
  FlatRecord,
  FontCustomization,
  NoticeItem,
  UpiConfig,
} from '@/types';
import {
  createComplaint,
  getConfiguredServerOrigin,
  getFailoverServerOrigin,
  publishNotice,
  sendSettingsOtp,
  setConfiguredServerOrigin,
  setFailoverServerOrigin,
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
import {
  inspectDeviceSecurity,
  openAppNotificationSettingsNative,
} from '@/services/nativeBridge';
import { LegalDocumentModal } from '@/components/common/BrandAndMotion';
import { CustomSelect, MaterialIcon, UI_COLOR_THEMES, type SelectOption } from '@/components/common/AppleUI';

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
const NOTICE_CATEGORIES: NoticeItem['category'][] = [
  'General',
  'Maintenance',
  'Water',
  'Power',
  'Meeting',
  'Emergency',
];

const CATEGORY_OPTIONS: SelectOption[] = CATEGORIES.map((c) => ({ value: c, label: c }));
const PRIORITY_OPTIONS: SelectOption[] = PRIORITIES.map((p) => ({ value: p, label: p }));
const NOTICE_CAT_OPTIONS: SelectOption[] = NOTICE_CATEGORIES.map((c) => ({ value: c, label: c }));
const QR_MODE_OPTIONS: SelectOption[] = [
  { value: 'DUMMY', label: 'DUMMY QR (Testing)' },
  { value: 'VERIFIED', label: 'VERIFIED BANK QR' },
];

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
    <div className="space-y-3.5 pb-24">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('complaints')}
          className={`py-2.5 rounded-xl text-xs font-bold ${
            tab === 'complaints' ? 'tactile-cta' : 'tactile-card text-on-surface-variant'
          }`}
        >
          Complaints ({complaints.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('notices')}
          className={`py-2.5 rounded-xl text-xs font-bold ${
            tab === 'notices' ? 'tactile-cta' : 'tactile-card text-on-surface-variant'
          }`}
        >
          Notices ({notices.length})
        </button>
      </div>

      {tab === 'complaints' ? (
        <div className="space-y-3.5">
          <form onSubmit={handleSubmitComplaint} className="tactile-card rounded-2xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-on-surface">Raise a Maintenance Complaint</h2>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                disabled={!isPrivileged}
                value={flatNo}
                onChange={(e) => setFlatNo(e.target.value)}
                placeholder="Flat"
                className="rounded-xl text-xs font-bold disabled:opacity-75"
              />
              <CustomSelect
                value={category}
                options={CATEGORY_OPTIONS}
                onChange={(v) => setCategory(v as ComplaintCategory)}
              />
              <CustomSelect
                value={priority}
                options={PRIORITY_OPTIONS}
                onChange={(v) => setPriority(v as ComplaintPriority)}
              />
            </div>

            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short summary (e.g. Basement light flickering)"
              className="w-full rounded-xl text-sm"
            />

            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue clearly for the society committee..."
              className="w-full rounded-xl text-sm"
            />

            <button type="submit" disabled={submitting} className="tactile-cta w-full py-3 rounded-xl text-xs font-bold">
              {submitting ? 'Submitting Ticket...' : 'Submit Complaint'}
            </button>
          </form>

          <div className="space-y-2.5">
            {complaints.map((c) => (
              <article key={c.id} className="tactile-card rounded-2xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-on-surface">{c.title}</h3>
                    <p className="text-[11px] text-on-surface-variant">
                      Flat {c.flat_number} • {c.category} • {c.priority} Priority
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      c.status === 'Resolved' || c.status === 'Closed'
                        ? 'bg-success-container text-success-ink border-[var(--md-sys-color-success)]'
                        : c.status === 'In Progress'
                        ? 'bg-warning-container text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]'
                        : 'bg-error-container text-error-ink border-[var(--md-sys-color-error)]'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant">{c.description}</p>
                {c.resolution_note && (
                  <p className="text-[11px] font-semibold text-success-ink bg-success-container rounded-xl p-2">
                    Update: {c.resolution_note}
                  </p>
                )}
                {isPrivileged && c.status !== 'Resolved' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(c.id, 'In Progress')}
                      className="flex-1 py-2 rounded-xl bg-warning-container text-[var(--md-sys-color-on-warning-container)] text-xs font-bold"
                    >
                      Mark In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(c.id, 'Resolved')}
                      className="flex-1 py-2 rounded-xl bg-success text-white text-xs font-bold"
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
        <div className="space-y-3.5">
          {isPrivileged && (
            <form onSubmit={handlePublishNotice} className="tactile-card rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-bold text-on-surface">Publish Society Notice</h2>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="Notice Title"
                  className="col-span-2 rounded-xl text-sm"
                />
                <CustomSelect
                  value={noticeCategory}
                  options={NOTICE_CAT_OPTIONS}
                  onChange={(v) => setNoticeCategory(v as NoticeItem['category'])}
                />
              </div>
              <textarea
                rows={2}
                required
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder="Write clear announcement for all Shreeji Complex residents..."
                className="w-full rounded-xl text-sm"
              />
              <button type="submit" className="tactile-cta w-full py-3 rounded-xl text-xs font-bold">
                Publish & Notify Residents
              </button>
            </form>
          )}

          {notices.map((n) => (
            <article key={n.id} className="tactile-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-on-surface">{n.title}</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-variant border border-outline-variant text-on-surface">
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
  fontPrefs,
  onUpdateFontPrefs,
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
  readonly fontPrefs: FontCustomization;
  readonly onUpdateFontPrefs: (next: FontCustomization) => void;
  readonly onToggleDark: () => void;
  readonly onReload: () => Promise<void>;
  readonly onLogout: () => void;
  readonly showToast: (msg: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  // Equal administrative access across Admin, Secretary, Treasurer, and Committee Member
  const isPrivileged = user.role !== 'resident';
  const isAdmin = user.role === 'admin';
  const [rateInput, setRateInput] = useState(String(monthlyRate));
  const [vpaInput, setVpaInput] = useState(upiConfig.vpa);
  const [payeeInput, setPayeeInput] = useState(upiConfig.payeeName);
  const [qrModeInput, setQrModeInput] = useState<'DUMMY' | 'VERIFIED'>(upiConfig.qrMode);
  const [settingsOtp, setSettingsOtp] = useState('');

  const [emailFlat, setEmailFlat] = useState('101');
  const [newEmail, setNewEmail] = useState('');

  const [serverOrigin, setServerOrigin] = useState(getConfiguredServerOrigin());
  const [failoverOrigin, setFailoverOrigin] = useState(getFailoverServerOrigin());
  const [secStatus, setSecStatus] = useState<DeviceSecurityStatus | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocument | null>(null);
  const [showFaq, setShowFaq] = useState(false);

  const flatOptions: SelectOption[] = Object.keys(flats)
    .sort((a, b) => Number(a) - Number(b))
    .map((f) => ({ value: f, label: `Flat ${f}` }));

  useEffect(() => {
    setRateInput(String(monthlyRate));
    setVpaInput(upiConfig.vpa);
    setPayeeInput(upiConfig.payeeName);
    setQrModeInput(upiConfig.qrMode);
    if (isAdmin) {
      inspectDeviceSecurity().then(setSecStatus);
    } else {
      setSecStatus(null);
    }
  }, [monthlyRate, upiConfig, isAdmin]);

  const handleRequestOtp = async () => {
    await sendSettingsOtp();
    showToast('Verification OTP sent to your email.', 'info');
  };

  const handleSaveSocietySettings = async () => {
    try {
      await updateSocietySettings({
        otp: settingsOtp.trim(),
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
        flatNumber: emailFlat,
        email: newEmail.trim(),
        action: 'add',
      });
      setNewEmail('');
      await onReload();
      showToast(`Email added for Flat ${emailFlat}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Email update failed.', 'error');
    }
  };

  const handleRemoveFlatEmail = async (emailToRemove: string) => {
    try {
      await updateFlatEmailWithOtp({
        flatNumber: emailFlat,
        email: emailToRemove,
        action: 'remove',
      });
      await onReload();
      showToast(`Email removed from Flat ${emailFlat}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Email removal failed.', 'error');
    }
  };

  const handleSaveServerUrls = () => {
    try {
      setConfiguredServerOrigin(serverOrigin);
      setFailoverServerOrigin(failoverOrigin);
      showToast('Backend API & failover configuration saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid HTTPS URL.', 'error');
    }
  };

  return (
    <div className="space-y-3.5 pb-24">
      {/* Account, Theme & Biometric Posture */}
      <section className="tactile-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-on-surface">{user.fullName}</h2>
            <p className="text-[11px] text-on-surface-variant">
              Role: {user.role.replace('_', ' ').toUpperCase()} • Live Server
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-container text-on-primary-container border border-primary-soft">
            v1.0.5
          </span>
        </div>

        {user.biometricMandatory && (
          <div className="rounded-xl p-3 bg-surface-variant border border-outline-variant text-xs font-medium text-on-surface">
            Compulsory Fingerprint Lock is permanently active for Admin, Secretary, Treasurer, and Committee Member accounts and cannot be disabled.
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <div>
            <span className="text-xs font-bold text-on-surface block">Appearance Theme</span>
            <span className="text-[11px] text-on-surface-variant">
              {darkMode ? 'Pitch-Black OLED Dark Mode' : 'Apple Crisp Light Mode'}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleDark}
            className="tactile-cta px-4 py-2 rounded-xl text-xs font-bold"
          >
            {darkMode ? 'Switch to Light' : 'Switch to Dark'}
          </button>
        </div>
      </section>

      {/* Dynamic Typography & Accessibility Customization */}
      <section className="tactile-card rounded-2xl p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-on-surface">App UI Color Palette (5 Real-Time Themes)</h3>
          <p className="text-[11px] text-on-surface-variant">
            Select a vivid color theme below. Switching applies across every screen with a smooth 3-second blur transition.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {UI_COLOR_THEMES.map((theme) => {
            const active = fontPrefs.uiTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => {
                  if (!active) {
                    onUpdateFontPrefs({ ...fontPrefs, uiTheme: theme.id });
                  }
                }}
                className={`flex items-center gap-3 p-3 rounded-2xl border text-left transition-all ${
                  active
                    ? 'bg-primary-tint border-primary shadow-sm'
                    : 'bg-surface-variant border-outline-variant hover:border-primary'
                }`}
              >
                <span className="w-8 h-8 rounded-xl bg-surface border border-outline-variant flex items-center justify-center flex-shrink-0 shadow-xs">
                  <span
                    className="w-4 h-4 rounded-[4px] rotate-45 shadow-sm ring-1 ring-black/20 dark:ring-white/30"
                    style={{ backgroundColor: theme.swatchHex }}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-on-surface truncate">{theme.name}</p>
                  <p className="text-[10px] text-on-surface-variant truncate">{theme.description}</p>
                </div>
                {active && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary text-on-primary flex-shrink-0">
                    Active
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-outline-variant">
          <h3 className="text-sm font-bold text-on-surface">Typography &amp; Heading Ink</h3>
          <p className="text-[11px] text-on-surface-variant">
            Customize font style, size scale, body weight, and section heading ink color across all pages.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <CustomSelect
            label="Font Family"
            value={fontPrefs.family}
            options={[
              { value: 'apple', label: 'Apple System' },
              { value: 'inter', label: 'Inter Clean' },
              { value: 'plus_jakarta', label: 'Plus Jakarta' },
              { value: 'serif', label: 'Editorial Serif' },
              { value: 'mono', label: 'JetBrains Mono' },
            ]}
            onChange={(family) =>
              onUpdateFontPrefs({ ...fontPrefs, family: family as FontCustomization['family'] })
            }
          />
          <CustomSelect
            label="Font Size"
            value={fontPrefs.scale}
            options={[
              { value: 'compact', label: 'Compact (92%)' },
              { value: 'standard', label: 'Standard (100%)' },
              { value: 'large', label: 'Large (108%)' },
              { value: 'xlarge', label: 'Extra Large (115%)' },
            ]}
            onChange={(scale) =>
              onUpdateFontPrefs({ ...fontPrefs, scale: scale as FontCustomization['scale'] })
            }
          />
          <CustomSelect
            label="Body Weight"
            value={fontPrefs.weight}
            options={[
              { value: '400', label: 'Regular (400)' },
              { value: '500', label: 'Medium (500)' },
              { value: '600', label: 'SemiBold (600)' },
              { value: '700', label: 'Bold (700)' },
            ]}
            onChange={(weight) =>
              onUpdateFontPrefs({ ...fontPrefs, weight: weight as FontCustomization['weight'] })
            }
          />
          <CustomSelect
            label="Heading Ink"
            value={fontPrefs.color}
            options={[
              { value: 'monochrome', label: 'Pure B&W Ink' },
              { value: 'ocean', label: 'Ocean Cyan Ink' },
              { value: 'graphite', label: 'Soft Graphite' },
              { value: 'emerald', label: 'Forest Green' },
              { value: 'amber', label: 'Warm Amber' },
            ]}
            onChange={(color) =>
              onUpdateFontPrefs({ ...fontPrefs, color: color as FontCustomization['color'] })
            }
          />
        </div>
      </section>

      {/* Committee Equal Rights: Maintenance Rate & Society UPI QR */}
      {isPrivileged && (
        <section className="tactile-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-on-surface">Billing & Society Bank UPI QR</h3>
            <button
              type="button"
              onClick={() => void handleRequestOtp()}
              className="text-xs font-bold text-on-surface underline underline-offset-4"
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
                className="w-full rounded-xl text-sm"
              />
            </div>
            <CustomSelect
              label="QR Status"
              value={qrModeInput}
              options={QR_MODE_OPTIONS}
              onChange={(v) => setQrModeInput(v as 'DUMMY' | 'VERIFIED')}
            />
          </div>

          <input
            type="text"
            value={vpaInput}
            onChange={(e) => setVpaInput(e.target.value)}
            placeholder="Society UPI ID (VPA)"
            className="w-full rounded-xl text-sm font-mono"
          />
          <input
            type="text"
            value={payeeInput}
            onChange={(e) => setPayeeInput(e.target.value)}
            placeholder="Society Bank Payee Name"
            className="w-full rounded-xl text-sm"
          />
          <input
            type="text"
            value={settingsOtp}
            onChange={(e) => setSettingsOtp(e.target.value)}
            placeholder="6-digit Verification OTP"
            className="w-full rounded-xl text-sm font-mono"
          />
          <button
            type="button"
            onClick={() => void handleSaveSocietySettings()}
            className="tactile-cta w-full py-3 rounded-xl text-xs font-bold"
          >
            Verify OTP & Save Settings
          </button>
        </section>
      )}

      {/* Flat Owner Email Management (Direct Committee Update, No OTP Required) */}
      {isPrivileged && (
        <section className="tactile-card rounded-2xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-on-surface">Flat Owner Receipt Emails</h3>
            <p className="text-[11px] text-on-surface-variant">
              Add or remove resident receipt emails directly without requiring an OTP verification code.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <CustomSelect
              value={emailFlat}
              options={flatOptions}
              onChange={setEmailFlat}
              searchable
            />
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="New owner email"
              className="col-span-2 rounded-xl text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-on-surface-variant">
              Registered Emails for Flat {emailFlat}:
            </p>
            {(flats[emailFlat]?.emails || []).length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {(flats[emailFlat]?.emails || []).map((em) => (
                  <span
                    key={em}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-variant border border-outline-variant text-[11px] font-medium text-on-surface"
                  >
                    <span>{em}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveFlatEmail(em)}
                      className="text-[10px] font-bold text-error-ink hover:opacity-80 px-1"
                      aria-label={`Remove ${em}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-on-surface-variant">None registered</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleAddFlatEmail()}
            className="tactile-cta w-full py-2.5 rounded-xl text-xs font-bold"
          >
            Add Owner Email
          </button>
        </section>
      )}

      {/* Notifications (All Users) & Technical/Backend Controls (Admin Only) */}
      <section className="tactile-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-on-surface">
            {isAdmin ? 'Notifications & System Telemetry' : 'Society Notifications'}
          </h3>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-success-container text-[var(--md-sys-color-on-success-container)]">
            Required
          </span>
        </div>
        <p className="text-[11px] text-on-surface-variant">
          Notifications remain permanently enabled for real-time society receipts, rate changes, shared reports, and complaint tracking.
        </p>

        {isAdmin && secStatus && (
          <div className="text-[11px] space-y-1 text-on-surface-variant rounded-xl bg-surface-variant p-3 border border-outline-variant">
            <p>Device: <strong className="text-on-surface">{secStatus.manufacturer} {secStatus.model}</strong> (Android {secStatus.androidVersion})</p>
            <p>Screen Lock Enrolled: <strong className="text-on-surface">{secStatus.isDeviceSecure ? 'Yes' : 'Not Set'}</strong></p>
            <p>Root Integrity: <strong className={secStatus.isRooted ? 'text-error-ink' : 'text-success-ink'}>{secStatus.isRooted ? 'Root Artifacts Detected' : 'Verified Clean'}</strong></p>
          </div>
        )}

        <button
          type="button"
          onClick={() => void openAppNotificationSettingsNative()}
          className="w-full py-2.5 px-3 rounded-xl bg-surface-variant border border-outline-variant text-xs font-bold text-on-surface"
        >
          Open Android Notification Settings
        </button>

        {isAdmin && (
          <div className="pt-2 border-t border-outline-variant space-y-2">
            <label className="block text-xs font-bold text-on-surface">
              Backend Primary & Failover API Origins (HTTPS)
            </label>
            <input
              type="url"
              value={serverOrigin}
              onChange={(e) => setServerOrigin(e.target.value)}
              placeholder="Primary: https://shreejicomplexfinance.onrender.com"
              className="w-full rounded-xl text-xs"
            />
            <div className="flex gap-2">
              <input
                type="url"
                value={failoverOrigin}
                onChange={(e) => setFailoverOrigin(e.target.value)}
                placeholder="Failover Mirror HTTPS URL (Optional)"
                className="flex-1 rounded-xl text-xs"
              />
              <button
                type="button"
                onClick={handleSaveServerUrls}
                className="px-4 py-2 rounded-xl tactile-cta text-xs font-bold"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Legal, Help & Contact */}
      <section className="tactile-card rounded-2xl p-4 space-y-2.5">
        <h3 className="text-sm font-bold text-on-surface">Legal, Help & Society Support</h3>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setLegalDoc(PRIVACY_POLICY)}
            className="py-2.5 px-3 rounded-xl bg-surface-variant border border-outline-variant text-xs font-bold text-on-surface"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => setLegalDoc(TERMS_OF_SERVICE)}
            className="py-2.5 px-3 rounded-xl bg-surface-variant border border-outline-variant text-xs font-bold text-on-surface"
          >
            Terms & Conditions
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowFaq((v) => !v)}
          className="w-full py-2.5 px-3 rounded-xl border border-outline text-on-surface text-xs font-bold"
        >
          {showFaq ? 'Hide Easy User Guide' : 'How to Use This App (Quick Guide)'}
        </button>

        {showFaq && (
          <div className="space-y-2 pt-1">
            {LAYMAN_FAQ_ITEMS.map((item) => (
              <div key={item.q} className="rounded-xl p-3 bg-surface-variant border border-outline-variant text-xs space-y-1">
                <p className="font-bold text-on-surface">{item.q}</p>
                <p className="text-[11px] text-on-surface-variant leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl p-3 bg-surface-variant border border-outline-variant text-xs space-y-1">
          <p className="font-bold text-on-surface">Contact Shreeji Complex Helpdesk</p>
          <p className="text-[11px] text-on-surface-variant">+91 9426557314 • Developer: Kush Shah</p>
          <p className="text-[11px] text-on-surface-variant">Email: kushshah.ce@gmail.com</p>
        </div>
      </section>

      <button
        type="button"
        onClick={onLogout}
        className="w-full py-3.5 rounded-2xl bg-error text-white text-sm font-bold shadow-lg hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
      >
        <MaterialIcon name="logout" className="w-4 h-4" />
        <span>Sign Out</span>
      </button>

      <LegalDocumentModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
