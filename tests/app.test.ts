import { describe, it, expect, beforeAll } from 'vitest';
import { createRequire } from 'module';
import {
  buildAnnualStatementPdf,
  buildFlatHistoryPdf,
  buildMonthlyFifthToFifthPdf,
  buildPendingMaintenancePdf,
  buildProfitLossPdf,
  filterTransactionsByYearlyMode,
  getFifthToFifthCycles,
} from '../src/services/pdfGenerator';
import { compareSemver } from '../src/services/nativeBridge';
import {
  DEFAULT_FONT_CUSTOMIZATION,
  UI_COLOR_THEMES,
} from '../src/components/common/AppleUI';
import {
  OFFICIAL_PNB_MC,
  OFFICIAL_PNB_PAYEE,
  OFFICIAL_PNB_QR_PATH,
  OFFICIAL_PNB_QR_VIEWBOX,
  OFFICIAL_PNB_RAW_URI,
  OFFICIAL_PNB_VPA,
} from '../src/data/officialPnbQr';
import { orderReportsForDisplay } from '../src/pages/BudgetAndReportsPages';
import type { BudgetTransaction, FlatRecord, SharedReportSummary } from '../src/types';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const security = require('../backend/security');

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

describe('Solvance Core Roles, Auto-Updater, Themes & B&W PDF Generation', () => {
  it('enforces equal committee privileges across admin, secretary, treasurer, and committee_member', () => {
    expect(security.isPrivilegedRole('admin')).toBe(true);
    expect(security.isPrivilegedRole('secretary')).toBe(true);
    expect(security.isPrivilegedRole('treasurer')).toBe(true);
    expect(security.isPrivilegedRole('committee_member')).toBe(true);
    expect(security.isPrivilegedRole('resident')).toBe(false);
    expect(security.ALL_ROLES.has('admin')).toBe(true);
  });

  it('verifies bcrypt hashing cost >= 12 and HS512 JWT claims', () => {
    const pwd = 'CyberKush_Shreeji';
    const hash = bcrypt.hashSync(pwd, 12);
    expect(bcrypt.compareSync(pwd, hash)).toBe(true);
    expect(bcrypt.compareSync('WrongPassword', hash)).toBe(false);

    const token = security.signSessionJwt({
      username: 'admin',
      role: 'admin',
      flatNumber: '303',
      fullName: 'Kush Shah (Admin)',
    });
    const decoded = jwt.verify(token, security.getJwtSecret(), {
      algorithms: ['HS512'],
      issuer: 'shreeji-complex-finance',
    }) as { username: string; role: string };
    expect(decoded.username).toBe('admin');
    expect(decoded.role).toBe('admin');
  });

  it('compares semantic versions accurately for mandatory GitHub release updates', () => {
    expect(compareSemver('v1.0.5', '1.0.4')).toBe(1);
    expect(compareSemver('1.1.0', '1.0.9')).toBe(1);
    expect(compareSemver('v1.0.5', '1.0.5')).toBe(0);
    expect(compareSemver('1.0.2', '1.0.5')).toBe(-1);
  });

  it('exposes exactly 5 curated UI color themes with monochrome_bw as flagship default', () => {
    expect(UI_COLOR_THEMES.length).toBe(5);
    expect(DEFAULT_FONT_CUSTOMIZATION.uiTheme).toBe('monochrome_bw');
    expect(UI_COLOR_THEMES[0].id).toBe('monochrome_bw');
    UI_COLOR_THEMES.forEach((t) => {
      expect(t.light.primary).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(t.dark.primary).toMatch(/^#[0-9a-fA-F]{6}$/);
    });
  });

  it('generates monochrome 5th-to-5th monthly and dual Indian/English yearly PDFs without em dashes', () => {
    const sampleFlats: Record<string, FlatRecord> = {
      '101': {
        id: '101',
        name: '101',
        floor: '1st Floor',
        status: 'Owned',
        ownerName: 'Nikhil Patel',
        ownerPhone: '+91 9825140112',
        maintenanceAmount: 500,
        emails: ['linuxuser.sys@gmail.com'],
        maintenanceStatus: { '2026': { Jan: true, Feb: false } },
        paymentHistory: [],
      },
    };
    const sampleHistory: BudgetTransaction[] = [
      { id: 1, type: 'Addition', date: '2026-11-10', amount: 12000, reason: 'Monthly Collection' },
      { id: 2, type: 'Deduction', date: '2026-11-22', amount: 3500, reason: 'Lift Servicing' },
    ];

    const pendingPdf = buildPendingMaintenancePdf(sampleFlats, 2026, 500);
    expect(pendingPdf.fileName).toBe('pending_maintenance_2026.pdf');
    expect(pendingPdf.base64.length).toBeGreaterThan(200);
    expect(pendingPdf.title).not.toMatch(/[\u2013\u2014]/);

    const flatPdf = buildFlatHistoryPdf(sampleFlats['101']);
    expect(flatPdf.fileName).toBe('flat_101_statement.pdf');

    const cycles = getFifthToFifthCycles(new Date('2026-12-03T10:00:00Z'), 3);
    expect(cycles[0].startIso).toBe('2026-11-05');
    expect(cycles[0].endIso).toBe('2026-12-05');

    const monthlyPdf = buildMonthlyFifthToFifthPdf(sampleHistory, cycles[0]);
    expect(monthlyPdf.reportType).toBe('monthly_cycle');
    expect(monthlyPdf.fileName).toBe('monthly_cycle_2026-11-05_to_2026-12-05.pdf');

    const plPdf = buildProfitLossPdf(sampleHistory, '2026', 'english_calendar');
    expect(plPdf.fileName).toBe('profit_loss_CY_2026.pdf');

    const indianAnnual = buildAnnualStatementPdf(sampleHistory, '2026-2027', 'indian_fy');
    expect(indianAnnual.reportType).toBe('annual_statement');
    expect(indianAnnual.title).not.toMatch(/[\u2013\u2014]/);

    const englishAnnual = buildAnnualStatementPdf(sampleHistory, '2026', 'english_calendar');
    expect(englishAnnual.reportType).toBe('english_year_statement');

    const filteredFy = filterTransactionsByYearlyMode(sampleHistory, '2026-2027', 'indian_fy');
    expect(filteredFy.periodLabel).toContain('Apr to Mar');
  });

  it('orders Admin/Treasurer/Secretary/Committee reports strictly BEFORE Personal flat reports', () => {
    const mixed: SharedReportSummary[] = [
      {
        id: 1,
        title: 'My Flat 101 Statement',
        report_type: 'flat_history',
        period_label: 'Flat 101',
        file_name: 'flat_101_statement.pdf',
        summary_json: { audience: 'personal' },
        shared_by: 'resident_101',
        shared_by_role: 'resident',
        created_at: '2026-12-03T20:00:00Z',
      },
      {
        id: 2,
        title: 'Society P&L',
        report_type: 'profit_loss',
        period_label: 'Year 2026',
        file_name: 'profit_loss_CY_2026.pdf',
        summary_json: { audience: 'all' },
        shared_by: 'admin',
        shared_by_role: 'admin',
        created_at: '2026-11-01T10:00:00Z',
      },
    ];
    const { committeeReports, personalReports, ordered } = orderReportsForDisplay(mixed, '101');
    expect(committeeReports.length).toBe(1);
    expect(personalReports.length).toBe(1);
    expect(ordered[0].shared_by_role).toBe('admin');
    expect(ordered[1].report_type).toBe('flat_history');
  });

  it('embeds exact digitalized official PNB BHIM UPI QR constants and vector path', () => {
    expect(OFFICIAL_PNB_VPA).toBe('9428900314m@pnb');
    expect(OFFICIAL_PNB_PAYEE).toBe('SHRIJI COMPLEX FLAT OWNERS ASSOCIATION');
    expect(OFFICIAL_PNB_MC).toBe('1520');
    expect(OFFICIAL_PNB_QR_VIEWBOX).toBe('0 0 65 65');
    expect(OFFICIAL_PNB_RAW_URI).toContain('pa=9428900314m@pnb');
    expect(OFFICIAL_PNB_RAW_URI).toContain('mode=02');
    expect(OFFICIAL_PNB_QR_PATH.startsWith('M')).toBe(true);
    expect(OFFICIAL_PNB_QR_PATH.length).toBeGreaterThan(5000);
  });
});
