/**
 * Offline Sandbox Data Store (Preview Mode)
 *
 * Allows testing every Android & UI workflow (all 4 roles, mandatory biometric gate,
 * UPI dummy QR payment chooser, complaint lifecycle, shared PDF preview) immediately
 * before linking a Neon PostgreSQL database. Kept strictly isolated from live server auth.
 */

import type {
  AuthUser,
  BudgetSummary,
  ComplaintItem,
  FlatRecord,
  NoticeItem,
  NotificationItem,
  SharedReportSummary,
  UpiAttemptRecord,
  UpiConfig,
  UserRole,
} from '@/types';
import { buildMonthlyFifthToFifthPdf, buildProfitLossPdf } from './pdfGenerator';

const FLOOR_MAP: Record<string, string[]> = {
  '1st Floor': ['101', '102', '103', '104'],
  '2nd Floor': ['201', '202', '203', '204'],
  '3rd Floor': ['301', '302', '303', '304'],
  '4th Floor': ['401', '402', '403', '404'],
  '5th Floor': ['501', '502', '503', '504'],
  '6th Floor': ['601', '602', '603', '604'],
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface SandboxState {
  flats: Record<string, FlatRecord>;
  budget: BudgetSummary;
  upiConfig: UpiConfig;
  upiAttempts: UpiAttemptRecord[];
  complaints: ComplaintItem[];
  reports: SharedReportSummary[];
  notices: NoticeItem[];
  notifications: NotificationItem[];
}

function createInitialSandbox(): SandboxState {
  const flats: Record<string, FlatRecord> = {};
  const years = ['2023', '2024', '2025', '2026', '2027', '2028'];

  Object.entries(FLOOR_MAP).forEach(([floor, nums]) => {
    nums.forEach((flatNum) => {
      const mStatus: Record<string, Record<string, boolean>> = {};
      years.forEach((y) => {
        mStatus[y] = {};
        MONTHS.forEach((m, idx) => {
          mStatus[y][m] = y === '2026' ? idx < 9 : y < '2026';
        });
      });
      if (flatNum === '101') {
        mStatus['2026']['Oct'] = false;
        mStatus['2026']['Nov'] = false;
        mStatus['2026']['Dec'] = false;
      }

      flats[flatNum] = {
        id: flatNum,
        name: flatNum,
        floor,
        status: flatNum === '204' ? 'Rented' : flatNum === '504' ? 'Empty' : 'Owned',
        ownerName:
          flatNum === '303'
            ? 'Kush Shah'
            : flatNum === '101'
            ? 'Aarav Patel'
            : flatNum === '204'
            ? 'Meera Desai'
            : `Owner Flat ${flatNum}`,
        ownerPhone: flatNum === '303' ? '+91 9426557314' : `+91 98250${flatNum.padStart(5, '0')}`,
        maintenanceAmount: 500,
        emails:
          flatNum === '101'
            ? ['s22cp38@gmail.com']
            : flatNum === '303'
            ? ['kushshah900@gmail.com']
            : [`owner${flatNum}@example.com`],
        maintenanceStatus: mStatus,
        paymentHistory: [
          {
            id: Number(flatNum) * 10 + 1,
            date: '2026-09-10',
            year: 2026,
            months: ['Jul (2026)', 'Aug (2026)', 'Sep (2026)'],
            amount: 1500,
            mode: 'UPI',
            utrNumber: `62541098${flatNum}1`,
            remarks: 'Quarterly maintenance transfer',
            recordedBy: 'treasurer',
          },
        ],
      };
    });
  });

  const history = [
    { id: 1, type: 'Addition' as const, date: '2026-09-10', amount: 36000, reason: 'Q3 Maintenance Collection (24 Flats)', recordedBy: 'treasurer' },
    { id: 2, type: 'Deduction' as const, date: '2026-09-18', amount: 6800, reason: 'AMC Lift Servicing & Safety Inspection', recordedBy: 'secretary' },
    { id: 3, type: 'Deduction' as const, date: '2026-10-04', amount: 4200, reason: 'Overhead Water Tank Cleaning & Chlorination', recordedBy: 'treasurer' },
    { id: 4, type: 'Addition' as const, date: '2026-11-02', amount: 12000, reason: 'October Maintenance Receipts', recordedBy: 'treasurer' },
    { id: 5, type: 'Addition' as const, date: '2026-11-18', amount: 4500, reason: 'Late Cycle Maintenance Settlements', recordedBy: 'treasurer' },
    { id: 6, type: 'Deduction' as const, date: '2026-11-25', amount: 2150, reason: 'Gate Security Lighting & CCTV Servicing', recordedBy: 'secretary' },
  ];

  const monthlyCyclePdf = buildMonthlyFifthToFifthPdf(history);
  const samplePdf = buildProfitLossPdf(history, '2026', 'english_calendar');

  return {
    flats,
    budget: {
      totalFunds: 39350,
      history,
    },
    upiConfig: {
      vpa: 'shreejicomplex.dummy@okaxis',
      payeeName: 'Shreeji Complex CHS',
      merchantCode: '0000',
      monthlyAmount: 500,
      qrMode: 'DUMMY',
      qrNote: 'Dummy Society QR active for testing. Secretary can replace it once bank QR is ready.',
      sampleUpiUri:
        'upi://pay?pa=shreejicomplex.dummy@okaxis&pn=Shreeji%20Complex%20CHS&mc=0000&am=500.00&cu=INR',
    },
    upiAttempts: [
      {
        id: 101,
        txn_ref: 'SJC20261115001',
        flat_number: '101',
        initiated_by: 'resident_101',
        year: 2026,
        months: ['Sep'],
        amount: 500,
        upi_app_name: 'Google Pay',
        utr_number: '631822901452',
        status: 'VERIFIED',
        verified_by: 'treasurer',
        created_at: '2026-09-12T10:14:00Z',
      },
      {
        id: 102,
        txn_ref: 'SJC20261128002',
        flat_number: '101',
        initiated_by: 'resident_101',
        year: 2026,
        months: ['Oct'],
        amount: 500,
        upi_app_name: 'HDFC PayZapp',
        status: 'FAILED',
        failure_reason: 'Bank server timeout reported by PSP',
        created_at: '2026-11-28T16:40:00Z',
      },
      {
        id: 103,
        txn_ref: 'SJC20261202003',
        flat_number: '102',
        initiated_by: 'resident_102',
        year: 2026,
        months: ['Oct', 'Nov'],
        amount: 1000,
        upi_app_name: 'ICICI iMobile',
        utr_number: '633719842201',
        status: 'PENDING_VERIFICATION',
        created_at: '2026-12-02T11:20:00Z',
      },
    ],
    complaints: [
      {
        id: 1,
        flat_number: '101',
        raised_by: 'resident_101',
        category: 'Water',
        priority: 'High',
        title: 'Low morning water pressure on 1st floor',
        description: 'Morning supply valve pressure drops between 7:00 AM and 8:00 AM near wing B.',
        status: 'In Progress',
        resolution_note: 'Plumber scheduled to inspect main riser valve tomorrow morning.',
        resolved_by: 'secretary',
        created_at: '2026-11-29T08:15:00Z',
        updated_at: '2026-11-30T10:00:00Z',
      },
      {
        id: 2,
        flat_number: '303',
        raised_by: 'resident_303',
        category: 'Lift',
        priority: 'Medium',
        title: 'Cabin fan rattling in passenger lift',
        description: 'Noticeable vibration noise when descending from 6th floor.',
        status: 'Open',
        created_at: '2026-12-01T14:20:00Z',
        updated_at: '2026-12-01T14:20:00Z',
      },
    ],
    reports: [
      {
        id: 2,
        title: monthlyCyclePdf.title,
        report_type: monthlyCyclePdf.reportType,
        period_label: monthlyCyclePdf.periodLabel,
        file_name: monthlyCyclePdf.fileName,
        summary_json: monthlyCyclePdf.summaryJson,
        shared_by: 'treasurer',
        shared_by_role: 'treasurer',
        created_at: new Date().toISOString(),
        pdf_base64: monthlyCyclePdf.base64,
      },
      {
        id: 1,
        title: samplePdf.title,
        report_type: samplePdf.reportType,
        period_label: samplePdf.periodLabel,
        file_name: samplePdf.fileName,
        summary_json: samplePdf.summaryJson,
        shared_by: 'treasurer',
        shared_by_role: 'treasurer',
        created_at: '2026-12-01T18:00:00Z',
        pdf_base64: samplePdf.base64,
      },
    ],
    notices: [
      {
        id: 1,
        title: 'Dummy UPI QR Active for App Testing',
        body: 'This release uses a dummy society UPI QR code for safe testing. Once the official society bank QR is uploaded in Settings, Pay Now will route directly to that account.',
        category: 'Maintenance',
        pinned: true,
        posted_by: 'secretary',
        created_at: '2026-12-03T09:00:00Z',
      },
      {
        id: 2,
        title: 'Quarterly Terrace Water Tank Cleaning',
        body: 'Water supply will remain paused on Sunday from 10:00 AM to 1:30 PM for chlorination and tank cleaning.',
        category: 'Water',
        pinned: false,
        posted_by: 'secretary',
        created_at: '2026-12-02T12:00:00Z',
      },
    ],
    notifications: [
      {
        id: 1,
        title: 'New Society Report Shared',
        message: 'Profit & Loss Statement (2026) is ready for in-app preview in the Reports tab.',
        event_type: 'report_shared',
        is_read: false,
        created_at: '2026-12-01T18:00:00Z',
      },
      {
        id: 2,
        title: 'Complaint Updated — Flat 101',
        message: 'Status changed to In Progress: Plumber scheduled to inspect riser valve.',
        event_type: 'complaint_updated',
        is_read: false,
        created_at: '2026-11-30T10:00:00Z',
      },
    ],
  };
}

let memoryState: SandboxState | null = null;

export function getSandboxState(): SandboxState {
  if (!memoryState) {
    memoryState = createInitialSandbox();
  }
  return memoryState;
}

export function resetSandboxState(): void {
  memoryState = createInitialSandbox();
}

export function getSandboxPersona(role: UserRole): AuthUser {
  const map: Record<UserRole, AuthUser> = {
    secretary: {
      username: 'demo_secretary',
      email: 'kushshah.ce@gmail.com',
      fullName: 'Kush Shah (Secretary)',
      role: 'secretary',
      flatNumber: '303',
      biometricMandatory: true,
      hasAcceptedLegal: false,
    },
    treasurer: {
      username: 'demo_treasurer',
      email: 'treasurer@shreejicomplex.local',
      fullName: 'Society Treasurer',
      role: 'treasurer',
      flatNumber: '201',
      biometricMandatory: true,
      hasAcceptedLegal: false,
    },
    committee_member: {
      username: 'demo_committee',
      email: 'committee@shreejicomplex.local',
      fullName: 'Committee Member',
      role: 'committee_member',
      flatNumber: '402',
      biometricMandatory: true,
      hasAcceptedLegal: false,
    },
    resident: {
      username: 'demo_resident_101',
      email: 's22cp38@gmail.com',
      fullName: 'Resident (Flat 101)',
      role: 'resident',
      flatNumber: '101',
      biometricMandatory: false,
      hasAcceptedLegal: false,
    },
  };
  return map[role];
}
