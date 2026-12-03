/**
 * Maintenance & Resident UPI Payment Page
 *
 * - Committee / Treasurer / Secretary:
 *   1. Exact 6-floor -> 4-flat drill-down & search bar (101-604)
 *   2. Occupancy toggle (Owned / Rented / Empty)
 *   3. Year selector (2023-2038) + 12-month Paid/Unpaid interactive status grid
 *   4. Manual Payment recording (Select All unpaid, Cash/UPI/Bank Transfer/Cheque, Email Receipt)
 *   5. Pending Maintenance PDF & Flat History PDF (Download + Share to Reports Tab)
 *   6. UPI Verification Queue (1-tap Approve / Reject resident UPI payments)
 *
 * - Residents:
 *   1. Own Flat Paid/Pending statistics & 2023-2038 calendar grid
 *   2. Dummy Society Bank QR Code (auto-generated via qrcode) + Month selector
 *   3. Pay Now -> Android UPI App Chooser (auto-filled society VPA & locked amount)
 *   4. Payment Analytics (Verified / Pending / Failed / Cancelled) & full transaction log
 */

import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Download,
  QrCode,
  Search,
  Share2,
  Smartphone,
  XCircle,
} from 'lucide-react';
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
  updateFlatOccupancy,
  verifyUpiAttemptDecision,
} from '@/services/api';
import { buildFlatHistoryPdf, buildPendingMaintenancePdf } from '@/services/pdfGenerator';
import { saveOrSharePdfNative } from '@/services/nativeBridge';
import { UpiAppPickerSheet } from '@/components/common/BrandAndMotion';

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
  upiAttempts,
  monthlyRate,
  onReload,
  showToast,
}: {
  readonly user: AuthUser;
  readonly flats: Record<string, FlatRecord>;
  readonly upiAttempts: UpiAttemptRecord[];
  readonly monthlyRate: number;
  readonly onReload: () => Promise<void>;
  readonly showToast: (msg: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const [subTab, setSubTab] = useState<'flats' | 'verify' | 'history'>('flats');
  const [selectedFloor, setSelectedFloor] = useState<string | null>(null);
  const [selectedFlatId, setSelectedFlatId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [payDate, setPayDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [payMode, setPayMode] = useState<PaymentMode>('UPI');
  const [remarks, setRemarks] = useState('');
  const [unitAmt, setUnitAmt] = useState<number>(monthlyRate);
  const [busy, setBusy] = useState(false);

  const [historyQuery, setHistoryQuery] = useState('');

  useEffect(() => {
    setUnitAmt(monthlyRate);
  }, [monthlyRate]);

  const activeFlat = selectedFlatId ? flats[selectedFlatId] : null;
  const pendingUpi = upiAttempts.filter((a) => a.status === 'PENDING_VERIFICATION');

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
      await updateFlatOccupancy(flatNumber, status);
      await onReload();
      showToast(`Flat ${flatNumber} marked ${status}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', 'error');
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
    if (shareToSociety) {
      await shareReportToSociety({
        title: pdf.title,
        reportType: pdf.reportType,
        periodLabel: pdf.periodLabel,
        fileName: pdf.fileName,
        pdfBase64: pdf.base64,
        summaryJson: pdf.summaryJson,
        actor: user,
      });
      await onReload();
      showToast('Pending Maintenance Report shared to Society Reports tab', 'success');
    } else {
      const res = await saveOrSharePdfNative(pdf.base64, pdf.fileName, false);
      showToast(`Downloaded to ${res.location}`, 'success');
    }
  };

  const handleExportFlat = async (flat: FlatRecord, shareToSociety: boolean) => {
    const pdf = buildFlatHistoryPdf(flat);
    if (shareToSociety) {
      await shareReportToSociety({
        title: pdf.title,
        reportType: pdf.reportType,
        periodLabel: pdf.periodLabel,
        fileName: pdf.fileName,
        pdfBase64: pdf.base64,
        summaryJson: pdf.summaryJson,
        actor: user,
      });
      await onReload();
      showToast(`Flat ${flat.name} report shared`, 'success');
    } else {
      const res = await saveOrSharePdfNative(pdf.base64, pdf.fileName, false);
      showToast(`Saved to ${res.location}`, 'success');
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
    <div className="space-y-4 pb-28">
      {/* Sub-navigation pills */}
      <div className="flex gap-2">
        {[
          { id: 'flats' as const, label: 'Flats Portal' },
          { id: 'verify' as const, label: `UPI Queue (${pendingUpi.length})` },
          { id: 'history' as const, label: 'History & PDF' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`flex-1 py-2.5 px-3 rounded-2xl text-xs font-extrabold transition-all ${
              subTab === tab.id
                ? 'tactile-cta text-white'
                : 'tactile-card text-on-surface-variant'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'flats' && (
        <div className="space-y-4">
          {!selectedFloor && !activeFlat && (
            <div className="grid grid-cols-2 gap-3">
              {Object.keys(FLOOR_MAP).map((floor) => (
                <button
                  key={floor}
                  type="button"
                  onClick={() => setSelectedFloor(floor)}
                  className="tactile-cta rounded-2xl p-4 text-left space-y-1"
                >
                  <p className="text-base font-extrabold">{floor}</p>
                  <p className="text-2xs text-cyan-100">Flats {FLOOR_MAP[floor].join(', ')}</p>
                </button>
              ))}
            </div>
          )}

          {selectedFloor && !activeFlat && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setSelectedFloor(null)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-primary"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Floors
              </button>
              <h2 className="text-base font-extrabold text-on-surface">{selectedFloor} — Select Flat</h2>
              <div className="grid grid-cols-2 gap-3">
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
                      className="tactile-card rounded-2xl p-4 text-left space-y-1 hover:border-primary"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base font-extrabold text-on-surface">Flat {flatNum}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container">
                          {f?.status || 'Owned'}
                        </span>
                      </div>
                      <p className="text-2xs text-on-surface-variant">
                        {paidCount}/12 Paid in {selectedYear}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeFlat && (
            <div className="tactile-card rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedFlatId(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-primary-container text-on-primary-container">
                  Flat {activeFlat.name} ({activeFlat.floor})
                </span>
              </div>

              {/* Occupancy Radios */}
              <div className="flex gap-2">
                {(['Owned', 'Rented', 'Empty'] as const).map((occ) => (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => void handleOccupancyChange(activeFlat.name, occ)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border ${
                      activeFlat.status === occ
                        ? 'bg-primary text-white border-primary'
                        : 'bg-surface border-outline-variant text-on-surface-variant'
                    }`}
                  >
                    {occ}
                  </button>
                ))}
              </div>

              {/* Year + 12 Month Grid */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-on-surface">Maintenance Grid</label>
                  <select
                    value={selectedYear}
                    onChange={(e) => {
                      setSelectedYear(Number(e.target.value));
                      setSelectedMonths([]);
                    }}
                    className="rounded-xl border-outline bg-surface text-xs font-bold"
                  >
                    {YEARS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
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
                        className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                          paid
                            ? 'bg-emerald-500 text-white border-emerald-600'
                            : picked
                            ? 'bg-primary text-white border-primary scale-[1.03]'
                            : 'bg-surface-variant border-dashed border-outline text-on-surface-variant'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Add Payment Form */}
              <div className="pt-2 border-t border-outline-variant space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-on-surface">Record Maintenance Payment</h3>
                  <button
                    type="button"
                    onClick={selectAllUnpaid}
                    className="text-xs font-bold text-primary underline"
                  >
                    Select All Unpaid
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                      Per Month (Rs.)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={unitAmt}
                      onChange={(e) => setUnitAmt(Number(e.target.value))}
                      className="w-full rounded-xl border-outline bg-surface text-sm"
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
                      className="w-full rounded-xl border-outline bg-surface text-sm"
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
                          ? 'bg-primary-container text-on-primary-container border-primary'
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
                  className="w-full rounded-xl border-outline bg-surface text-sm"
                />

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRecordPayment()}
                  className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold"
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
        <div className="space-y-3">
          {upiAttempts.length === 0 && (
            <div className="tactile-card rounded-3xl p-6 text-center text-xs text-on-surface-variant">
              No resident UPI attempts logged yet.
            </div>
          )}
          {upiAttempts.map((att) => (
            <div key={att.txn_ref} className="tactile-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-extrabold text-on-surface">
                    Flat {att.flat_number} — Rs. {att.amount}
                  </p>
                  <p className="text-2xs text-on-surface-variant">
                    {att.months.join(', ')} ({att.year}) • {att.upi_app_name || 'UPI'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-primary-container text-on-primary-container">
                  {att.status}
                </span>
              </div>
              <p className="text-2xs font-mono text-on-surface-variant">
                Ref: {att.txn_ref} {att.utr_number ? `| UTR: ${att.utr_number}` : ''}
              </p>
              {att.status === 'PENDING_VERIFICATION' && (
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleVerifyDecision(att.id, 'approve')}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <Check className="w-4 h-4" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleVerifyDecision(att.id, 'reject')}
                    className="flex-1 py-2.5 rounded-xl bg-error text-white text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {subTab === 'history' && (
        <div className="space-y-3">
          <div className="tactile-card rounded-3xl p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="Filter by Flat Number (e.g. 101)"
                className="w-full pl-9 rounded-xl border-outline bg-surface text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleExportPending(false)}
                className="py-2.5 px-3 rounded-xl bg-surface-variant text-on-surface text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4 text-primary" /> Pending PDF
              </button>
              <button
                type="button"
                onClick={() => void handleExportPending(true)}
                className="py-2.5 px-3 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-4 h-4" /> Share Pending
              </button>
            </div>

            {historyQuery.trim() && flats[historyQuery.trim()] && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportFlat(flats[historyQuery.trim()], false)}
                  className="py-2.5 px-3 rounded-xl bg-emerald-500/15 text-emerald-700 text-xs font-bold"
                >
                  Flat {historyQuery.trim()} PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportFlat(flats[historyQuery.trim()], true)}
                  className="py-2.5 px-3 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold"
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
                  <p className="font-extrabold text-on-surface">
                    Flat {p.flat} • {p.months}
                  </p>
                  <p className="text-2xs text-on-surface-variant truncate">
                    {p.date} • {p.mode} • {p.remarks}
                  </p>
                </div>
                <span className="font-extrabold text-emerald-600 flex-shrink-0">
                  Rs. {p.amount.toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </div>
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
  const [pickerOpen, setPickerOpen] = useState(false);

  const unitRate = myFlat?.maintenanceAmount || upiConfig.monthlyAmount || monthlyRate;
  const yearMap = myFlat?.maintenanceStatus[String(selectedYear)] || {};
  const unpaidMonths = MONTHS.filter((m) => !yearMap[m]);
  const paidMonths = MONTHS.filter((m) => Boolean(yearMap[m]));

  useEffect(() => {
    const activeMonths = selectedMonths.length > 0 ? selectedMonths : unpaidMonths.slice(0, 1);
    const qty = Math.max(activeMonths.length, 1);
    const total = Number((qty * unitRate).toFixed(2));
    const uri = `upi://pay?pa=${encodeURIComponent(upiConfig.vpa)}&pn=${encodeURIComponent(
      upiConfig.payeeName
    )}&am=${total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Flat ${flatId} Maint`)}`;
    QRCode.toDataURL(uri, { width: 220, margin: 2, color: { dark: '#0f172a', light: '#ffffff' } })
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
    <div className="space-y-4 pb-28">
      {/* Maintenance Statistics Summary */}
      <section className="tactile-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-on-surface">Flat {flatId} Maintenance</h2>
            <p className="text-2xs text-on-surface-variant">
              {paidMonths.length} Paid • {unpaidMonths.length} Pending in {selectedYear}
            </p>
          </div>
          <select
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(Number(e.target.value));
              setSelectedMonths([]);
            }}
            className="rounded-xl border-outline bg-surface text-xs font-bold"
          >
            {YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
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
                className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                  paid
                    ? 'bg-emerald-500 text-white border-emerald-600'
                    : selected
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface-variant border-dashed border-outline text-on-surface-variant'
                }`}
              >
                {m}
              </button>
            );
          })}
        </div>
      </section>

      {/* Dummy Society QR + Direct Pay Now Chooser */}
      <section className="glass-surface rounded-3xl p-5 text-center space-y-4">
        <div className="flex items-center justify-between text-left">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-primary" />
            <div>
              <h3 className="text-sm font-extrabold text-on-surface">Society UPI QR Payment</h3>
              <p className="text-2xs text-on-surface-variant">{upiConfig.payeeName}</p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
            {upiConfig.qrMode} QR
          </span>
        </div>

        {qrDataUrl && (
          <div className="inline-block p-3 rounded-2xl bg-white shadow-md border border-slate-200">
            <img src={qrDataUrl} alt="Society UPI QR Code" className="w-44 h-44 mx-auto" />
          </div>
        )}

        <div className="text-xs space-y-1">
          <p className="font-mono font-bold text-on-surface">{upiConfig.vpa}</p>
          <p className="text-2xs text-on-surface-variant">{upiConfig.qrNote}</p>
        </div>

        {unpaidMonths.length > 0 ? (
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="tactile-cta w-full py-4 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2"
          >
            <Smartphone className="w-5 h-5" />
            <span>
              Pay Now • Rs. {amountDue.toLocaleString('en-IN')} ({monthsToPay.join(', ')})
            </span>
          </button>
        ) : (
          <div className="rounded-2xl p-3 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>All 12 months for {selectedYear} are paid.</span>
          </div>
        )}
      </section>

      {/* Payment Analytics & Failed/Transaction Log */}
      <section className="tactile-card rounded-3xl p-4 space-y-3">
        <h3 className="text-sm font-extrabold text-on-surface">Payment History & Attempt Analytics</h3>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl p-2.5 bg-emerald-500/10">
            <p className="text-lg font-extrabold text-emerald-600">{verifiedCount}</p>
            <p className="text-[10px] font-bold text-on-surface-variant">Verified</p>
          </div>
          <div className="rounded-2xl p-2.5 bg-amber-500/10">
            <p className="text-lg font-extrabold text-amber-600">{pendingCount}</p>
            <p className="text-[10px] font-bold text-on-surface-variant">Pending</p>
          </div>
          <div className="rounded-2xl p-2.5 bg-error-container">
            <p className="text-lg font-extrabold text-error">{failedCount}</p>
            <p className="text-[10px] font-bold text-on-surface-variant">Failed</p>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          {upiAttempts.map((att) => (
            <div
              key={att.txn_ref}
              className="rounded-2xl p-3 bg-surface-variant/60 border border-outline-variant flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {att.status === 'VERIFIED' ? (
                    <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" />
                  ) : att.status === 'FAILED' ? (
                    <AlertTriangle className="w-4 h-4 text-error flex-shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-warning flex-shrink-0" />
                  )}
                  <span className="font-bold text-on-surface truncate">
                    {att.months.join(', ')} ({att.year})
                  </span>
                </div>
                <p className="text-2xs text-on-surface-variant truncate">
                  {att.upi_app_name || 'UPI'} • Ref {att.txn_ref}
                  {att.failure_reason ? ` • ${att.failure_reason}` : ''}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="font-extrabold text-on-surface">Rs. {att.amount}</p>
                <p className="text-[10px] font-bold text-primary">{att.status}</p>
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
