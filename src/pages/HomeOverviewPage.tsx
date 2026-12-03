/**
 * Home Overview Dashboard (Apple Minimalist - Zero Gradients, Zero Decorative Icons)
 * Compact card density across mobile screens.
 */

import { motion } from 'motion/react';
import type {
  AuthUser,
  BudgetSummary,
  ComplaintItem,
  FlatRecord,
  NavTab,
  NoticeItem,
  SharedReportSummary,
  UpiAttemptRecord,
} from '@/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function HomeOverviewPage({
  user,
  flats,
  budget,
  upiAttempts,
  complaints,
  reports,
  notices,
  monthlyRate,
  onNavigate,
}: {
  readonly user: AuthUser;
  readonly flats: Record<string, FlatRecord>;
  readonly budget: BudgetSummary;
  readonly upiAttempts: UpiAttemptRecord[];
  readonly complaints: ComplaintItem[];
  readonly reports: SharedReportSummary[];
  readonly notices: NoticeItem[];
  readonly monthlyRate: number;
  readonly onNavigate: (tab: NavTab) => void;
}) {
  const isPrivileged = user.role !== 'resident';
  const currentYear = String(new Date().getFullYear());

  const allFlatsArr = Object.values(flats);
  const openComplaints = complaints.filter((c) => c.status === 'Open' || c.status === 'In Progress').length;
  const pendingUpiCount = upiAttempts.filter((a) => a.status === 'PENDING_VERIFICATION').length;

  const myFlat = user.flatNumber ? flats[user.flatNumber] : allFlatsArr[0];
  const myYearMap = myFlat?.maintenanceStatus[currentYear] || {};
  const myPaidMonths = MONTHS.filter((m) => Boolean(myYearMap[m])).length;
  const myUnpaidMonths = 12 - myPaidMonths;
  const myPendingTotal = myUnpaidMonths * (myFlat?.maintenanceAmount || monthlyRate);
  const myPct = Math.round((myPaidMonths / 12) * 100);

  let committeePaidSlots = 0;
  allFlatsArr.forEach((f) => {
    const ym = f.maintenanceStatus[currentYear] || {};
    committeePaidSlots += MONTHS.filter((m) => Boolean(ym[m])).length;
  });
  const totalSlots = Math.max(allFlatsArr.length * 12, 1);
  const societyCollectionPct = Math.round((committeePaidSlots / totalSlots) * 100);

  return (
    <div className="space-y-3 pb-24">
      {/* Compact Top Summary Card */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="tactile-card rounded-2xl p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide">
              {isPrivileged ? 'Society Management' : `Flat ${myFlat?.name || ''} Overview`}
            </p>
            <h2 className="text-lg font-bold text-on-surface leading-tight mt-0.5">
              {user.fullName}
            </h2>
          </div>
          {user.biometricMandatory && (
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-surface-variant border border-outline-variant text-on-surface">
              Bio Locked
            </span>
          )}
        </div>

        {isPrivileged ? (
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-surface-variant border border-outline-variant p-3">
              <p className="text-[11px] text-on-surface-variant font-medium">Society Reserve</p>
              <p className="text-lg font-bold text-on-surface mt-0.5">
                Rs. {budget.totalFunds.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-surface-variant border border-outline-variant p-3">
              <p className="text-[11px] text-on-surface-variant font-medium">{currentYear} Collection</p>
              <p className="text-lg font-bold text-on-surface mt-0.5">{societyCollectionPct}% Paid</p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-surface-variant border border-outline-variant p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-on-surface-variant font-medium">
                {currentYear} Status ({myPaidMonths}/12 Paid)
              </p>
              <p className="text-base font-bold text-on-surface mt-0.5 truncate">
                {myUnpaidMonths === 0
                  ? `All Clear (${currentYear})`
                  : `Rs. ${myPendingTotal.toLocaleString('en-IN')} Pending`}
              </p>
              <div className="w-32 h-1.5 rounded-full bg-outline-variant mt-1.5 overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: `${myPct}%` }} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('maintenance')}
              className="tactile-cta px-4 py-2.5 rounded-xl text-xs font-bold flex-shrink-0"
            >
              Pay Now
            </button>
          </div>
        )}
      </motion.section>

      {/* Compact Quick Action Grid */}
      <section className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('maintenance')}
          className="tactile-card rounded-2xl p-3.5 text-left space-y-1 hover:border-on-surface transition-colors"
        >
          <div className="flex items-center justify-between text-on-surface-variant text-xs font-semibold">
            <span>{isPrivileged ? 'Flats' : 'Dues'}</span>
            <span>→</span>
          </div>
          <p className="text-base font-bold text-on-surface">
            {isPrivileged ? `${allFlatsArr.length} Units` : `${myPaidMonths} / 12 Paid`}
          </p>
          <p className="text-[11px] text-on-surface-variant">
            {isPrivileged ? `${pendingUpiCount} UPI pending review` : `${myUnpaidMonths} pending`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="tactile-card rounded-2xl p-3.5 text-left space-y-1 hover:border-on-surface transition-colors"
        >
          <div className="flex items-center justify-between text-on-surface-variant text-xs font-semibold">
            <span>Reports</span>
            <span>→</span>
          </div>
          <p className="text-base font-bold text-on-surface">{reports.length} Shared</p>
          <p className="text-[11px] text-on-surface-variant">5th-to-5th & Yearly PDFs</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('complaints')}
          className="tactile-card rounded-2xl p-3.5 text-left space-y-1 hover:border-on-surface transition-colors"
        >
          <div className="flex items-center justify-between text-on-surface-variant text-xs font-semibold">
            <span>Complaints</span>
            <span>→</span>
          </div>
          <p className="text-base font-bold text-on-surface">{openComplaints} Active</p>
          <p className="text-[11px] text-on-surface-variant">
            {isPrivileged ? 'Manage tickets' : 'Raise / track issue'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(isPrivileged ? 'budget' : 'maintenance')}
          className="tactile-card rounded-2xl p-3.5 text-left space-y-1 hover:border-on-surface transition-colors"
        >
          <div className="flex items-center justify-between text-on-surface-variant text-xs font-semibold">
            <span>{isPrivileged ? 'Ledger' : 'Rate'}</span>
            <span>→</span>
          </div>
          <p className="text-base font-bold text-on-surface">Rs. {monthlyRate}/mo</p>
          <p className="text-[11px] text-on-surface-variant">
            {isPrivileged ? 'Income & expense P/L' : 'Verified & failed UPI logs'}
          </p>
        </button>
      </section>

      {/* Compact Notice Board */}
      <section className="tactile-card rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface">
            Society Notice Board
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('complaints')}
            className="text-xs font-bold text-on-surface underline underline-offset-4"
          >
            View All
          </button>
        </div>

        <div className="space-y-2">
          {notices.slice(0, 3).map((notice) => (
            <article
              key={notice.id}
              className="rounded-xl p-3 bg-surface-variant border border-outline-variant space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-on-surface">{notice.title}</span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-container text-on-primary-container">
                  {notice.category}
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant leading-relaxed">{notice.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Recent UPI Attempts (Residents) */}
      {!isPrivileged && upiAttempts.length > 0 && (
        <section className="tactile-card rounded-2xl p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface">
            Recent UPI Attempts
          </h3>
          {upiAttempts.slice(0, 3).map((att) => (
            <div
              key={att.txn_ref}
              className="flex items-center justify-between py-2 border-b last:border-b-0 border-outline-variant text-xs"
            >
              <div>
                <p className="font-bold text-on-surface">
                  {att.months.join(', ')} ({att.year})
                </p>
                <p className="text-[11px] text-on-surface-variant">{att.upi_app_name || 'UPI'}</p>
              </div>
              <div className="text-right">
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
        </section>
      )}
    </div>
  );
}
