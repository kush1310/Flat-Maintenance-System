/**
 * Monochrome Black-and-White Financial PDF Generator (jsPDF + jspdf-autotable).
 * Produces high-contrast architectural statements featuring Baron-Script-inspired
 * editorial masthead typography, strict zero-color archival tables, automated
 * 5th-to-5th monthly settlement cycles, and dual Indian/English yearly statements.
 */

import { jsPDF } from 'jspdf';
import autoTableImport from 'jspdf-autotable';
import type { BudgetTransaction, FlatRecord, ReportType } from '@/types';

/**
 * Invokes jspdf-autotable across both Vite ESM browser bundles and Vitest CJS environments.
 *
 * @param doc     - Active jsPDF document instance.
 * @param options - Configuration object accepted by jspdf-autotable.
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
const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export type YearlyCalendarMode = 'indian_fy' | 'english_calendar';

export interface FifthToFifthCycle {
  readonly startIso: string;
  readonly endIso: string;
  readonly label: string;
  readonly shortLabel: string;
}

export interface GeneratedPdfPayload {
  readonly title: string;
  readonly reportType: ReportType;
  readonly periodLabel: string;
  readonly fileName: string;
  readonly base64: string;
  readonly summaryJson: Record<string, unknown>;
}

/**
 * Computes the formatted ISO date string YYYY-MM-DD in local calendar coordinates.
 */
function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats an ISO date string into an archival display form such as "05 Nov 2026".
 */
function formatArchivalDate(iso: string): string {
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const [y, m, d] = parts;
  return `${String(d).padStart(2, '0')} ${MONTHS_SHORT[(m - 1 + 12) % 12]} ${y}`;
}

/**
 * Builds selectable 5th-to-5th monthly settlement windows anchored on the 5th of each month.
 * For instance, when running between 05 Nov and 05 Dec, or immediately after 05 Dec,
 * returns the 5th-to-5th window matching society billing closure rules.
 */
export function getFifthToFifthCycles(referenceDate: Date = new Date(), count = 6): FifthToFifthCycle[] {
  const cycles: FifthToFifthCycle[] = [];
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth();

  for (let offset = 0; offset < count; offset++) {
    const endDate = new Date(y, m - offset, 5);
    const startDate = new Date(y, m - offset - 1, 5);
    const startIso = toLocalIsoDate(startDate);
    const endIso = toLocalIsoDate(endDate);
    const startMonthName = MONTHS_FULL[startDate.getMonth()];
    const endMonthName = MONTHS_FULL[endDate.getMonth()];
    cycles.push({
      startIso,
      endIso,
      label: `5th ${startMonthName} ${startDate.getFullYear()} to 5th ${endMonthName} ${endDate.getFullYear()}`,
      shortLabel: `05 ${MONTHS_SHORT[startDate.getMonth()]} -> 05 ${MONTHS_SHORT[endDate.getMonth()]} ${endDate.getFullYear()}`,
    });
  }

  return cycles;
}

/**
 * Attempts to rasterize the Baron-Script-inspired editorial society masthead on a
 * crisp white canvas when running inside a DOM/WebView environment, falling back cleanly
 * to Times Bold Italic in Node/SSR unit test runtimes.
 */
function renderBaronScriptMastheadImage(): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000000';
    ctx.font = 'italic 600 54px "Cormorant Garamond", "Brush Script MT", Georgia, serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('Solvance  —  Shreeji Complex', 0, 48);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Draws the pure black-and-white architectural document header without color fills.
 */
function addHeader(doc: jsPDF, title: string, subtitle: string): number {
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 210, 297, 'F');

  const mastheadPng = renderBaronScriptMastheadImage();
  if (mastheadPng) {
    doc.addImage(mastheadPng, 'PNG', 16, 10, 128, 12.8);
  } else {
    doc.setTextColor(0, 0, 0);
    doc.setFont('times', 'bolditalic');
    doc.setFontSize(20);
    doc.text('Solvance — Shreeji Complex', 16, 19);
  }

  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bolditalic');
  doc.setFontSize(14);
  doc.text(title, 16, 29);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(40, 40, 40);
  doc.text(subtitle, 194, 17, { align: 'right' });
  doc.text(`Issued: ${formatArchivalDate(toLocalIsoDate(new Date()))}`, 194, 23, { align: 'right' });
  doc.text('SHREEJI COMPLEX FINANCE RECORD', 194, 29, { align: 'right' });

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(16, 33, 194, 33);
  doc.setLineWidth(0.15);
  doc.line(16, 34.4, 194, 34.4);

  return 41;
}

/**
 * Renders the mandatory monochrome legal declaration footer on every generated page.
 */
function addFooter(doc: jsPDF): void {
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const h = doc.internal.pageSize.height;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.line(16, h - 16, 194, h - 16);

    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.text('This is a digitally generated report, no signature required.', 16, h - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(60, 60, 60);
    doc.text('Shreeji Complex Co-operative Housing Society | Helpline: +91 9426557314', 16, h - 5.5);
    doc.text(`Page ${i} of ${pageCount}`, 194, h - 10, { align: 'right' });
  }
}

/**
 * Shared pure-monochrome table style configuration for jspdf-autotable.
 */
function monochromeTableStyles() {
  return {
    theme: 'grid' as const,
    margin: { left: 16, right: 16, bottom: 22 },
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 3.2,
      textColor: [0, 0, 0] as [number, number, number],
      fillColor: [255, 255, 255] as [number, number, number],
      lineColor: [38, 38, 38] as [number, number, number],
      lineWidth: 0.2,
    },
    headStyles: {
      font: 'helvetica',
      fontStyle: 'bold' as const,
      fontSize: 9,
      textColor: [0, 0, 0] as [number, number, number],
      fillColor: [242, 242, 242] as [number, number, number],
      lineColor: [0, 0, 0] as [number, number, number],
      lineWidth: 0.35,
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250] as [number, number, number],
    },
  };
}

function extractBase64(doc: jsPDF): string {
  const dataUri = doc.output('datauristring');
  return dataUri.includes('base64,') ? dataUri.split('base64,')[1] : dataUri;
}

/**
 * Draws a monochrome bordered summary grid without colored fill boxes.
 */
function drawMonochromeKpiRow(
  doc: jsPDF,
  startY: number,
  cards: ReadonlyArray<{ label: string; value: string }>
): number {
  const totalWidth = 178;
  const gap = 4;
  const cardWidth = (totalWidth - gap * (cards.length - 1)) / cards.length;
  const cardHeight = 20;

  cards.forEach((card, idx) => {
    const x = 16 + idx * (cardWidth + gap);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.setFillColor(255, 255, 255);
    doc.rect(x, startY, cardWidth, cardHeight, 'FD');

    doc.setTextColor(64, 64, 64);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(card.label.toUpperCase(), x + cardWidth / 2, startY + 6.5, { align: 'center' });

    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(card.value, x + cardWidth / 2, startY + 15, { align: 'center' });
  });

  return startY + cardHeight + 7;
}

/**
 * Filters society ledger transactions according to either Indian Financial Year
 * (April 1 to March 31) or English Calendar Year (January 1 to December 31).
 */
export function filterTransactionsByYearlyMode(
  transactions: BudgetTransaction[],
  periodValue: string,
  mode: YearlyCalendarMode
): { items: BudgetTransaction[]; periodLabel: string; fileToken: string } {
  if (mode === 'english_calendar') {
    const cleanYear = periodValue.includes('-') ? periodValue.split('-')[0] : periodValue;
    const items = transactions.filter((t) => String(t.date).slice(0, 4) === cleanYear);
    return {
      items,
      periodLabel: `Calendar Year ${cleanYear} (Jan–Dec)`,
      fileToken: `CY_${cleanYear}`,
    };
  }

  const parts = periodValue.includes('-')
    ? periodValue.split('-').map(Number)
    : [Number(periodValue), Number(periodValue) + 1];
  const startYear = parts[0];
  const endYear = parts[1] || startYear + 1;

  const items = transactions.filter((t) => {
    const raw = String(t.date).slice(0, 10);
    const seg = raw.split('-').map(Number);
    if (seg.length !== 3 || seg.some(Number.isNaN)) return false;
    const [y, m] = seg;
    return (y === startYear && m >= 4) || (y === endYear && m <= 3);
  });

  return {
    items,
    periodLabel: `Indian FY ${startYear}-${endYear} (Apr–Mar)`,
    fileToken: `FY_${startYear}_${endYear}`,
  };
}

/**
 * Generates the pure black-and-white Pending Maintenance Report for all flats in a calendar year.
 */
export function buildPendingMaintenancePdf(
  flats: Record<string, FlatRecord>,
  year: number,
  unitAmount: number
): GeneratedPdfPayload {
  const doc = new jsPDF();
  const startY = addHeader(doc, 'Pending Maintenance Statement', `Assessment Year: ${year}`);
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
        rows.push([
          `Flat ${flat.name}`,
          flat.ownerName || `Flat ${flat.name} Holder`,
          flat.status,
          unpaid.join(', '),
          `Rs. ${due.toLocaleString('en-IN')}`,
        ]);
      }
    });

  const nextY = drawMonochromeKpiRow(doc, startY, [
    { label: 'Pending Units', value: String(rows.length) },
    { label: 'Monthly Unit Rate', value: `Rs. ${unitAmount.toLocaleString('en-IN')}` },
    { label: 'Total Outstanding', value: `Rs. ${totalDue.toLocaleString('en-IN')}` },
  ]);

  runAutoTable(doc, {
    ...monochromeTableStyles(),
    head: [['Flat No.', 'Owner / Member', 'Occupancy', 'Unpaid Months', 'Amount Due']],
    body: rows.length > 0 ? rows : [['All Flats', '-', 'Current', 'Zero pending dues', 'Rs. 0']],
    startY: nextY,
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

/**
 * Generates an individual flat's complete payment receipt ledger in monochrome black-and-white.
 */
export function buildFlatHistoryPdf(flat: FlatRecord): GeneratedPdfPayload {
  const doc = new jsPDF();
  const startY = addHeader(
    doc,
    `Flat ${flat.name} Maintenance Statement`,
    `Status: ${flat.status} | Owner: ${flat.ownerName || `Flat ${flat.name}`}`
  );
  const rows = flat.paymentHistory.map((p) => [
    formatArchivalDate(String(p.date)),
    Array.isArray(p.months) ? p.months.join(', ') : String(p.months),
    `Rs. ${Number(p.amount).toLocaleString('en-IN')}`,
    p.mode,
    p.utrNumber || p.remarks || 'N/A',
  ]);

  const totalPaid = flat.paymentHistory.reduce((acc, p) => acc + Number(p.amount || 0), 0);
  const nextY = drawMonochromeKpiRow(doc, startY, [
    { label: 'Unit', value: `Flat ${flat.name}` },
    { label: 'Recorded Receipts', value: String(flat.paymentHistory.length) },
    { label: 'Cumulative Paid', value: `Rs. ${totalPaid.toLocaleString('en-IN')}` },
  ]);

  runAutoTable(doc, {
    ...monochromeTableStyles(),
    head: [['Date', 'Months Covered', 'Amount', 'Mode', 'UTR / Remarks']],
    body: rows.length > 0 ? rows : [['-', 'No recorded payments yet', 'Rs. 0', '-', '-']],
    startY: nextY,
  });

  addFooter(doc);
  return {
    title: `Flat ${flat.name} Payment History`,
    reportType: 'flat_history',
    periodLabel: `Flat ${flat.name}`,
    fileName: `flat_${flat.name}_statement.pdf`,
    base64: extractBase64(doc),
    summaryJson: { paymentCount: flat.paymentHistory.length, totalPaid },
  };
}

/**
 * Generates the itemized Budget & Expense Transaction Ledger in strict black-and-white.
 */
export function buildBudgetTransactionsPdf(
  transactions: BudgetTransaction[],
  selectedYear: string
): GeneratedPdfPayload {
  const doc = new jsPDF();
  const filtered =
    selectedYear === 'all'
      ? transactions
      : transactions.filter((t) => String(t.date).includes(selectedYear));

  const additions = filtered.filter((t) => t.type === 'Addition').reduce((s, t) => s + t.amount, 0);
  const deductions = filtered.filter((t) => t.type === 'Deduction').reduce((s, t) => s + t.amount, 0);
  const net = additions - deductions;

  const startY = addHeader(
    doc,
    'Society Budget Transaction Ledger',
    selectedYear === 'all' ? 'Scope: All Recorded Years' : `Period: ${selectedYear}`
  );

  const nextY = drawMonochromeKpiRow(doc, startY, [
    { label: 'Income / Additions', value: `Rs. ${additions.toLocaleString('en-IN')}` },
    { label: 'Expenses / Deductions', value: `Rs. ${deductions.toLocaleString('en-IN')}` },
    { label: net >= 0 ? 'Net Surplus' : 'Net Deficit', value: `Rs. ${Math.abs(net).toLocaleString('en-IN')}` },
  ]);

  const rows = filtered.map((t) => [
    t.type.toUpperCase(),
    formatArchivalDate(String(t.date)),
    `Rs. ${Number(t.amount).toLocaleString('en-IN')}`,
    t.reason,
  ]);

  runAutoTable(doc, {
    ...monochromeTableStyles(),
    head: [['Entry Type', 'Date', 'Amount', 'Description / Purpose']],
    body: rows.length > 0 ? rows : [['-', '-', 'Rs. 0', 'No transactions in selected period']],
    startY: nextY,
  });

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

/**
 * Generates the automatic 5th-to-5th monthly settlement cycle PDF report
 * (for example, 5th November to 5th December) in pure black and white.
 */
export function buildMonthlyFifthToFifthPdf(
  transactions: BudgetTransaction[],
  cycle?: FifthToFifthCycle
): GeneratedPdfPayload {
  const activeCycle = cycle || getFifthToFifthCycles(new Date(), 1)[0];
  const cycleTxns = transactions.filter((t) => {
    const d = String(t.date).slice(0, 10);
    return d >= activeCycle.startIso && d <= activeCycle.endIso;
  });

  const income = cycleTxns.filter((t) => t.type === 'Addition').reduce((s, t) => s + t.amount, 0);
  const expenses = cycleTxns.filter((t) => t.type === 'Deduction').reduce((s, t) => s + t.amount, 0);
  const net = income - expenses;

  const doc = new jsPDF();
  const startY = addHeader(doc, 'Monthly Society Settlement Report (5th to 5th)', activeCycle.label);
  const nextY = drawMonochromeKpiRow(doc, startY, [
    { label: 'Cycle Collections', value: `Rs. ${income.toLocaleString('en-IN')}` },
    { label: 'Cycle Expenses', value: `Rs. ${expenses.toLocaleString('en-IN')}` },
    { label: net >= 0 ? 'Cycle Surplus' : 'Cycle Deficit', value: `Rs. ${Math.abs(net).toLocaleString('en-IN')}` },
  ]);

  runAutoTable(doc, {
    ...monochromeTableStyles(),
    head: [['Entry Type', 'Date', 'Amount', 'Particulars / Narration']],
    body:
      cycleTxns.length > 0
        ? cycleTxns.map((t) => [
            t.type.toUpperCase(),
            formatArchivalDate(String(t.date)),
            `Rs. ${Number(t.amount).toLocaleString('en-IN')}`,
            t.reason,
          ])
        : [['-', '-', 'Rs. 0', `No entries recorded between ${activeCycle.startIso} and ${activeCycle.endIso}`]],
    startY: nextY,
  });

  addFooter(doc);
  return {
    title: `Monthly Settlement (${activeCycle.shortLabel})`,
    reportType: 'monthly_cycle',
    periodLabel: activeCycle.label,
    fileName: `monthly_cycle_${activeCycle.startIso}_to_${activeCycle.endIso}.pdf`,
    base64: extractBase64(doc),
    summaryJson: {
      startIso: activeCycle.startIso,
      endIso: activeCycle.endIso,
      income,
      expenses,
      net,
      count: cycleTxns.length,
    },
  };
}

/**
 * Generates a monochrome Profit & Loss summary aligned to either Indian Financial Year
 * (April–March) or English Calendar Year (January–December).
 */
export function buildProfitLossPdf(
  transactions: BudgetTransaction[],
  selectedPeriod: string,
  mode: YearlyCalendarMode = 'english_calendar'
): GeneratedPdfPayload {
  const { items: yearTxns, periodLabel, fileToken } = filterTransactionsByYearlyMode(
    transactions,
    selectedPeriod,
    mode
  );
  const income = yearTxns.filter((t) => t.type === 'Addition').reduce((s, t) => s + t.amount, 0);
  const expenses = yearTxns.filter((t) => t.type === 'Deduction').reduce((s, t) => s + t.amount, 0);
  const net = income - expenses;

  const doc = new jsPDF();
  const startY = addHeader(doc, 'Society Profit & Loss Summary', periodLabel);
  const nextY = drawMonochromeKpiRow(doc, startY, [
    { label: 'Total Income', value: `Rs. ${income.toLocaleString('en-IN')}` },
    { label: 'Total Expenses', value: `Rs. ${expenses.toLocaleString('en-IN')}` },
    { label: net >= 0 ? 'Net Surplus' : 'Net Deficit', value: `Rs. ${Math.abs(net).toLocaleString('en-IN')}` },
  ]);

  runAutoTable(doc, {
    ...monochromeTableStyles(),
    head: [['Type', 'Date', 'Amount', 'Reason / Particulars']],
    body:
      yearTxns.length > 0
        ? yearTxns.map((t) => [
            t.type.toUpperCase(),
            formatArchivalDate(String(t.date)),
            `Rs. ${t.amount.toLocaleString('en-IN')}`,
            t.reason,
          ])
        : [['-', '-', 'Rs. 0', 'No ledger entries in this period']],
    startY: nextY,
  });

  addFooter(doc);
  return {
    title: `Profit & Loss Statement (${periodLabel})`,
    reportType: 'profit_loss',
    periodLabel,
    fileName: `profit_loss_${fileToken}.pdf`,
    base64: extractBase64(doc),
    summaryJson: { income, expenses, net, mode },
  };
}

/**
 * Generates an Annual Financial Statement under either Indian Financial Year
 * (April to March) or English Calendar Year (January to December) rules.
 */
export function buildAnnualStatementPdf(
  transactions: BudgetTransaction[],
  periodValue: string,
  mode: YearlyCalendarMode = 'indian_fy'
): GeneratedPdfPayload {
  const { items, periodLabel, fileToken } = filterTransactionsByYearlyMode(
    transactions,
    periodValue,
    mode
  );
  const income = items.filter((t) => t.type === 'Addition').reduce((s, t) => s + t.amount, 0);
  const expenses = items.filter((t) => t.type === 'Deduction').reduce((s, t) => s + t.amount, 0);
  const net = income - expenses;

  const doc = new jsPDF();
  const startY = addHeader(
    doc,
    mode === 'indian_fy'
      ? 'Annual Financial Statement (Indian FY: Apr–Mar)'
      : 'Annual Financial Statement (Calendar Year: Jan–Dec)',
    periodLabel
  );

  const nextY = drawMonochromeKpiRow(doc, startY, [
    { label: 'Annual Receipts', value: `Rs. ${income.toLocaleString('en-IN')}` },
    { label: 'Annual Outgoings', value: `Rs. ${expenses.toLocaleString('en-IN')}` },
    { label: net >= 0 ? 'Closing Surplus' : 'Closing Deficit', value: `Rs. ${Math.abs(net).toLocaleString('en-IN')}` },
  ]);

  runAutoTable(doc, {
    ...monochromeTableStyles(),
    head: [['Type', 'Date', 'Amount', 'Description']],
    body:
      items.length > 0
        ? items.map((t) => [
            t.type.toUpperCase(),
            formatArchivalDate(String(t.date)),
            `Rs. ${t.amount.toLocaleString('en-IN')}`,
            t.reason,
          ])
        : [['-', '-', 'Rs. 0', 'No records in selected annual window']],
    startY: nextY,
  });

  addFooter(doc);
  return {
    title: `Annual Financial Statement — ${periodLabel}`,
    reportType: mode === 'indian_fy' ? 'annual_statement' : 'english_year_statement',
    periodLabel,
    fileName: `annual_statement_${fileToken}.pdf`,
    base64: extractBase64(doc),
    summaryJson: { count: items.length, income, expenses, net, mode },
  };
}
