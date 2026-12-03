/**
 * Root Application Coordinator for Shreeji Complex Finance.
 * Manages Session Auth, Mandatory Biometric Blur Gate for Privileged Roles,
 * First-Time Legal Consent Onboarding, Notification Drawer, and Adaptive Theme.
 */

import { useCallback, useEffect, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { X, Bell, CheckCircle2 } from 'lucide-react';
import type {
  AuthUser,
  BudgetSummary,
  ComplaintItem,
  FlatRecord,
  NavTab,
  NoticeItem,
  NotificationItem,
  SharedReportSummary,
  ToastMessage,
  UpiAttemptRecord,
  UpiConfig,
} from '@/types';
import {
  checkActiveSession,
  fetchBudget,
  fetchComplaints,
  fetchFlats,
  fetchNotices,
  fetchNotifications,
  fetchSharedReports,
  fetchUpiAttempts,
  fetchUpiConfig,
  logoutSession,
  markNotificationRead,
  recordLegalConsent,
} from '@/services/api';
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '@/data/legalContent';
import { setScreenSecureFlag } from '@/services/nativeBridge';
import {
  BackdropBlurBiometricLock,
  LegalConsentOnboardingModal,
} from '@/components/common/BrandAndMotion';
import { BottomNavbar, TopAppBar } from '@/components/navigation/NavigationChrome';
import { AuthScreenHost } from '@/pages/AuthPages';
import { HomeOverviewPage } from '@/pages/HomeOverviewPage';
import { MaintenancePage } from '@/pages/MaintenancePage';
import { BudgetPage, ReportsPage } from '@/pages/BudgetAndReportsPages';
import { ComplaintsPage, SettingsPage } from '@/pages/ComplaintsAndSettingsPages';

const DEFAULT_UPI_CONFIG: UpiConfig = {
  vpa: 'shreejicomplex.dummy@okaxis',
  payeeName: 'Shreeji Complex CHS',
  merchantCode: '0000',
  monthlyAmount: 500,
  qrMode: 'DUMMY',
  qrNote: 'Dummy Society QR configured',
  sampleUpiUri:
    'upi://pay?pa=shreejicomplex.dummy@okaxis&pn=Shreeji%20Complex%20CHS&mc=0000&am=500.00&cu=INR',
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [biometricUnlocked, setBiometricUnlocked] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('shreeji_dark') === 'true');

  const [flats, setFlats] = useState<Record<string, FlatRecord>>({});
  const [budget, setBudget] = useState<BudgetSummary>({ totalFunds: 0, history: [] });
  const [upiConfig, setUpiConfig] = useState<UpiConfig>(DEFAULT_UPI_CONFIG);
  const [upiAttempts, setUpiAttempts] = useState<UpiAttemptRecord[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [reports, setReports] = useState<SharedReportSummary[]>([]);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [notifOpen, setNotifOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (message: string, severity: ToastMessage['severity'] = 'info') => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, message, severity }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('shreeji_dark', String(darkMode));
  }, [darkMode]);

  const loadWorkspaceData = useCallback(async (currentUser: AuthUser) => {
    const [fData, bData, uCfg, uAttempts, cData, rData, nNotices, nFeed] = await Promise.all([
      fetchFlats(currentUser).catch(() => ({})),
      fetchBudget().catch(() => ({ totalFunds: 0, history: [] })),
      fetchUpiConfig().catch(() => DEFAULT_UPI_CONFIG),
      fetchUpiAttempts(currentUser).catch(() => []),
      fetchComplaints(currentUser).catch(() => []),
      fetchSharedReports().catch(() => []),
      fetchNotices().catch(() => []),
      fetchNotifications().catch(() => []),
    ]);

    setFlats(fData);
    setBudget(bData);
    setUpiConfig(uCfg);
    setUpiAttempts(uAttempts);
    setComplaints(cData);
    setReports(rData);
    setNotices(nNotices);
    setNotifications(nFeed);
  }, []);

  useEffect(() => {
    checkActiveSession()
      .then((sessionUser) => {
        if (sessionUser) {
          setUser(sessionUser);
          const alreadyBio =
            !sessionUser.biometricMandatory ||
            sessionStorage.getItem('shreeji_biometric_verified') === sessionUser.username;
          setBiometricUnlocked(alreadyBio);
          void setScreenSecureFlag(sessionUser.biometricMandatory);
        }
      })
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (user && biometricUnlocked) {
      void loadWorkspaceData(user);
    }
  }, [user, biometricUnlocked, loadWorkspaceData]);

  // Re-lock privileged committee accounts when app resumes from background
  useEffect(() => {
    const subPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive && user?.biometricMandatory) {
        sessionStorage.removeItem('shreeji_biometric_verified');
        setBiometricUnlocked(false);
      }
    });
    const backPromise = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (notifOpen) {
        setNotifOpen(false);
      } else if (activeTab !== 'home') {
        setActiveTab('home');
      } else if (!canGoBack) {
        void CapacitorApp.exitApp();
      }
    });

    return () => {
      void subPromise.then((h) => h.remove()).catch(() => {});
      void backPromise.then((h) => h.remove()).catch(() => {});
    };
  }, [user, activeTab, notifOpen]);

  const handleAuthenticated = (loggedUser: AuthUser) => {
    setUser(loggedUser);
    setActiveTab('home');
    const needsBio = loggedUser.biometricMandatory;
    setBiometricUnlocked(!needsBio);
    void setScreenSecureFlag(needsBio);
  };

  const handleLogout = async () => {
    await logoutSession();
    setUser(null);
    setBiometricUnlocked(false);
    setNotifOpen(false);
    showToast('Signed out securely.', 'info');
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--md-sys-color-background)]">
        <div className="w-10 h-10 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreenHost onAuthenticated={handleAuthenticated} />;
  }

  const isPrivileged = user.role !== 'resident';
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="min-h-screen bg-[var(--md-sys-color-background)] text-on-surface flex flex-col">
      <TopAppBar
        user={user}
        unreadCount={unreadCount}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onOpenNotifications={() => setNotifOpen(true)}
      />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 pt-4">
        {activeTab === 'home' && (
          <HomeOverviewPage
            user={user}
            flats={flats}
            budget={budget}
            upiAttempts={upiAttempts}
            complaints={complaints}
            reports={reports}
            notices={notices}
            monthlyRate={upiConfig.monthlyAmount}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'maintenance' && (
          <MaintenancePage
            user={user}
            flats={flats}
            upiConfig={upiConfig}
            upiAttempts={upiAttempts}
            monthlyRate={upiConfig.monthlyAmount}
            onReload={() => loadWorkspaceData(user)}
            showToast={showToast}
          />
        )}

        {activeTab === 'budget' && isPrivileged && (
          <BudgetPage
            user={user}
            budget={budget}
            onReload={() => loadWorkspaceData(user)}
            showToast={showToast}
          />
        )}

        {activeTab === 'reports' && <ReportsPage reports={reports} showToast={showToast} />}

        {activeTab === 'complaints' && (
          <ComplaintsPage
            user={user}
            complaints={complaints}
            notices={notices}
            onReload={() => loadWorkspaceData(user)}
            showToast={showToast}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            user={user}
            flats={flats}
            upiConfig={upiConfig}
            monthlyRate={upiConfig.monthlyAmount}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            onReload={() => loadWorkspaceData(user)}
            onLogout={() => void handleLogout()}
            showToast={showToast}
          />
        )}
      </main>

      <BottomNavbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isPrivileged={isPrivileged}
      />

      {/* Mandatory Non-Cancellable Backdrop Blur Biometric Gate for Committee Roles */}
      {user.biometricMandatory && !biometricUnlocked && (
        <BackdropBlurBiometricLock
          user={user}
          onUnlocked={() => setBiometricUnlocked(true)}
          onSignOut={() => void handleLogout()}
        />
      )}

      {/* First-Login Legal & Android Notification Consent Onboarding */}
      {biometricUnlocked && !user.hasAcceptedLegal && (
        <LegalConsentOnboardingModal
          user={user}
          onComplete={async (notifGranted) => {
            await recordLegalConsent(
              user,
              PRIVACY_POLICY.version,
              TERMS_OF_SERVICE.version,
              notifGranted
            );
            setUser({ ...user, hasAcceptedLegal: true });
            showToast('Welcome to Shreeji Complex Finance.', 'success');
          }}
        />
      )}

      {/* Notifications Drawer */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-sm">
          <div className="glass-surface-strong w-full max-w-sm h-full p-5 pt-safe pb-safe flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-primary" />
                <h2 className="text-base font-extrabold text-on-surface">Notifications</h2>
              </div>
              <button type="button" onClick={() => setNotifOpen(false)} className="touch-target flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
              {notifications.length === 0 ? (
                <p className="text-xs text-on-surface-variant text-center pt-10">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      void markNotificationRead(n.id);
                      setNotifications((prev) =>
                        prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x))
                      );
                    }}
                    className={`w-full text-left rounded-2xl p-3 border transition-colors ${
                      n.is_read
                        ? 'bg-surface/60 border-outline-variant'
                        : 'bg-primary-container/40 border-primary/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-on-surface">{n.title}</span>
                      {n.is_read && <CheckCircle2 className="w-3.5 h-3.5 text-success" />}
                    </div>
                    <p className="text-2xs text-on-surface-variant mt-0.5">{n.message}</p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Stack */}
      <div className="fixed top-16 right-3 left-3 sm:left-auto sm:w-80 z-50 space-y-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="glass-surface-strong rounded-2xl px-4 py-3 text-xs font-bold text-on-surface shadow-xl pointer-events-auto border-l-4 border-l-primary"
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
