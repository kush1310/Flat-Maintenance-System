/**
 * Home Overview Dashboard (Role-Aware: Resident vs Committee/Treasurer/Secretary)
 */

import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  FileText,
  Megaphone,
  MessageSquareWarning,
  QrCode,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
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

  // Compute statistics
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
    <div className="space-y-4 pb-28">
      {/* Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="cyan-hero-gradient rounded-3xl p-5 text-white shadow-xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-cyan-100">
              {isPrivileged ? 'Society Management Command' : `Welcome Home, Flat ${myFlat?.name || ''}`}
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight mt-0.5">{user.fullName}</h2>
          </div>
          {user.biometricMandatory && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-white/20 backdrop-blur-sm">
              <ShieldCheck className="w-3.5 h-3.5" />
              Bio Protected
            </span>
          )}
        </div>

        {isPrivileged ? (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3.5">
              <p className="text-[11px] text-cyan-100 font-medium">Total Society Reserve</p>
              <p className="text-xl font-extrabold mt-0.5">
                Rs. {budget.totalFunds.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3.5">
              <p className="text-[11px] text-cyan-100 font-medium">{currentYear} Collection</p>
              <p className="text-xl font-extrabold mt-0.5">{societyCollectionPct}% Paid</p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-cyan-100 font-semibold">
                {currentYear} Maintenance Progress ({myPaidMonths}/12 months)
              </p>
              <p className="text-xl font-extrabold mt-0.5">
                {myUnpaidMonths === 0
                  ? 'All Clear for ' + currentYear
                  : `Rs. ${myPendingTotal.toLocaleString('en-IN')} Pending`}
              </p>
              <div className="w-40 h-2 rounded-full bg-white/25 mt-2 overflow-hidden">
                <div className="h-full bg-white rounded-full transition-all" style={{ width: `${myPct}%` }} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('maintenance')}
              className="px-4 py-3 rounded-2xl bg-white text-cyan-700 text-xs font-extrabold shadow-md flex items-center gap-1.5 flex-shrink-0"
            >
              <QrCode className="w-4 h-4" />
              <span>Pay Now</span>
            </button>
          </div>
        )}
      </motion.section>

      {/* Quick KPI Grid */}
      <section className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('maintenance')}
          className="tactile-card rounded-2xl p-4 text-left space-y-1.5 hover:border-primary transition-colors"
        >
          <div className="flex items-center justify-between">
            <Building2 className="w-5 h-5 text-primary" />
            <ArrowUpRight className="w-4 h-4 text-on-surface-variant" />
          </div>
          <p className="text-lg font-extrabold text-on-surface">
            {isPrivileged ? `${allFlatsArr.length} Flats` : `${myPaidMonths} / 12 Paid`}
          </p>
          <p className="text-2xs text-on-surface-variant font-medium">
            {isPrivileged
              ? `${pendingUpiCount} UPI payment(s) awaiting approval`
              : `${myUnpaidMonths} month(s) pending in ${currentYear}`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="tactile-card rounded-2xl p-4 text-left space-y-1.5 hover:border-primary transition-colors"
        >
          <div className="flex items-center justify-between">
            <FileText className="w-5 h-5 text-tealdepth" />
            <ArrowUpRight className="w-4 h-4 text-on-surface-variant" />
          </div>
          <p className="text-lg font-extrabold text-on-surface">{reports.length} Shared</p>
          <p className="text-2xs text-on-surface-variant font-medium">
            Tap to preview & download society PDFs
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('complaints')}
          className="tactile-card rounded-2xl p-4 text-left space-y-1.5 hover:border-primary transition-colors"
        >
          <div className="flex items-center justify-between">
            <MessageSquareWarning className="w-5 h-5 text-warning" />
            <ArrowUpRight className="w-4 h-4 text-on-surface-variant" />
          </div>
          <p className="text-lg font-extrabold text-on-surface">{openComplaints} Active</p>
          <p className="text-2xs text-on-surface-variant font-medium">
            {isPrivileged ? 'Society maintenance tickets' : 'Raise or track flat issues'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(isPrivileged ? 'budget' : 'maintenance')}
          className="tactile-card rounded-2xl p-4 text-left space-y-1.5 hover:border-primary transition-colors"
        >
          <div className="flex items-center justify-between">
            <Wallet className="w-5 h-5 text-success" />
            <ArrowUpRight className="w-4 h-4 text-on-surface-variant" />
          </div>
          <p className="text-lg font-extrabold text-on-surface">Rs. {monthlyRate}/mo</p>
          <p className="text-2xs text-on-surface-variant font-medium">
            {isPrivileged ? 'Manage funds & P/L statements' : 'View failed & verified UPI logs'}
          </p>
        </button>
      </section>

      {/* Pinned & Recent Notices */}
      <section className="tactile-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-extrabold text-on-surface">Society Notice Board</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('complaints')}
            className="text-2xs font-bold text-primary"
          >
            View All
          </button>
        </div>

        <div className="space-y-2.5">
          {notices.slice(0, 3).map((notice) => (
            <article
              key={notice.id}
              className="rounded-2xl p-3 bg-surface-variant/80 border border-outline-variant space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-on-surface">{notice.title}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-container text-on-primary-container">
                  {notice.category}
                </span>
              </div>
              <p className="text-2xs text-on-surface-variant leading-relaxed">{notice.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Resident Recent Payment Status Summary */}
      {!isPrivileged && upiAttempts.length > 0 && (
        <section className="tactile-card rounded-3xl p-4 space-y-2.5">
          <h3 className="text-sm font-extrabold text-on-surface">Recent UPI Attempts</h3>
          {upiAttempts.slice(0, 3).map((att) => (
            <div
              key={att.txn_ref}
              className="flex items-center justify-between py-2 border-b last:border-b-0 border-outline-variant text-xs"
            >
              <div className="flex items-center gap-2">
                {att.status === 'VERIFIED' ? (
                  <CheckCircle2 className="w-4 h-4 text-success" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-warning" />
                )}
                <div>
                  <p className="font-bold text-on-surface">
                    {att.months.join(', ')} ({att.year})
                  </p>
                  <p className="text-2xs text-on-surface-variant">{att.upi_app_name || 'UPI'}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-extrabold text-on-surface">Rs. {att.amount}</p>
                <p className="text-[10px] font-bold text-primary">{att.status}</p>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
