/**
 * Maintenance & Resident UPI Payment Page
 *
 * - Committee / Treasurer / Secretary:
 *   1. Equal rights across Secretary, Treasurer, and Committee Member roles
 *   2. Exact 6-floor -> 4-flat drill-down & search bar (101-604)
 *   3. Edit flat Owner Name, Contact Phone, Occupancy Status (Owned / Rented / Empty), and Emails (never passwords)
 *   4. Year selector via CustomSelect (zero WebView spinner blank screen) + 12-month grid
 *   5. Record Cash / UPI / Bank Transfer / Cheque + Email Receipt
 *   6. UPI Verification Queue (Approve / Reject) + "Pay My Flat" tab so officers can also pay own flat maintenance
 *
 * - Residents:
 *   1. Own Flat Paid / Pending stats & CustomSelect year switcher
 *   2. Society Bank UPI QR Code + Pay Now Chooser (enforcing active-payment FLAG_SECURE protection)
 *   3. Payment Analytics & transaction log
 */

import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import type {
  AuthUser,
  FlatOccupancy,
  FlatRecord,
  PaymentMode,
  UpiAttemptRecord,
  UpiConfig,
} from '@/types';
import {
  completeUpiAttempt,
  dispatchEmailReceipt,
  initiateUpiAttempt,
  shareReportToSociety,
  submitManualPayment,
  updateFlatDetails,
  verifyUpiAttemptDecision,
} from '@/services/api';
import { buildFlatHistoryPdf, buildPendingMaintenancePdf } from '@/services/pdfGenerator';
import { saveOrSharePdfNative } from '@/services/nativeBridge';
import {
  OFFICIAL_PNB_MC,
  OFFICIAL_PNB_PAYEE,
  OFFICIAL_PNB_QR_PATH,
  OFFICIAL_PNB_QR_VIEWBOX,
  OFFICIAL_PNB_VPA,
} from '@/data/officialPnbQr';
import { UpiAppPickerSheet } from '@/components/common/BrandAndMotion';
import { CustomSelect, type SelectOption } from '@/components/common/AppleUI';

const FLOOR_MAP: Record<string, string[]> = {
  '1st Floor': ['101', '102', '103', '104'],
  '2nd Floor': ['201', '202', '203', '204'],
  '3rd Floor': ['301', '302', '303', '304'],
  '4th Floor': ['401', '402', '403', '404'],
  '5th Floor': ['501', '502', '503', '504'],
  '6th Floor': ['601', '602', '603', '604'],
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YEARS = Array.from({ length: 16 }, (_, i) => 2023 + i);
const YEAR_OPTIONS: SelectOption[] = YEARS.map((y) => ({ value: String(y), label: `Year ${y}` }));
const PAYMENT_MODES: PaymentMode[] = ['Cash', 'UPI', 'Bank Transfer', 'Cheque'];

export function MaintenancePage({
  user,
  flats,
  upiConfig,
  upiAttempts,
  monthlyRate,
  onReload,
  showToast,
}: {
  readonly user: AuthUser;
  readonly flats: Record<string, FlatRecord>;
  readonly upiConfig: UpiConfig;
  readonly upiAttempts: UpiAttemptRecord[];
  readonly monthlyRate: number;
  readonly onReload: () => Promise<void>;
  readonly showToast: (msg: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const isPrivileged = user.role !== 'resident';
  if (isPrivileged) {
    return (
      <CommitteeMaintenanceView
        user={user}
        flats={flats}
        upiConfig={upiConfig}
        upiAttempts={upiAttempts}
        monthlyRate={monthlyRate}
        onReload={onReload}
        showToast={showToast}
      />
    );
  }
  return (
    <ResidentPaymentView
      user={user}
      flats={flats}
      upiConfig={upiConfig}
      upiAttempts={upiAttempts}
      monthlyRate={monthlyRate}
      onReload={onReload}
      showToast={showToast}
    />
  );
}

function CommitteeMaintenanceView({
  user,
  flats,
  upiConfig,
  upiAttempts,
  monthlyRate,
  onReload,
  showToast,
}: {
  readonly user: AuthUser;
  readonly flats: Record<string, FlatRecord>;
  readonly upiConfig: UpiConfig;
  readonly upiAttempts: UpiAttemptRecord[];
  readonly monthlyRate: number;
  readonly onReload: () => Promise<void>;
  readonly showToast: (msg: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const [subTab, setSubTab] = useState<'flats' | 'verify' | 'history' | 'my_flat'>('flats');
  const [selectedFloor, setSelectedFloor] = useState<string | null>(null);
  const [selectedFlatId, setSelectedFlatId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [payDate, setPayDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [payMode, setPayMode] = useState<PaymentMode>('UPI');
  const [remarks, setRemarks] = useState('');
  const [unitAmt, setUnitAmt] = useState<number>(monthlyRate);
  const [busy, setBusy] = useState(false);

  const [editOwnerName, setEditOwnerName] = useState('');
  const [editOwnerPhone, setEditOwnerPhone] = useState('');
  const [editEmailsText, setEditEmailsText] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);

  const [historyQuery, setHistoryQuery] = useState('');

  useEffect(() => {
    setUnitAmt(monthlyRate);
  }, [monthlyRate]);

  const activeFlat = selectedFlatId ? flats[selectedFlatId] : null;
  const pendingUpi = upiAttempts.filter((a) => a.status === 'PENDING_VERIFICATION');

  useEffect(() => {
    if (activeFlat) {
      setEditOwnerName(activeFlat.ownerName || '');
      setEditOwnerPhone(activeFlat.ownerPhone || '');
      setEditEmailsText((activeFlat.emails || []).join(', '));
    }
  }, [activeFlat]);

  const toggleMonth = (m: string) => {
    setSelectedMonths((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  };

  const selectAllUnpaid = () => {
    if (!activeFlat) return;
    const yMap = activeFlat.maintenanceStatus[String(selectedYear)] || {};
    setSelectedMonths(MONTHS.filter((m) => !yMap[m]));
  };

  const handleOccupancyChange = async (flatNumber: string, status: FlatOccupancy) => {
    try {
      await updateFlatDetails(flatNumber, { status });
      await onReload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const handleSaveFlatDetails = async () => {
    if (!activeFlat) return;
    const parsedEmails = editEmailsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s));

    setSavingDetails(true);
    try {
      await updateFlatDetails(activeFlat.name, {
        ownerName: editOwnerName.trim(),
        ownerPhone: editOwnerPhone.trim(),
        emails: parsedEmails,
      });
      await onReload();
      showToast(`Flat ${activeFlat.name} details updated.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save flat details', 'error');
    } finally {
      setSavingDetails(false);
    }
  };

  const handleRecordPayment = async () => {
    if (!activeFlat) return;
    if (selectedMonths.length === 0) {
      showToast('Select at least one unpaid month.', 'warning');
      return;
    }
    const total = Number((selectedMonths.length * unitAmt).toFixed(2));
    setBusy(true);
    try {
      await submitManualPayment({
        flatNumber: activeFlat.name,
        date: payDate,
        year: selectedYear,
        months: selectedMonths,
        amount: total,
        mode: payMode,
        remarks: remarks.trim() || 'N/A',
      });
      if (activeFlat.emails.length > 0) {
        await dispatchEmailReceipt({
          flatNumber: activeFlat.name,
          emails: activeFlat.emails,
          date: payDate,
          months: selectedMonths,
          year: selectedYear,
          amount: total,
          mode: payMode,
          remarks: remarks.trim() || 'N/A',
        }).catch(() => {});
      }
      setSelectedMonths([]);
      setRemarks('');
      await onReload();
      showToast(`Rs. ${total} payment recorded for Flat ${activeFlat.name}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment save failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyDecision = async (id: number, decision: 'approve' | 'reject') => {
    try {
      await verifyUpiAttemptDecision(id, decision);
      await onReload();
      showToast(
        decision === 'approve' ? 'UPI payment approved & receipt queued' : 'UPI payment marked failed',
        decision === 'approve' ? 'success' : 'warning'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification failed', 'error');
    }
  };

  const handleExportPending = async (shareToSociety: boolean) => {
    const pdf = buildPendingMaintenancePdf(flats, selectedYear, monthlyRate);
    await shareReportToSociety({
      title: pdf.title,
      reportType: pdf.reportType,
      periodLabel: pdf.periodLabel,
      fileName: pdf.fileName,
      pdfBase64: pdf.base64,
      summaryJson: pdf.summaryJson,
      audience: shareToSociety ? 'all' : 'committee',
      actor: user,
    });
    if (shareToSociety) {
      await onReload();
      showToast('Pending Maintenance Report shared to Society Reports tab', 'success');
    } else {
      const res = await saveOrSharePdfNative(pdf.base64, pdf.fileName, false);
      await onReload();
      showToast(`Downloaded & synced to Committee Reports (${res.location})`, 'success');
    }
  };

  const handleExportFlat = async (flat: FlatRecord, shareToSociety: boolean) => {
    const pdf = buildFlatHistoryPdf(flat);
    await shareReportToSociety({
      title: pdf.title,
      reportType: pdf.reportType,
      periodLabel: pdf.periodLabel,
      fileName: pdf.fileName,
      pdfBase64: pdf.base64,
      summaryJson: pdf.summaryJson,
      audience: shareToSociety ? 'all' : 'committee',
      actor: user,
    });
    if (shareToSociety) {
      await onReload();
      showToast(`Flat ${flat.name} report shared`, 'success');
    } else {
      const res = await saveOrSharePdfNative(pdf.base64, pdf.fileName, false);
      await onReload();
      showToast(`Saved & synced to Committee Reports (${res.location})`, 'success');
    }
  };

  const flattenedPayments = useMemo(() => {
    const list: Array<{ flat: string; date: string; months: string; amount: number; mode: string; remarks: string }> = [];
    Object.values(flats).forEach((f) => {
      if (historyQuery.trim() && !f.name.includes(historyQuery.trim())) return;
      f.paymentHistory.forEach((p) => {
        list.push({
          flat: f.name,
          date: String(p.date).slice(0, 10),
          months: Array.isArray(p.months) ? p.months.join(', ') : String(p.months),
          amount: p.amount,
          mode: p.mode,
          remarks: p.utrNumber ? `${p.remarks} (UTR: ${p.utrNumber})` : p.remarks,
        });
      });
    });
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [flats, historyQuery]);

  return (
    <div className="space-y-3.5 pb-24">
      {/* Sub-navigation tabs */}
      <div className="grid grid-cols-4 gap-1.5">
        {[
          { id: 'flats' as const, label: 'Flats' },
          { id: 'verify' as const, label: `UPI (${pendingUpi.length})` },
          { id: 'history' as const, label: 'Ledger' },
          { id: 'my_flat' as const, label: 'My Flat' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`py-2.5 px-2 rounded-xl text-xs font-bold transition-colors ${
              subTab === tab.id ? 'tactile-cta' : 'tactile-card text-on-surface-variant'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'flats' && (
        <div className="space-y-3">
          {!selectedFloor && !activeFlat && (
            <div className="grid grid-cols-2 gap-2.5">
              {Object.keys(FLOOR_MAP).map((floor) => (
                <button
                  key={floor}
                  type="button"
                  onClick={() => setSelectedFloor(floor)}
                  className="tactile-card rounded-2xl p-4 text-left space-y-0.5 hover:border-on-surface transition-colors"
                >
                  <p className="text-sm font-bold text-on-surface">{floor}</p>
                  <p className="text-[11px] text-on-surface-variant">
                    Flats {FLOOR_MAP[floor].join(', ')}
                  </p>
                </button>
              ))}
            </div>
          )}

          {selectedFloor && !activeFlat && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setSelectedFloor(null)}
                className="text-xs font-bold text-on-surface underline underline-offset-4"
              >
                ← Back to Floors
              </button>
              <h2 className="text-base font-bold text-on-surface">{selectedFloor} - Select Flat</h2>
              <div className="grid grid-cols-2 gap-2.5">
                {FLOOR_MAP[selectedFloor].map((flatNum) => {
                  const f = flats[flatNum];
                  const ym = f?.maintenanceStatus[String(selectedYear)] || {};
                  const paidCount = MONTHS.filter((m) => Boolean(ym[m])).length;
                  return (
                    <button
                      key={flatNum}
                      type="button"
                      onClick={() => {
                        setSelectedFlatId(flatNum);
                        setSelectedMonths([]);
                      }}
                      className="tactile-card rounded-2xl p-3.5 text-left space-y-1 hover:border-on-surface transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-bold text-on-surface">Flat {flatNum}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface-variant border border-outline-variant text-on-surface">
                          {f?.status || 'Owned'}
                        </span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {f?.ownerName || `Flat ${flatNum}`}
                      </p>
                      <p className="text-[11px] font-semibold text-on-surface-variant">
                        {paidCount}/12 Paid ({selectedYear})
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeFlat && (
            <div className="tactile-card rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedFlatId(null)}
                  className="text-xs font-bold text-on-surface underline underline-offset-4"
                >
                  ← Back
                </button>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-surface-variant border border-outline-variant text-on-surface">
                  Flat {activeFlat.name} ({activeFlat.floor})
                </span>
              </div>

              {/* Committee Editable Flat Metadata (Never Passwords) */}
              <div className="rounded-xl p-3 bg-surface-variant border border-outline-variant space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface">
                  Flat Profile & Ownership Details
                </p>
                <div className="flex gap-1.5">
                  {(['Owned', 'Rented', 'Empty'] as const).map((occ) => (
                    <button
                      key={occ}
                      type="button"
                      onClick={() => void handleOccupancyChange(activeFlat.name, occ)}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold border ${
                        activeFlat.status === occ
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface border-outline-variant text-on-surface-variant'
                      }`}
                    >
                      {occ}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={editOwnerName}
                    onChange={(e) => setEditOwnerName(e.target.value)}
                    placeholder="Owner / Resident Name"
                    className="w-full rounded-xl text-xs"
                  />
                  <input
                    type="tel"
                    value={editOwnerPhone}
                    onChange={(e) => setEditOwnerPhone(e.target.value)}
                    placeholder="Contact Phone (+91...)"
                    className="w-full rounded-xl text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={editEmailsText}
                  onChange={(e) => setEditEmailsText(e.target.value)}
                  placeholder="Receipt Emails (comma separated)"
                  className="w-full rounded-xl text-xs"
                />
                <button
                  type="button"
                  disabled={savingDetails}
                  onClick={() => void handleSaveFlatDetails()}
                  className="w-full py-2 rounded-xl border border-on-surface text-on-surface text-xs font-bold hover:bg-surface"
                >
                  {savingDetails ? 'Saving...' : 'Save Flat Owner Details'}
                </button>
              </div>

              {/* Year CustomSelect + 12 Month Grid */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs font-bold text-on-surface">Maintenance Year</label>
                  <div className="w-40">
                    <CustomSelect
                      value={String(selectedYear)}
                      options={YEAR_OPTIONS}
                      onChange={(val) => {
                        setSelectedYear(Number(val));
                        setSelectedMonths([]);
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {MONTHS.map((m) => {
                    const paid = Boolean(activeFlat.maintenanceStatus[String(selectedYear)]?.[m]);
                    const picked = selectedMonths.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={paid}
                        onClick={() => toggleMonth(m)}
                        className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                          paid
                            ? 'bg-success text-white border-success'
                            : picked
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface-variant border-dashed border-outline text-on-surface-variant'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Manual Payment Form */}
              <div className="pt-2 border-t border-outline-variant space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-on-surface">Record Maintenance Payment</h3>
                  <button
                    type="button"
                    onClick={selectAllUnpaid}
                    className="text-xs font-bold text-on-surface underline underline-offset-4"
                  >
                    Select All Unpaid
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                      Per Month (Rs.)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={unitAmt}
                      onChange={(e) => setUnitAmt(Number(e.target.value))}
                      className="w-full rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                      Payment Date
                    </label>
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="w-full rounded-xl text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {PAYMENT_MODES.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPayMode(mode)}
                      className={`py-2 rounded-xl text-xs font-bold border ${
                        payMode === mode
                          ? 'bg-primary-container text-on-primary-container border-on-surface'
                          : 'bg-surface border-outline-variant text-on-surface-variant'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Remarks (UTR / Cheque No. / Notes)"
                  className="w-full rounded-xl text-sm"
                />

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRecordPayment()}
                  className="tactile-cta w-full py-3 rounded-xl text-sm font-bold"
                >
                  {busy
                    ? 'Saving & Dispatching Receipt...'
                    : `Confirm Payment (Rs. ${(selectedMonths.length * unitAmt).toLocaleString('en-IN')})`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'verify' && (
        <div className="space-y-2.5">
          {upiAttempts.length === 0 && (
            <div className="tactile-card rounded-2xl p-6 text-center text-xs text-on-surface-variant">
              No resident UPI attempts logged yet.
            </div>
          )}
          {upiAttempts.map((att) => (
            <div key={att.txn_ref} className="tactile-card rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-on-surface">
                    Flat {att.flat_number} - Rs. {att.amount}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    {att.months.join(', ')} ({att.year}) • {att.upi_app_name || 'UPI'}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                    att.status === 'VERIFIED'
                      ? 'bg-success-container text-success-ink border-[var(--md-sys-color-success)]'
                      : att.status === 'FAILED' || att.status === 'CANCELLED'
                      ? 'bg-error-container text-error-ink border-[var(--md-sys-color-error)]'
                      : 'bg-warning-container text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]'
                  }`}
                >
                  {att.status}
                </span>
              </div>
              <p className="text-[11px] font-mono text-on-surface-variant">
                Ref: {att.txn_ref} {att.utr_number ? `| UTR: ${att.utr_number}` : ''}
              </p>
              {att.status === 'PENDING_VERIFICATION' && (
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleVerifyDecision(att.id, 'approve')}
                    className="flex-1 py-2.5 rounded-xl bg-success text-white text-xs font-bold"
                  >
                    Approve Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleVerifyDecision(att.id, 'reject')}
                    className="flex-1 py-2.5 rounded-xl bg-error text-white text-xs font-bold"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {subTab === 'history' && (
        <div className="space-y-3">
          <div className="tactile-card rounded-2xl p-4 space-y-3">
            <input
              type="text"
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="Filter by Flat Number (e.g. 101)"
              className="w-full rounded-xl text-sm"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleExportPending(false)}
                className="py-2.5 px-3 rounded-xl bg-surface-variant border border-outline-variant text-on-surface text-xs font-bold"
              >
                Pending PDF
              </button>
              <button
                type="button"
                onClick={() => void handleExportPending(true)}
                className="py-2.5 px-3 rounded-xl tactile-cta text-xs font-bold"
              >
                Share Pending
              </button>
            </div>

            {historyQuery.trim() && flats[historyQuery.trim()] && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportFlat(flats[historyQuery.trim()], false)}
                  className="py-2.5 px-3 rounded-xl border border-outline text-on-surface text-xs font-bold"
                >
                  Flat {historyQuery.trim()} PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportFlat(flats[historyQuery.trim()], true)}
                  className="py-2.5 px-3 rounded-xl tactile-cta text-xs font-bold"
                >
                  Share Flat PDF
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {flattenedPayments.map((p, idx) => (
              <div key={idx} className="tactile-card rounded-2xl p-3.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-on-surface">
                    Flat {p.flat} • {p.months}
                  </p>
                  <p className="text-[11px] text-on-surface-variant truncate">
                    {p.date} • {p.mode} • {p.remarks}
                  </p>
                </div>
                <span className="font-bold text-success-ink flex-shrink-0">
                  Rs. {p.amount.toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'my_flat' && (
        <ResidentPaymentView
          user={user}
          flats={flats}
          upiConfig={upiConfig}
          upiAttempts={upiAttempts.filter((a) => a.flat_number === (user.flatNumber || '101'))}
          monthlyRate={monthlyRate}
          onReload={onReload}
          showToast={showToast}
        />
      )}
    </div>
  );
}

function ResidentPaymentView({
  user,
  flats,
  upiConfig,
  upiAttempts,
  monthlyRate,
  onReload,
  showToast,
}: {
  readonly user: AuthUser;
  readonly flats: Record<string, FlatRecord>;
  readonly upiConfig: UpiConfig;
  readonly upiAttempts: UpiAttemptRecord[];
  readonly monthlyRate: number;
  readonly onReload: () => Promise<void>;
  readonly showToast: (msg: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const flatId = user.flatNumber || '101';
  const myFlat = flats[flatId];
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [useExactPnbMatrix, setUseExactPnbMatrix] = useState<boolean>(true);
  const [pickerOpen, setPickerOpen] = useState(false);

  const unitRate = myFlat?.maintenanceAmount || upiConfig.monthlyAmount || monthlyRate;
  const yearMap = myFlat?.maintenanceStatus[String(selectedYear)] || {};
  const unpaidMonths = MONTHS.filter((m) => !yearMap[m]);
  const paidMonths = MONTHS.filter((m) => Boolean(yearMap[m]));
  const isOfficialPnbQr = upiConfig.vpa.trim().toLowerCase() === OFFICIAL_PNB_VPA;

  useEffect(() => {
    const activeMonths = selectedMonths.length > 0 ? selectedMonths : unpaidMonths.slice(0, 1);
    const qty = Math.max(activeMonths.length, 1);
    const total = Number((qty * unitRate).toFixed(2));
    const mc = upiConfig.merchantCode || OFFICIAL_PNB_MC;
    const uri = `upi://pay?pa=${encodeURIComponent(upiConfig.vpa)}&pn=${encodeURIComponent(
      upiConfig.payeeName
    )}&mc=${encodeURIComponent(mc)}&am=${total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Flat ${flatId} Maint`)}&mode=02`;
    QRCode.toDataURL(uri, { width: 240, margin: 2, color: { dark: '#000000', light: '#ffffff' } })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [flatId, selectedMonths, unpaidMonths, unitRate, upiConfig]);

  const monthsToPay = selectedMonths.length > 0 ? selectedMonths : unpaidMonths.slice(0, 1);
  const amountDue = Number((monthsToPay.length * unitRate).toFixed(2));

  const verifiedCount = upiAttempts.filter((a) => a.status === 'VERIFIED').length;
  const failedCount = upiAttempts.filter((a) => a.status === 'FAILED').length;
  const pendingCount = upiAttempts.filter((a) => a.status === 'PENDING_VERIFICATION').length;

  const toggleMonth = (m: string) => {
    setSelectedMonths((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  };

  return (
    <div className="space-y-3.5 pb-24">
      <section className="tactile-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-on-surface">Flat {flatId} Maintenance</h2>
            <p className="text-[11px] text-on-surface-variant">
              {paidMonths.length} Paid • {unpaidMonths.length} Pending in {selectedYear}
            </p>
          </div>
          <div className="w-36">
            <CustomSelect
              value={String(selectedYear)}
              options={YEAR_OPTIONS}
              onChange={(val) => {
                setSelectedYear(Number(val));
                setSelectedMonths([]);
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
          {MONTHS.map((m) => {
            const paid = Boolean(yearMap[m]);
            const selected = monthsToPay.includes(m) && !paid;
            return (
              <button
                key={m}
                type="button"
                disabled={paid}
                onClick={() => toggleMonth(m)}
                className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                  paid
                    ? 'bg-success text-white border-success'
                    : selected
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-variant border-dashed border-outline text-on-surface-variant'
                }`}
              >
                {m}
              </button>
            );
          })}
        </div>
      </section>

      <section className="tactile-card rounded-2xl p-4 text-center space-y-3">
        <div className="flex items-center justify-between text-left gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-on-surface">Society UPI QR Payment</h3>
            <p className="text-[11px] text-on-surface-variant truncate">{upiConfig.payeeName}</p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-success-container text-success-ink border-[var(--md-sys-color-success)] border flex-shrink-0">
            {upiConfig.qrMode} QR
          </span>
        </div>

        {/* Authentic Digitalized Official PNB BHIM UPI Card matching uploaded sheet */}
        <div className="mx-auto max-w-[272px] rounded-2xl bg-white text-black border border-neutral-300 shadow-sm p-3.5 space-y-2">
          {isOfficialPnbQr && (
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-2 text-[11px] font-extrabold tracking-tight">
                <span className="px-2 py-0.5 rounded bg-[#a20a3a] text-white">pnb</span>
                <span className="text-neutral-400">|</span>
                <span className="text-neutral-900">BHIM UPI</span>
              </div>
              <p className="text-[9px] font-extrabold tracking-wider uppercase text-neutral-900">
                SCAN &amp; PAY USING ANY BHIM UPI APP
              </p>
            </div>
          )}

          <div className="flex justify-center">
            {isOfficialPnbQr && useExactPnbMatrix ? (
              <svg
                viewBox={OFFICIAL_PNB_QR_VIEWBOX}
                className="w-48 h-48 block"
                role="img"
                aria-label="Official PNB Merchant UPI QR for Shreeji Complex Flat Owners Association"
              >
                <rect width="65" height="65" fill="#ffffff" />
                <path d={OFFICIAL_PNB_QR_PATH} fill="#000000" />
              </svg>
            ) : qrDataUrl ? (
              <img src={qrDataUrl} alt="Society UPI QR Code" className="w-48 h-48 mx-auto block" />
            ) : null}
          </div>

          <div className="space-y-0.5 pt-0.5">
            <p className="font-mono text-xs font-extrabold text-black tracking-tight">
              {upiConfig.vpa}
            </p>
            <p className="text-[9px] font-bold uppercase tracking-wide text-neutral-800 leading-tight">
              MERCHANT: {isOfficialPnbQr ? OFFICIAL_PNB_PAYEE : upiConfig.payeeName}
            </p>
          </div>
        </div>

        {isOfficialPnbQr && (
          <div className="flex justify-center">
            <div className="inline-flex rounded-xl bg-surface-variant p-0.5 border border-outline-variant text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setUseExactPnbMatrix(true)}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  useExactPnbMatrix ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                }`}
              >
                Exact PNB Bank QR
              </button>
              <button
                type="button"
                onClick={() => setUseExactPnbMatrix(false)}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  !useExactPnbMatrix ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                }`}
              >
                Lock Rs. {amountDue} in Scan QR
              </button>
            </div>
          </div>
        )}

        <p className="text-[11px] text-on-surface-variant">{upiConfig.qrNote}</p>

        {unpaidMonths.length > 0 ? (
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="tactile-cta w-full py-3.5 rounded-xl text-sm font-bold"
          >
            Pay Now • Rs. {amountDue.toLocaleString('en-IN')} ({monthsToPay.join(', ')})
          </button>
        ) : (
          <div className="rounded-xl p-3 bg-success-container text-[var(--md-sys-color-on-success-container)] text-xs font-bold">
            All 12 months for {selectedYear} are paid.
          </div>
        )}
      </section>

      <section className="tactile-card rounded-2xl p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface">
          Payment History & Attempt Analytics
        </h3>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl p-2.5 bg-surface-variant border border-outline-variant">
            <p className="text-base font-bold text-success-ink">{verifiedCount}</p>
            <p className="text-[10px] font-bold text-on-surface-variant">Verified</p>
          </div>
          <div className="rounded-xl p-2.5 bg-surface-variant border border-outline-variant">
            <p className="text-base font-bold text-warning">{pendingCount}</p>
            <p className="text-[10px] font-bold text-on-surface-variant">Pending</p>
          </div>
          <div className="rounded-xl p-2.5 bg-surface-variant border border-outline-variant">
            <p className="text-base font-bold text-error-ink">{failedCount}</p>
            <p className="text-[10px] font-bold text-on-surface-variant">Failed</p>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          {upiAttempts.map((att) => (
            <div
              key={att.txn_ref}
              className="rounded-xl p-3 bg-surface-variant border border-outline-variant flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-bold text-on-surface truncate">
                  {att.months.join(', ')} ({att.year})
                </p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {att.upi_app_name || 'UPI'} • Ref {att.txn_ref}
                  {att.failure_reason ? ` • ${att.failure_reason}` : ''}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="font-bold text-on-surface">Rs. {att.amount}</p>
                <p
                  className={`text-[10px] font-bold ${
                    att.status === 'VERIFIED'
                      ? 'text-success-ink'
                      : att.status === 'FAILED' || att.status === 'CANCELLED'
                      ? 'text-error-ink'
                      : 'text-warning'
                  }`}
                >
                  {att.status}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <UpiAppPickerSheet
        open={pickerOpen}
        amount={amountDue}
        flatNumber={flatId}
        months={monthsToPay}
        onStartLaunch={async (pkg, appName) =>
          initiateUpiAttempt({
            flatNumber: flatId,
            year: selectedYear,
            months: monthsToPay,
            upiAppPackage: pkg,
            upiAppName: appName,
          })
        }
        onCompleteAttempt={async (payload) => {
          await completeUpiAttempt(payload);
          setSelectedMonths([]);
          await onReload();
          showToast(`Payment status logged: ${payload.status}`, 'info');
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
