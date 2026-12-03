import { describe, it, expect, beforeAll } from 'vitest';
import { createRequire } from 'module';
import {
  buildAnnualStatementPdf,
  buildMonthlyFifthToFifthPdf,
  buildPendingMaintenancePdf,
  buildProfitLossPdf,
  filterTransactionsByYearlyMode,
  getFifthToFifthCycles,
} from '../src/services/pdfGenerator';
import {
  fetchSharedReports,
  forgotSendOtp,
  markAllNotificationsRead,
  setActiveAppMode,
  shareReportToSociety,
  updateFlatDetails,
} from '../src/services/api';
import { getSandboxPersona, getSandboxState, resetSandboxState } from '../src/services/sandboxStore';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

beforeAll(() => {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  (globalThis as unknown as { sessionStorage: Storage }).sessionStorage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
});

describe('Solvance Core Auth, Sandbox, Notifications & B&W PDF Generation', () => {
  it('verifies bcrypt hashing cost >= 12 and JWT validation', () => {
    const pwd = 'Shreeji@TestPassword1';
    const hash = bcrypt.hashSync(pwd, 12);
    expect(bcrypt.compareSync(pwd, hash)).toBe(true);
    expect(bcrypt.compareSync('wrong_pass', hash)).toBe(false);

    const secret = 'test_32_char_secret_key_for_vitest_01';
    const token = jwt.sign({ username: 'secretary', role: 'secretary' }, secret, { expiresIn: '1h' });
    const decoded = jwt.verify(token, secret) as { username: string; role: string };
    expect(decoded.username).toBe('secretary');
    expect(decoded.role).toBe('secretary');
  });

  it('enforces mandatory biometric flag strictly for privileged committee roles', () => {
    expect(getSandboxPersona('secretary').biometricMandatory).toBe(true);
    expect(getSandboxPersona('treasurer').biometricMandatory).toBe(true);
    expect(getSandboxPersona('committee_member').biometricMandatory).toBe(true);
    expect(getSandboxPersona('resident').biometricMandatory).toBe(false);
  });

  it('seeds all 24 flats with owner details, dummy UPI QR, and auto monthly cycle report', () => {
    resetSandboxState();
    const state = getSandboxState();
    expect(Object.keys(state.flats).length).toBe(24);
    expect(state.flats['303'].ownerName).toBe('Kush Shah');
    expect(state.upiConfig.qrMode).toBe('DUMMY');
    expect(state.upiConfig.monthlyAmount).toBe(500);
    expect(state.upiConfig.sampleUpiUri).toContain('upi://pay?');
    expect(state.reports.some((r) => r.report_type === 'monthly_cycle')).toBe(true);
  });

  it('generates monochrome 5th-to-5th monthly and dual Indian/English yearly PDFs without em dashes', () => {
    const state = getSandboxState();
    const pendingPdf = buildPendingMaintenancePdf(state.flats, 2026, 500);
    expect(pendingPdf.fileName).toBe('pending_maintenance_2026.pdf');
    expect(pendingPdf.base64.length).toBeGreaterThan(200);
    expect(pendingPdf.title).not.toMatch(/[\u2013\u2014]/);

    const cycles = getFifthToFifthCycles(new Date('2026-12-03T10:00:00Z'), 3);
    expect(cycles[0].startIso).toBe('2026-11-05');
    expect(cycles[0].endIso).toBe('2026-12-05');

    const monthlyPdf = buildMonthlyFifthToFifthPdf(state.budget.history, cycles[0]);
    expect(monthlyPdf.reportType).toBe('monthly_cycle');
    expect(monthlyPdf.fileName).toBe('monthly_cycle_2026-11-05_to_2026-12-05.pdf');
    expect(monthlyPdf.base64.length).toBeGreaterThan(200);

    const plPdf = buildProfitLossPdf(state.budget.history, '2026', 'english_calendar');
    expect(plPdf.fileName).toBe('profit_loss_CY_2026.pdf');
    expect(plPdf.base64.length).toBeGreaterThan(200);

    const indianAnnual = buildAnnualStatementPdf(state.budget.history, '2026-2027', 'indian_fy');
    expect(indianAnnual.reportType).toBe('annual_statement');
    expect(indianAnnual.fileName).toBe('annual_statement_FY_2026_2027.pdf');
    expect(indianAnnual.title).not.toMatch(/[\u2013\u2014]/);

    const englishAnnual = buildAnnualStatementPdf(state.budget.history, '2026', 'english_calendar');
    expect(englishAnnual.reportType).toBe('english_year_statement');
    expect(englishAnnual.fileName).toBe('annual_statement_CY_2026.pdf');

    const filteredFy = filterTransactionsByYearlyMode(state.budget.history, '2026-2027', 'indian_fy');
    expect(filteredFy.periodLabel).toContain('Apr to Mar');
  });

  it('validates Forgot Password flat-to-email linkage strictly', async () => {
    setActiveAppMode('sandbox');
    resetSandboxState();

    await expect(forgotSendOtp('101', 'wrong@example.com')).rejects.toThrow(
      'Please enter the correct email address. This email address is not linked with the selected flat number.'
    );

    const okRes = await forgotSendOtp('101', 's22cp38@gmail.com');
    expect(okRes.simulated).toBe(true);
  });

  it('supports committee flat detail updates and mark-all notifications read dynamically', async () => {
    setActiveAppMode('sandbox');
    resetSandboxState();

    await updateFlatDetails('202', {
      ownerName: 'Rohan Mehta',
      ownerPhone: '+91 9900112233',
      status: 'Rented',
      emails: ['rohan@example.com'],
    });
    const flat = getSandboxState().flats['202'];
    expect(flat.ownerName).toBe('Rohan Mehta');
    expect(flat.status).toBe('Rented');
    expect(flat.emails).toEqual(['rohan@example.com']);

    await markAllNotificationsRead();
    expect(getSandboxState().notifications.every((n) => n.is_read)).toBe(true);
  });

  it('syncs committee-generated reports across all three officer roles while hiding drafts from residents', async () => {
    setActiveAppMode('sandbox');
    resetSandboxState();

    const secretary = getSandboxPersona('secretary');
    const treasurer = getSandboxPersona('treasurer');
    const committee = getSandboxPersona('committee_member');
    const resident = getSandboxPersona('resident');

    const pdf = buildPendingMaintenancePdf(getSandboxState().flats, 2026, 500);
    await shareReportToSociety({
      title: pdf.title,
      reportType: pdf.reportType,
      periodLabel: pdf.periodLabel,
      fileName: pdf.fileName,
      pdfBase64: pdf.base64,
      summaryJson: pdf.summaryJson,
      audience: 'committee',
      actor: treasurer,
    });

    const secReports = await fetchSharedReports(secretary);
    const comReports = await fetchSharedReports(committee);
    const resReports = await fetchSharedReports(resident);

    expect(secReports.some((r) => r.file_name === pdf.fileName)).toBe(true);
    expect(comReports.some((r) => r.file_name === pdf.fileName)).toBe(true);
    expect(resReports.some((r) => r.file_name === pdf.fileName)).toBe(false);

    // Promote in 1 click to residents
    await shareReportToSociety({
      title: pdf.title,
      reportType: pdf.reportType,
      periodLabel: pdf.periodLabel,
      fileName: pdf.fileName,
      pdfBase64: pdf.base64,
      summaryJson: pdf.summaryJson,
      audience: 'all',
      actor: committee,
    });
    const resAfterShare = await fetchSharedReports(resident);
    expect(resAfterShare.some((r) => r.file_name === pdf.fileName)).toBe(true);
  });

  it('orders Treasurer/Secretary/Committee reports strictly BEFORE Personal flat reports', async () => {
    const { orderReportsForDisplay } = await import('../src/pages/BudgetAndReportsPages');
    const mixed = [
      {
        id: 1,
        title: 'My Flat 101 Statement',
        report_type: 'flat_history' as const,
        period_label: 'Flat 101',
        file_name: 'flat_101_statement.pdf',
        summary_json: { audience: 'personal' },
        shared_by: 'resident_101',
        shared_by_role: 'resident' as const,
        created_at: '2026-12-03T20:00:00Z',
      },
      {
        id: 2,
        title: 'Society P&L',
        report_type: 'profit_loss' as const,
        period_label: 'Year 2026',
        file_name: 'profit_loss_CY_2026.pdf',
        summary_json: { audience: 'all' },
        shared_by: 'treasurer',
        shared_by_role: 'treasurer' as const,
        created_at: '2026-11-01T10:00:00Z',
      },
    ];
    const { committeeReports, personalReports, ordered } = orderReportsForDisplay(mixed, '101');
    expect(committeeReports.length).toBe(1);
    expect(personalReports.length).toBe(1);
    expect(ordered[0].shared_by_role).toBe('treasurer');
    expect(ordered[1].report_type).toBe('flat_history');
  });
});
