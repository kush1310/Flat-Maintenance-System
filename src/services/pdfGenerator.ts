/**
 * Client-side PDF Generator using jsPDF & jspdf-autotable.
 * Generates branded Cyan-Teal Shreeji Complex society reports ready for
 * native download, sharing, or storing into the Society Shared Reports tab.
 */

import { jsPDF } from 'jspdf';
import autoTableImport from 'jspdf-autotable';
import type { BudgetTransaction, FlatRecord, ReportType } from '@/types';

/**
 * Invokes jspdf-autotable across both Vite ESM browser bundles and Vitest CJS/SSR environments.
 */
function runAutoTable(doc: jsPDF, options: Record<string, unknown>): void {
  const mod = autoTableImport as unknown as
    | ((d: jsPDF, opts: Record<string, unknown>) => void)
    | { default?: (d: jsPDF, opts: Record<string, unknown>) => void };
  if (typeof mod === 'function') {
    mod(doc, options);
    return;
  }
  if (mod && typeof mod.default === 'function') {
    mod.default(doc, options);
    return;
  }
  const patched = (doc as unknown as { autoTable?: (opts: Record<string, unknown>) => void }).autoTable;
  if (typeof patched === 'function') {
    patched.call(doc, options);
    return;
  }
  throw new Error('jspdf-autotable plugin unavailable.');
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface GeneratedPdfPayload {
  readonly title: string;
  readonly reportType: ReportType;
  readonly periodLabel: string;
  readonly fileName: string;
  readonly base64: string;
  readonly summaryJson: Record<string, unknown>;
}

function addHeader(doc: jsPDF, title: string, subtitle: string): number {
  doc.setFillColor(8, 145, 178);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SOLVANCE | SHREEJI COMPLEX', 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(title, 14, 24);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, 15, { align: 'right' });
  doc.text(subtitle, 196, 24, { align: 'right' });
  return 42;
}

function addFooter(doc: jsPDF): void {
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const h = doc.internal.pageSize.height;
    doc.setFillColor(241, 245, 249);
    doc.rect(0, h - 16, 210, 16, 'F');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text('Shreeji Complex Co-operative Housing Society | Contact: +91 9426557314', 14, h - 6);
    doc.text(`Page ${i} of ${pageCount}`, 196, h - 6, { align: 'right' });
  }
}

function extractBase64(doc: jsPDF): string {
  const dataUri = doc.output('datauristring');
  return dataUri.includes('base64,') ? dataUri.split('base64,')[1] : dataUri;
}

export function buildPendingMaintenancePdf(
  flats: Record<string, FlatRecord>,
  year: number,
  unitAmount: number
): GeneratedPdfPayload {
  const doc = new jsPDF();
  const startY = addHeader(doc, 'Pending Maintenance Report', `Year: ${year}`);
  const rows: string[][] = [];
  let totalDue = 0;

  Object.keys(flats)
    .sort((a, b) => Number(a) - Number(b))
    .forEach((flatId) => {
      const flat = flats[flatId];
      const yMap = flat.maintenanceStatus[String(year)] || {};
      const unpaid = MONTHS_SHORT.filter((m) => !yMap[m]);
      if (unpaid.length > 0) {
        const due = unpaid.length * (flat.maintenanceAmount || unitAmount);
        totalDue += due;
        rows.push([`Flat ${flat.name}`, flat.status, unpaid.join(', '), `Rs. ${due.toLocaleString('en-IN')}`]);
      }
    });

  runAutoTable(doc, {
    head: [['Flat No.', 'Occupancy', 'Unpaid Months', 'Amount Due']],
    body: rows.length > 0 ? rows : [['All Flats', '-', 'Zero pending dues', 'Rs. 0']],
    startY,
    theme: 'striped',
    headStyles: { fillColor: [8, 145, 178], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [241, 245, 249] },
  });

  addFooter(doc);
  return {
    title: `Pending Maintenance Report (${year})`,
    reportType: 'pending_maintenance',
    periodLabel: `Year ${year}`,
    fileName: `pending_maintenance_${year}.pdf`,
    base64: extractBase64(doc),
    summaryJson: { pendingFlats: rows.length, totalDue },
  };
}

export function buildFlatHistoryPdf(flat: FlatRecord): GeneratedPdfPayload {
  const doc = new jsPDF();
  const startY = addHeader(doc, `Payment Statement — Flat ${flat.name}`, `Status: ${flat.status}`);
  const rows = flat.paymentHistory.map((p) => [
    String(p.date).slice(0, 10),
    Array.isArray(p.months) ? p.months.join(', ') : String(p.months),
    `Rs. ${Number(p.amount).toLocaleString('en-IN')}`,
    p.mode,
    p.utrNumber || p.remarks || 'N/A',
  ]);

  runAutoTable(doc, {
    head: [['Date', 'Months', 'Amount', 'Mode', 'UTR / Remarks']],
    body: rows.length > 0 ? rows : [['-', 'No recorded payments yet', 'Rs. 0', '-', '-']],
    startY,
    theme: 'striped',
    headStyles: { fillColor: [8, 145, 178], textColor: 255, fontStyle: 'bold' },
  });

  addFooter(doc);
  return {
    title: `Flat ${flat.name} Payment History`,
    reportType: 'flat_history',
    periodLabel: `Flat ${flat.name}`,
    fileName: `flat_${flat.name}_statement.pdf`,
    base64: extractBase64(doc),
    summaryJson: { paymentCount: flat.paymentHistory.length },
  };
}

export function buildBudgetTransactionsPdf(
  transactions: BudgetTransaction[],
  selectedYear: string
): GeneratedPdfPayload {
  const doc = new jsPDF();
  const filtered =
    selectedYear === 'all'
      ? transactions
      : transactions.filter((t) => String(t.date).includes(selectedYear));

  const startY = addHeader(
    doc,
    'Society Budget Transaction Ledger',
    selectedYear === 'all' ? 'All Years' : `Year: ${selectedYear}`
  );

  const rows = filtered.map((t) => [
    t.type.toUpperCase(),
    String(t.date).slice(0, 10),
    `Rs. ${Number(t.amount).toLocaleString('en-IN')}`,
    t.reason,
  ]);

  runAutoTable(doc, {
    head: [['Type', 'Date', 'Amount', 'Description']],
    body: rows.length > 0 ? rows : [['-', '-', 'Rs. 0', 'No transactions in period']],
    startY,
    theme: 'striped',
    headStyles: { fillColor: [8, 145, 178], textColor: 255, fontStyle: 'bold' },
  });

  const additions = filtered.filter((t) => t.type === 'Addition').reduce((s, t) => s + t.amount, 0);
  const deductions = filtered.filter((t) => t.type === 'Deduction').reduce((s, t) => s + t.amount, 0);
  const net = additions - deductions;

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || startY + 20) + 10;
  doc.setFontSize(10);
  doc.setTextColor(16, 185, 129);
  doc.text(`Total Income / Additions: Rs. ${additions.toLocaleString('en-IN')}`, 14, finalY);
  doc.setTextColor(186, 26, 26);
  doc.text(`Total Expenses / Deductions: Rs. ${deductions.toLocaleString('en-IN')}`, 14, finalY + 6);
  doc.setTextColor(8, 145, 178);
  doc.setFont('helvetica', 'bold');
  doc.text(`Net Balance for Period: Rs. ${net.toLocaleString('en-IN')}`, 14, finalY + 12);

  addFooter(doc);
  return {
    title: `Expense & Budget Ledger (${selectedYear === 'all' ? 'All Years' : selectedYear})`,
    reportType: 'budget_transactions',
    periodLabel: selectedYear === 'all' ? 'All Years' : `Year ${selectedYear}`,
    fileName: `budget_ledger_${selectedYear}.pdf`,
    base64: extractBase64(doc),
    summaryJson: { additions, deductions, net, count: filtered.length },
  };
}

export function buildProfitLossPdf(
  transactions: BudgetTransaction[],
  selectedYear: string
): GeneratedPdfPayload {
  const doc = new jsPDF();
  const yearTxns = transactions.filter((t) => String(t.date).includes(selectedYear));
  const income = yearTxns.filter((t) => t.type === 'Addition').reduce((s, t) => s + t.amount, 0);
  const expenses = yearTxns.filter((t) => t.type === 'Deduction').reduce((s, t) => s + t.amount, 0);
  const net = income - expenses;

  const startY = addHeader(doc, 'Society Profit & Loss Summary', `Year: ${selectedYear}`);

  doc.setFillColor(16, 185, 129);
  doc.roundedRect(14, startY, 56, 28, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text('Total Income', 42, startY + 9, { align: 'center' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`Rs. ${income.toLocaleString('en-IN')}`, 42, startY + 20, { align: 'center' });

  doc.setFillColor(186, 26, 26);
  doc.roundedRect(77, startY, 56, 28, 3, 3, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Total Expenses', 105, startY + 9, { align: 'center' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`Rs. ${expenses.toLocaleString('en-IN')}`, 105, startY + 20, { align: 'center' });

  doc.setFillColor(net >= 0 ? 8 : 186, net >= 0 ? 145 : 26, net >= 0 ? 178 : 26);
  doc.roundedRect(140, startY, 56, 28, 3, 3, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(net >= 0 ? 'Net Surplus' : 'Net Deficit', 168, startY + 9, { align: 'center' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`Rs. ${Math.abs(net).toLocaleString('en-IN')}`, 168, startY + 20, { align: 'center' });

  runAutoTable(doc, {
    head: [['Type', 'Date', 'Amount', 'Reason']],
    body: yearTxns.map((t) => [t.type, String(t.date).slice(0, 10), `Rs. ${t.amount.toLocaleString('en-IN')}`, t.reason]),
    startY: startY + 38,
    theme: 'striped',
    headStyles: { fillColor: [8, 145, 178], textColor: 255, fontStyle: 'bold' },
  });

  addFooter(doc);
  return {
    title: `Profit & Loss Statement (${selectedYear})`,
    reportType: 'profit_loss',
    periodLabel: `Year ${selectedYear}`,
    fileName: `profit_loss_${selectedYear}.pdf`,
    base64: extractBase64(doc),
    summaryJson: { income, expenses, net },
  };
}

export function buildAnnualStatementPdf(
  transactions: BudgetTransaction[],
  financialYear: string
): GeneratedPdfPayload {
  const doc = new jsPDF();
  const [startYear, endYear] = financialYear.split('-').map(Number);
  const fyTxns = transactions.filter((t) => {
    const raw = String(t.date).slice(0, 10);
    const parts = raw.split('-');
    if (parts.length !== 3) return false;
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    return (y === startYear && m >= 4) || (y === endYear && m <= 3);
  });

  const startY = addHeader(doc, 'Annual Financial Statement (Apr–Mar)', `FY ${financialYear}`);
  runAutoTable(doc, {
    head: [['Type', 'Date', 'Amount', 'Description']],
    body: fyTxns.length > 0
      ? fyTxns.map((t) => [t.type.toUpperCase(), String(t.date).slice(0, 10), `Rs. ${t.amount.toLocaleString('en-IN')}`, t.reason])
      : [['-', '-', 'Rs. 0', 'No records in this financial year']],
    startY,
    theme: 'striped',
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: 'bold' },
  });

  addFooter(doc);
  return {
    title: `Annual Financial Statement FY ${financialYear}`,
    reportType: 'annual_statement',
    periodLabel: `FY ${financialYear}`,
    fileName: `annual_statement_FY${financialYear}.pdf`,
    base64: extractBase64(doc),
    summaryJson: { count: fyTxns.length },
  };
}
