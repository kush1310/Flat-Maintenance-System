/**
 * Budget Portal (Committee) & Shared Society Reports Tab (All Members)
 */

import { useState } from 'react';
import {
  CalendarCheck,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  LineChart,
  MinusCircle,
  PlusCircle,
  Share2,
  Wallet,
} from 'lucide-react';
import type { AuthUser, BudgetSummary, SharedReportSummary } from '@/types';
import {
  addBudgetEntry,
  fetchReportPdfBase64,
  shareReportToSociety,
} from '@/services/api';
import {
  buildAnnualStatementPdf,
  buildBudgetTransactionsPdf,
  buildProfitLossPdf,
  type GeneratedPdfPayload,
} from '@/services/pdfGenerator';
import { saveOrSharePdfNative } from '@/services/nativeBridge';
import { PdfInAppPreviewModal } from '@/components/common/BrandAndMotion';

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
  const years = Array.from({ length: currentYear - 2023 + 1 }, (_, i) => currentYear - i);

  const [addAmount, setAddAmount] = useState('');
  const [addDate, setAddDate] = useState(new Date().toISOString().slice(0, 10));
  const [addReason, setAddReason] = useState('');

  const [deductAmount, setDeductAmount] = useState('');
  const [deductDate, setDeductDate] = useState(new Date().toISOString().slice(0, 10));
  const [deductReason, setDeductReason] = useState('');

  const [plYear, setPlYear] = useState(String(currentYear));
  const [txnYear, setTxnYear] = useState('all');
  const [fyYear, setFyYear] = useState(`${currentYear}-${currentYear + 1}`);
  const [busy, setBusy] = useState(false);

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
    if (shareToSociety) {
      await shareReportToSociety({
        title: payload.title,
        reportType: payload.reportType,
        periodLabel: payload.periodLabel,
        fileName: payload.fileName,
        pdfBase64: payload.base64,
        summaryJson: payload.summaryJson,
        actor: user,
      });
      await onReload();
      showToast('Report shared to Society Reports tab for all residents.', 'success');
    } else {
      const res = await saveOrSharePdfNative(payload.base64, payload.fileName, false);
      showToast(`Downloaded to ${res.location}`, 'success');
    }
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Total Funds Hero */}
      <section className="cyan-hero-gradient rounded-3xl p-5 text-white shadow-xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5" />
            <h2 className="text-sm font-bold text-cyan-100">Total Society Funds Available</h2>
          </div>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white/20">Live Ledger</span>
        </div>
        <p className="text-3xl font-extrabold tracking-tight">
          Rs. {budget.totalFunds.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </p>
        <div className="space-y-1.5 pt-1">
          <div className="flex justify-between text-[11px] font-semibold text-cyan-100">
            <span>Income: Rs. {totalAdditions.toLocaleString('en-IN')}</span>
            <span>Expenses: Rs. {totalDeductions.toLocaleString('en-IN')}</span>
          </div>
          <div className="h-2.5 rounded-full bg-white/20 overflow-hidden flex">
            <div
              className="bg-emerald-300 h-full"
              style={{ width: `${Math.round((totalAdditions / ratioBase) * 100)}%` }}
            />
            <div
              className="bg-rose-300 h-full"
              style={{ width: `${Math.round((totalDeductions / ratioBase) * 100)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Add & Deduct Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="tactile-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-emerald-600">
            <PlusCircle className="w-5 h-5" />
            <h3 className="text-sm font-extrabold">Add Society Fund</h3>
          </div>
          <input
            type="number"
            min={1}
            value={addAmount}
            onChange={(e) => setAddAmount(e.target.value)}
            placeholder="Amount (Rs.)"
            className="w-full rounded-xl border-outline bg-surface text-sm"
          />
          <input
            type="date"
            value={addDate}
            onChange={(e) => setAddDate(e.target.value)}
            className="w-full rounded-xl border-outline bg-surface text-sm"
          />
          <input
            type="text"
            value={addReason}
            onChange={(e) => setAddReason(e.target.value)}
            placeholder="Source / Reason for addition"
            className="w-full rounded-xl border-outline bg-surface text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEntry('Addition')}
            className="w-full py-3 rounded-2xl bg-emerald-600 text-white text-xs font-extrabold"
          >
            Add Amount
          </button>
        </div>

        <div className="tactile-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-error">
            <MinusCircle className="w-5 h-5" />
            <h3 className="text-sm font-extrabold">Deduct Expense</h3>
          </div>
          <input
            type="number"
            min={1}
            value={deductAmount}
            onChange={(e) => setDeductAmount(e.target.value)}
            placeholder="Amount (Rs.)"
            className="w-full rounded-xl border-outline bg-surface text-sm"
          />
          <input
            type="date"
            value={deductDate}
            onChange={(e) => setDeductDate(e.target.value)}
            className="w-full rounded-xl border-outline bg-surface text-sm"
          />
          <input
            type="text"
            value={deductReason}
            onChange={(e) => setDeductReason(e.target.value)}
            placeholder="Expense description (Lift, Tank, Watchman...)"
            className="w-full rounded-xl border-outline bg-surface text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEntry('Deduction')}
            className="w-full py-3 rounded-2xl bg-error text-white text-xs font-extrabold"
          >
            Deduct Amount
          </button>
        </div>
      </section>

      {/* Export & Share Reports */}
      <section className="tactile-card rounded-3xl p-4 space-y-3">
        <h3 className="text-sm font-extrabold text-on-surface">
          Export & Share Expense Reports
        </h3>
        <p className="text-2xs text-on-surface-variant">
          Download PDF locally or tap Share to publish directly into the Society Reports tab for every resident:
        </p>

        {/* P/L Report */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <select
            value={plYear}
            onChange={(e) => setPlYear(e.target.value)}
            className="rounded-xl border-outline bg-surface text-xs font-bold"
          >
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleReportAction(buildProfitLossPdf(budget.history, plYear), false)}
            className="flex-1 py-2.5 px-3 rounded-xl bg-surface-variant text-xs font-bold flex items-center justify-center gap-1"
          >
            <LineChart className="w-4 h-4 text-primary" /> P/L PDF
          </button>
          <button
            type="button"
            onClick={() => void handleReportAction(buildProfitLossPdf(budget.history, plYear), true)}
            className="py-2.5 px-3 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold flex items-center gap-1"
          >
            <Share2 className="w-4 h-4" /> Share
          </button>
        </div>

        {/* Transaction History */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={txnYear}
            onChange={(e) => setTxnYear(e.target.value)}
            className="rounded-xl border-outline bg-surface text-xs font-bold"
          >
            <option value="all">All Years</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleReportAction(buildBudgetTransactionsPdf(budget.history, txnYear), false)}
            className="flex-1 py-2.5 px-3 rounded-xl bg-surface-variant text-xs font-bold flex items-center justify-center gap-1"
          >
            <FileSpreadsheet className="w-4 h-4 text-primary" /> TXN PDF
          </button>
          <button
            type="button"
            onClick={() => void handleReportAction(buildBudgetTransactionsPdf(budget.history, txnYear), true)}
            className="py-2.5 px-3 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold flex items-center gap-1"
          >
            <Share2 className="w-4 h-4" /> Share
          </button>
        </div>

        {/* Annual Statement */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={fyYear}
            onChange={(e) => setFyYear(e.target.value)}
            className="rounded-xl border-outline bg-surface text-xs font-bold"
          >
            {years.map((y) => (
              <option key={y} value={`${y}-${y + 1}`}>FY {y}-{y + 1}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleReportAction(buildAnnualStatementPdf(budget.history, fyYear), false)}
            className="flex-1 py-2.5 px-3 rounded-xl bg-surface-variant text-xs font-bold flex items-center justify-center gap-1"
          >
            <CalendarCheck className="w-4 h-4 text-emerald-600" /> Annual PDF
          </button>
          <button
            type="button"
            onClick={() => void handleReportAction(buildAnnualStatementPdf(budget.history, fyYear), true)}
            className="py-2.5 px-3 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold flex items-center gap-1"
          >
            <Share2 className="w-4 h-4" /> Share
          </button>
        </div>
      </section>

      {/* Transaction Ledger */}
      <section className="space-y-2">
        <h3 className="text-sm font-extrabold text-on-surface px-1">Recent Budget Ledger</h3>
        {budget.history.map((txn) => (
          <div key={txn.id} className="tactile-card rounded-2xl p-3.5 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className="font-bold text-on-surface">{txn.reason}</p>
              <p className="text-2xs text-on-surface-variant">
                {String(txn.date).slice(0, 10)} • {txn.type}
              </p>
            </div>
            <span
              className={`font-extrabold flex-shrink-0 ${
                txn.type === 'Addition' ? 'text-emerald-600' : 'text-error'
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
 * Supports instant offline in-app PDF preview via Android PdfRenderer + Download.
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
    <div className="space-y-4 pb-28">
      <section className="glass-surface rounded-3xl p-4 flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl cyan-hero-gradient text-white flex items-center justify-center flex-shrink-0">
          <FileText className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-extrabold text-on-surface">Society Shared Reports</h2>
          <p className="text-2xs text-on-surface-variant">
            Expense statements and maintenance summaries shared by your Secretary & Treasurer. Preview inside the app or download PDF.
          </p>
        </div>
      </section>

      {reports.length === 0 ? (
        <div className="tactile-card rounded-3xl p-8 text-center text-xs text-on-surface-variant">
          No society reports have been shared yet.
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <article key={rep.id} className="tactile-card rounded-3xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-on-surface">{rep.title}</h3>
                  <p className="text-2xs text-on-surface-variant">
                    {rep.period_label} • Shared by {rep.shared_by} ({rep.shared_by_role.replace('_', ' ')})
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-container text-on-primary-container">
                  PDF
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loadingId === rep.id}
                  onClick={() => void openReport(rep, false)}
                  className="flex-1 tactile-cta py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  <span>{loadingId === rep.id ? 'Opening...' : 'In-App Preview'}</span>
                </button>
                <button
                  type="button"
                  disabled={loadingId === rep.id}
                  onClick={() => void openReport(rep, true)}
                  className="py-2.5 px-4 rounded-xl bg-surface-variant text-on-surface text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-4 h-4 text-primary" />
                  <span>Save</span>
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
