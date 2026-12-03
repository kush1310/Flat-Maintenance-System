/**
 * Budget Portal (Committee) & Shared Society Reports Tab (All Members)
 * Features CustomSelect pickers, automated/manual 5th-to-5th Monthly Cycle PDFs,
 * and dual Yearly selection (Indian Financial Year Apr to Mar vs English Calendar Year Jan to Dec).
 */

import { useMemo, useState } from 'react';
import type { AuthUser, BudgetSummary, SharedReportSummary } from '@/types';
import {
  addBudgetEntry,
  fetchReportPdfBase64,
  shareReportToSociety,
} from '@/services/api';
import {
  buildAnnualStatementPdf,
  buildBudgetTransactionsPdf,
  buildMonthlyFifthToFifthPdf,
  buildProfitLossPdf,
  getFifthToFifthCycles,
  type GeneratedPdfPayload,
  type YearlyCalendarMode,
} from '@/services/pdfGenerator';
import { saveOrSharePdfNative } from '@/services/nativeBridge';
import { PdfInAppPreviewModal } from '@/components/common/BrandAndMotion';
import { CustomSelect, type SelectOption } from '@/components/common/AppleUI';

export function BudgetPage({
  user,
  budget,
  onReload,
  showToast,
}: {
  readonly user: AuthUser;
  readonly budget: BudgetSummary;
  readonly onReload: () => Promise<void>;
  readonly showToast: (msg: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const currentYear = new Date().getFullYear();
  const years = useMemo(
    () => Array.from({ length: currentYear - 2023 + 2 }, (_, i) => currentYear + 1 - i),
    [currentYear]
  );

  const [addAmount, setAddAmount] = useState('');
  const [addDate, setAddDate] = useState(new Date().toISOString().slice(0, 10));
  const [addReason, setAddReason] = useState('');

  const [deductAmount, setDeductAmount] = useState('');
  const [deductDate, setDeductDate] = useState(new Date().toISOString().slice(0, 10));
  const [deductReason, setDeductReason] = useState('');

  const monthlyCycles = useMemo(() => getFifthToFifthCycles(new Date(), 6), []);
  const [selectedCycleStart, setSelectedCycleStart] = useState(monthlyCycles[0]?.startIso || '');

  const [yearlyMode, setYearlyMode] = useState<YearlyCalendarMode>('indian_fy');
  const [selectedCalendarYear, setSelectedCalendarYear] = useState(String(currentYear));
  const [selectedIndianFy, setSelectedIndianFy] = useState(`${currentYear}-${currentYear + 1}`);
  const [txnYear, setTxnYear] = useState('all');
  const [busy, setBusy] = useState(false);

  const cycleOptions: SelectOption[] = monthlyCycles.map((c) => ({
    value: c.startIso,
    label: c.shortLabel,
    subtitle: c.label,
  }));

  const calendarYearOptions: SelectOption[] = years.map((y) => ({
    value: String(y),
    label: `Calendar ${y} (Jan to Dec)`,
  }));

  const indianFyOptions: SelectOption[] = years.map((y) => ({
    value: `${y}-${y + 1}`,
    label: `Indian FY ${y}-${y + 1} (Apr to Mar)`,
  }));

  const txnYearOptions: SelectOption[] = [
    { value: 'all', label: 'All Recorded Years' },
    ...years.map((y) => ({ value: String(y), label: `Year ${y}` })),
  ];

  const totalAdditions = budget.history
    .filter((t) => t.type === 'Addition')
    .reduce((s, t) => s + t.amount, 0);
  const totalDeductions = budget.history
    .filter((t) => t.type === 'Deduction')
    .reduce((s, t) => s + t.amount, 0);
  const ratioBase = Math.max(totalAdditions + totalDeductions, 1);

  const handleEntry = async (type: 'Addition' | 'Deduction') => {
    const rawAmt = Number(type === 'Addition' ? addAmount : deductAmount);
    const date = type === 'Addition' ? addDate : deductDate;
    const reason = (type === 'Addition' ? addReason : deductReason).trim();

    if (!Number.isFinite(rawAmt) || rawAmt <= 0 || !date || reason.length < 2) {
      showToast('Enter a valid positive amount, date, and reason.', 'warning');
      return;
    }

    setBusy(true);
    try {
      await addBudgetEntry(type, rawAmt, date, reason);
      if (type === 'Addition') {
        setAddAmount('');
        setAddReason('');
      } else {
        setDeductAmount('');
        setDeductReason('');
      }
      await onReload();
      showToast(`Budget ${type.toLowerCase()} saved.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save transaction.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReportAction = async (payload: GeneratedPdfPayload, shareToSociety: boolean) => {
    await shareReportToSociety({
      title: payload.title,
      reportType: payload.reportType,
      periodLabel: payload.periodLabel,
      fileName: payload.fileName,
      pdfBase64: payload.base64,
      summaryJson: payload.summaryJson,
      audience: shareToSociety ? 'all' : 'committee',
      actor: user,
    });
    if (shareToSociety) {
      await onReload();
      showToast('Monochrome PDF shared to Society Reports tab.', 'success');
    } else {
      const res = await saveOrSharePdfNative(payload.base64, payload.fileName, false);
      await onReload();
      showToast(`Downloaded & synced to Committee Reports (${res.location})`, 'success');
    }
  };

  const activeCycle =
    monthlyCycles.find((c) => c.startIso === selectedCycleStart) || monthlyCycles[0];
  const yearlyPeriodValue =
    yearlyMode === 'indian_fy' ? selectedIndianFy : selectedCalendarYear;

  return (
    <div className="space-y-3.5 pb-24">
      {/* Compact Monochrome Reserve Summary */}
      <section className="tactile-card rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
            Total Society Funds Available
          </h2>
          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-surface-variant border border-outline-variant text-on-surface">
            Live Ledger
          </span>
        </div>
        <p className="text-2xl font-bold tracking-tight text-on-surface">
          Rs. {budget.totalFunds.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </p>
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] font-semibold text-on-surface-variant">
            <span>Income: Rs. {totalAdditions.toLocaleString('en-IN')}</span>
            <span>Expenses: Rs. {totalDeductions.toLocaleString('en-IN')}</span>
          </div>
          <div className="h-2 rounded-full bg-surface-variant border border-outline-variant overflow-hidden flex">
            <div
              className="bg-on-surface h-full"
              style={{ width: `${Math.round((totalAdditions / ratioBase) * 100)}%` }}
            />
            <div
              className="bg-on-surface-variant/35 h-full"
              style={{ width: `${Math.round((totalDeductions / ratioBase) * 100)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Add & Deduct Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="tactile-card rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-success-ink">Add Society Fund</h3>
          <input
            type="number"
            min={1}
            value={addAmount}
            onChange={(e) => setAddAmount(e.target.value)}
            placeholder="Amount (Rs.)"
            className="w-full rounded-xl text-sm"
          />
          <input
            type="date"
            value={addDate}
            onChange={(e) => setAddDate(e.target.value)}
            className="w-full rounded-xl text-sm"
          />
          <input
            type="text"
            value={addReason}
            onChange={(e) => setAddReason(e.target.value)}
            placeholder="Source / Reason for addition"
            className="w-full rounded-xl text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEntry('Addition')}
            className="w-full py-3 rounded-xl bg-success text-white text-xs font-bold"
          >
            Add Amount
          </button>
        </div>

        <div className="tactile-card rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-error-ink">Deduct Expense</h3>
          <input
            type="number"
            min={1}
            value={deductAmount}
            onChange={(e) => setDeductAmount(e.target.value)}
            placeholder="Amount (Rs.)"
            className="w-full rounded-xl text-sm"
          />
          <input
            type="date"
            value={deductDate}
            onChange={(e) => setDeductDate(e.target.value)}
            className="w-full rounded-xl text-sm"
          />
          <input
            type="text"
            value={deductReason}
            onChange={(e) => setDeductReason(e.target.value)}
            placeholder="Expense description (Lift, Tank, Watchman...)"
            className="w-full rounded-xl text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEntry('Deduction')}
            className="w-full py-3 rounded-xl bg-error text-white text-xs font-bold"
          >
            Deduct Amount
          </button>
        </div>
      </section>

      {/* Monochrome B&W PDF Generators: Monthly 5th-to-5th + Dual Yearly + Ledger */}
      <section className="tactile-card rounded-2xl p-4 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-on-surface">
            Black & White PDF Financial Statements
          </h3>
          <p className="text-[11px] text-on-surface-variant mt-0.5">
            Archival monochrome print formatting. Download locally or tap Share to publish for all flats.
          </p>
        </div>

        {/* 1. 5th-to-5th Monthly Cycle */}
        <div className="rounded-xl p-3 bg-surface-variant border border-outline-variant space-y-2">
          <p className="text-xs font-bold text-on-surface">
            Monthly Settlement Cycle (5th to 5th)
          </p>
          <p className="text-[11px] text-on-surface-variant">
            Covers society receipts & expenses from the 5th of one month to the 5th of the next month (e.g., 5th Nov to 5th Dec).
          </p>
          <CustomSelect
            value={activeCycle.startIso}
            options={cycleOptions}
            onChange={setSelectedCycleStart}
          />
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                void handleReportAction(
                  buildMonthlyFifthToFifthPdf(budget.history, activeCycle),
                  false
                )
              }
              className="py-2.5 px-3 rounded-xl border border-outline bg-surface text-xs font-bold text-on-surface"
            >
              Download Monthly PDF
            </button>
            <button
              type="button"
              onClick={() =>
                void handleReportAction(
                  buildMonthlyFifthToFifthPdf(budget.history, activeCycle),
                  true
                )
              }
              className="py-2.5 px-3 rounded-xl tactile-cta text-xs font-bold"
            >
              Share Monthly PDF
            </button>
          </div>
        </div>

        {/* 2. Dual Yearly Option: Indian Financial Year vs English Calendar Year */}
        <div className="rounded-xl p-3 bg-surface-variant border border-outline-variant space-y-2.5">
          <p className="text-xs font-bold text-on-surface">
            Yearly Calendar System (Indian FY vs English Calendar)
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setYearlyMode('indian_fy')}
              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-colors ${
                yearlyMode === 'indian_fy'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface border-outline-variant text-on-surface-variant'
              }`}
            >
              Indian Year (Apr to Mar)
            </button>
            <button
              type="button"
              onClick={() => setYearlyMode('english_calendar')}
              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-colors ${
                yearlyMode === 'english_calendar'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface border-outline-variant text-on-surface-variant'
              }`}
            >
              English Year (Jan to Dec)
            </button>
          </div>

          <CustomSelect
            value={yearlyPeriodValue}
            options={yearlyMode === 'indian_fy' ? indianFyOptions : calendarYearOptions}
            onChange={(val) =>
              yearlyMode === 'indian_fy'
                ? setSelectedIndianFy(val)
                : setSelectedCalendarYear(val)
            }
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                void handleReportAction(
                  buildProfitLossPdf(budget.history, yearlyPeriodValue, yearlyMode),
                  false
                )
              }
              className="py-2.5 px-3 rounded-xl border border-outline bg-surface text-xs font-bold text-on-surface"
            >
              P/L Summary PDF
            </button>
            <button
              type="button"
              onClick={() =>
                void handleReportAction(
                  buildProfitLossPdf(budget.history, yearlyPeriodValue, yearlyMode),
                  true
                )
              }
              className="py-2.5 px-3 rounded-xl tactile-cta text-xs font-bold"
            >
              Share P/L PDF
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                void handleReportAction(
                  buildAnnualStatementPdf(budget.history, yearlyPeriodValue, yearlyMode),
                  false
                )
              }
              className="py-2.5 px-3 rounded-xl border border-outline bg-surface text-xs font-bold text-on-surface"
            >
              Annual Statement PDF
            </button>
            <button
              type="button"
              onClick={() =>
                void handleReportAction(
                  buildAnnualStatementPdf(budget.history, yearlyPeriodValue, yearlyMode),
                  true
                )
              }
              className="py-2.5 px-3 rounded-xl tactile-cta text-xs font-bold"
            >
              Share Annual PDF
            </button>
          </div>
        </div>

        {/* 3. Full Ledger Export */}
        <div className="rounded-xl p-3 bg-surface-variant border border-outline-variant space-y-2">
          <CustomSelect
            label="Full Transaction Ledger Filter"
            value={txnYear}
            options={txnYearOptions}
            onChange={setTxnYear}
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                void handleReportAction(buildBudgetTransactionsPdf(budget.history, txnYear), false)
              }
              className="py-2.5 px-3 rounded-xl border border-outline bg-surface text-xs font-bold text-on-surface"
            >
              Ledger PDF
            </button>
            <button
              type="button"
              onClick={() =>
                void handleReportAction(buildBudgetTransactionsPdf(budget.history, txnYear), true)
              }
              className="py-2.5 px-3 rounded-xl tactile-cta text-xs font-bold"
            >
              Share Ledger
            </button>
          </div>
        </div>
      </section>

      {/* Transaction Ledger */}
      <section className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface px-1">
          Recent Budget Ledger
        </h3>
        {budget.history.map((txn) => (
          <div key={txn.id} className="tactile-card rounded-2xl p-3.5 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className="font-bold text-on-surface">{txn.reason}</p>
              <p className="text-[11px] text-on-surface-variant">
                {String(txn.date).slice(0, 10)} • {txn.type}
              </p>
            </div>
            <span
              className={`font-bold flex-shrink-0 ${
                txn.type === 'Addition' ? 'text-success-ink' : 'text-error-ink'
              }`}
            >
              {txn.type === 'Addition' ? '+' : '-'}Rs. {txn.amount.toLocaleString('en-IN')}
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}

/**
 * Shared Society Reports Tab (Accessible to Residents & Committee)
 */
export function ReportsPage({
  reports,
  showToast,
}: {
  readonly reports: SharedReportSummary[];
  readonly showToast: (msg: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const [previewTarget, setPreviewTarget] = useState<{
    title: string;
    fileName: string;
    base64Pdf: string;
  } | null>(null);
  const [loadingId, setLoadingId] = useState<number | null>(null);

  const openReport = async (rep: SharedReportSummary, downloadOnly: boolean) => {
    setLoadingId(rep.id);
    try {
      const data = rep.pdf_base64
        ? { file_name: rep.file_name, pdf_base64: rep.pdf_base64, title: rep.title }
        : await fetchReportPdfBase64(rep.id);

      if (downloadOnly) {
        const res = await saveOrSharePdfNative(data.pdf_base64, data.file_name, false);
        showToast(`Saved to ${res.location}`, 'success');
      } else {
        setPreviewTarget({
          title: data.title,
          fileName: data.file_name,
          base64Pdf: data.pdf_base64,
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load report PDF.', 'error');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="space-y-3 pb-24">
      <section className="tactile-card rounded-2xl p-4 space-y-1">
        <h2 className="text-base font-bold text-on-surface">Society Shared Reports</h2>
        <p className="text-[11px] text-on-surface-variant">
          Automated 5th-to-5th monthly cycles, Profit & Loss statements, and annual summaries shared in clean black-and-white print PDF format.
        </p>
      </section>

      {reports.length === 0 ? (
        <div className="tactile-card rounded-2xl p-8 text-center text-xs text-on-surface-variant">
          No society reports have been shared yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {reports.map((rep) => (
            <article key={rep.id} className="tactile-card rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-on-surface">{rep.title}</h3>
                  <p className="text-[11px] text-on-surface-variant">
                    {rep.period_label} • Shared by {rep.shared_by} ({rep.shared_by_role.replace('_', ' ')})
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-surface-variant border border-outline-variant text-on-surface">
                  PDF
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loadingId === rep.id}
                  onClick={() => void openReport(rep, false)}
                  className="flex-1 tactile-cta py-2.5 px-3 rounded-xl text-xs font-bold"
                >
                  {loadingId === rep.id ? 'Opening...' : 'In-App Preview'}
                </button>
                <button
                  type="button"
                  disabled={loadingId === rep.id}
                  onClick={() => void openReport(rep, true)}
                  className="py-2.5 px-4 rounded-xl bg-surface-variant border border-outline-variant text-on-surface text-xs font-bold"
                >
                  Save PDF
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <PdfInAppPreviewModal report={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}
