/**
 * Root Application Coordinator for Solvance (Shreeji Complex Finance).
 *
 * Features:
 * - Instant-response Lenis smooth scrolling with pause/resume lock when modals open
 * - Screenshots permitted globally by default; FLAG_SECURE activated only during UPI payment stage
 * - Mandatory BackdropBlurBiometricLock for Secretary, Treasurer, and Committee Member roles
 * - Deduplicated Toast System (2500ms initial expiry, max 3000ms single-toast cap on repeat triggers)
 * - Dynamic Notifications Drawer with Mark as Read & Mark All Read + Sign-Out Confirmation Modal
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import { App as CapacitorApp } from '@capacitor/app';
import type {
  AuthUser,
  BudgetSummary,
  ComplaintItem,
  FlatRecord,
  FontCustomization,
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
  markAllNotificationsRead,
  markNotificationRead,
  recordLegalConsent,
} from '@/services/api';
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '@/data/legalContent';
import { closeAppFromMemoryNative, isNativeAndroid, setScreenSecureFlag } from '@/services/nativeBridge';
import {
  BackdropBlurBiometricLock,
  LegalConsentOnboardingModal,
} from '@/components/common/BrandAndMotion';
import {
  applyFontCustomization,
  loadFontCustomization,
  MaterialIcon,
  SignOutConfirmModal,
  useBodyScrollLock,
} from '@/components/common/AppleUI';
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
  const [fontPrefs, setFontPrefs] = useState<FontCustomization>(() => loadFontCustomization());

  const [flats, setFlats] = useState<Record<string, FlatRecord>>({});
  const [budget, setBudget] = useState<BudgetSummary>({ totalFunds: 0, history: [] });
  const [upiConfig, setUpiConfig] = useState<UpiConfig>(DEFAULT_UPI_CONFIG);
  const [upiAttempts, setUpiAttempts] = useState<UpiAttemptRecord[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [reports, setReports] = useState<SharedReportSummary[]>([]);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [notifOpen, setNotifOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<Map<string, { timer: ReturnType<typeof setTimeout>; createdAt: number }>>(
    new Map()
  );
  const lastActivityRef = useRef<number>(Date.now());

  useBodyScrollLock(notifOpen);

  /**
   * Native 120Hz Chromium compositor touch scrolling runs natively on Android/touch screens;
   * Lenis wheel smoothing runs strictly on desktop mouse/trackpad environments so Android
   * touch panning from any screen position works instantaneously without touch listeners.
   */
  useEffect(() => {
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
    if (isNativeAndroid()) return;
    const hasFinePointer = window.matchMedia?.('(pointer: fine)').matches ?? false;
    if (!hasFinePointer) return;

    let rafId = 0;
    let lenisInstance: Lenis | null = null;
    try {
      lenisInstance = new Lenis({
        duration: 0.24,
        lerp: 0.42,
        smoothWheel: true,
        syncTouch: false,
      });
      window.__solvanceLenis = lenisInstance;

      const raf = (time: number) => {
        lenisInstance?.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    } catch {
      /* ignore inside headless/node DOM stubs */
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (lenisInstance) {
        lenisInstance.destroy();
      }
      delete window.__solvanceLenis;
    };
  }, []);

  /**
   * Deduplicated Toast Notification System:
   * - Never stacks duplicate messages simultaneously on screen.
   * - Initial display duration is 2500ms; re-triggering renews expiry within a 3000ms cap.
   */
  const showToast = useCallback(
    (message: string, severity: ToastMessage['severity'] = 'info') => {
      const normalized = message.trim();
      const now = Date.now();
      const existing = toastTimersRef.current.get(normalized);

      if (existing) {
        clearTimeout(existing.timer);
        const remainingCap = Math.max(400, 3000 - (now - existing.createdAt));
        const nextDelay = Math.min(2500, remainingCap);
        const timer = setTimeout(() => {
          toastTimersRef.current.delete(normalized);
          setToasts((prev) => prev.filter((t) => t.message !== normalized));
        }, nextDelay);
        toastTimersRef.current.set(normalized, { timer, createdAt: existing.createdAt });
        return;
      }

      const id = `${now}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message: normalized, severity, expiresAt: now + 2500 }]);
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(normalized);
        setToasts((prev) => prev.filter((t) => t.message !== normalized));
      }, 2500);
      toastTimersRef.current.set(normalized, { timer, createdAt: now });
    },
    []
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', darkMode);
    localStorage.setItem('shreeji_dark', String(darkMode));
    applyFontCustomization(fontPrefs, darkMode);
  }, [darkMode, fontPrefs]);

  const loadWorkspaceData = useCallback(async (currentUser: AuthUser) => {
    const [fData, bData, uCfg, uAttempts, cData, rData, nNotices, nFeed] = await Promise.all([
      fetchFlats(currentUser).catch(() => ({})),
      fetchBudget().catch(() => ({ totalFunds: 0, history: [] })),
      fetchUpiConfig().catch(() => DEFAULT_UPI_CONFIG),
      fetchUpiAttempts(currentUser).catch(() => []),
      fetchComplaints(currentUser).catch(() => []),
      fetchSharedReports(currentUser).catch(() => []),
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
    // Ensure screenshots remain enabled globally on launch (locked only during payment sheets)
    void setScreenSecureFlag(false);
    checkActiveSession()
      .then((sessionUser) => {
        if (sessionUser) {
          setUser(sessionUser);
          const alreadyBio =
            !sessionUser.biometricMandatory ||
            sessionStorage.getItem('shreeji_biometric_verified') === sessionUser.username;
          setBiometricUnlocked(alreadyBio);
        }
      })
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (user && biometricUnlocked) {
      void loadWorkspaceData(user);
    }
  }, [user, biometricUnlocked, loadWorkspaceData]);

  // Automatically sync workspace data & committee reports when navigating tabs or every 20s
  useEffect(() => {
    if (!user || !biometricUnlocked) return;
    if (activeTab === 'reports') {
      void loadWorkspaceData(user);
    }
    const interval = setInterval(() => {
      void loadWorkspaceData(user);
    }, 20000);
    return () => clearInterval(interval);
  }, [user, biometricUnlocked, activeTab, loadWorkspaceData]);

  // Strict 5-minute user inactivity timeout -> automatically evict & close app from RAM
  useEffect(() => {
    const INACTIVITY_LIMIT_MS = 5 * 60 * 1000;
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ['pointerdown', 'touchstart', 'keydown', 'scroll'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const timer = setInterval(() => {
      if (Date.now() - lastActivityRef.current >= INACTIVITY_LIMIT_MS) {
        void closeAppFromMemoryNative();
      }
    }, 15000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      clearInterval(timer);
    };
  }, []);

  // Re-lock privileged committee accounts when app resumes from background
  useEffect(() => {
    const subPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        if (Date.now() - lastActivityRef.current >= 5 * 60 * 1000) {
          void closeAppFromMemoryNative();
        }
      } else if (user?.biometricMandatory) {
        sessionStorage.removeItem('shreeji_biometric_verified');
        setBiometricUnlocked(false);
      }
    });
    const backPromise = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (signOutConfirmOpen) {
        setSignOutConfirmOpen(false);
      } else if (notifOpen) {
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
  }, [user, activeTab, notifOpen, signOutConfirmOpen]);

  const handleAuthenticated = (loggedUser: AuthUser) => {
    setUser(loggedUser);
    setActiveTab('home');
    const needsBio = loggedUser.biometricMandatory;
    setBiometricUnlocked(!needsBio);
    void setScreenSecureFlag(false);
  };

  const performConfirmedLogout = async () => {
    setSignOutConfirmOpen(false);
    await logoutSession();
    setUser(null);
    setBiometricUnlocked(false);
    setNotifOpen(false);
    void setScreenSecureFlag(false);
    showToast('Signed out securely.', 'info');
  };

  const handleMarkSingleRead = (id: number) => {
    void markNotificationRead(id);
    setNotifications((prev) => prev.map((x) => (x.id === id ? { ...x, is_read: true } : x)));
  };

  const handleMarkAllRead = () => {
    void markAllNotificationsRead();
    setNotifications((prev) => prev.map((x) => ({ ...x, is_read: true })));
    showToast('All notifications marked as read.', 'success');
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--md-sys-color-background)]">
        <div className="w-8 h-8 rounded-full border-2 border-outline border-t-on-surface animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreenHost onAuthenticated={handleAuthenticated} />;
  }

  const isPrivileged = user.role !== 'resident';
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="min-h-screen bg-[var(--md-sys-color-background)] text-on-surface flex flex-col transition-colors duration-200">
      <TopAppBar
        user={user}
        unreadCount={unreadCount}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onOpenNotifications={() => setNotifOpen(true)}
      />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 pt-3.5">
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

        {activeTab === 'reports' && (
          <ReportsPage
            user={user}
            flats={flats}
            budget={budget}
            monthlyRate={upiConfig.monthlyAmount}
            reports={reports}
            onReload={() => loadWorkspaceData(user)}
            showToast={showToast}
          />
        )}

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
            fontPrefs={fontPrefs}
            onUpdateFontPrefs={setFontPrefs}
            onToggleDark={() => setDarkMode((d) => !d)}
            onReload={() => loadWorkspaceData(user)}
            onLogout={() => setSignOutConfirmOpen(true)}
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
          onSignOut={() => setSignOutConfirmOpen(true)}
        />
      )}

      {/* First-Login Legal & Mandatory Notification Consent Onboarding */}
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
            showToast('Welcome to Solvance.', 'success');
          }}
        />
      )}

      {/* Notifications Drawer (Full Device Screen, Scroll Locked) */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 bg-surface w-full h-full">
          <div className="bg-surface w-full max-w-none h-full p-5 pt-safe pb-safe flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
              <div>
                <h2 className="text-base font-bold text-on-surface">Notifications</h2>
                <p className="text-[11px] text-on-surface-variant">
                  {unreadCount} unread updates
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="px-2.5 py-1.5 rounded-xl bg-surface-variant border border-outline-variant text-[11px] font-bold text-on-surface"
                  >
                    Mark All Read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="touch-target flex items-center justify-center text-on-surface"
                  aria-label="Close notifications"
                >
                  <MaterialIcon name="close" className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div
              className="flex-1 overflow-y-auto modal-scroll-region py-3 space-y-2"
              data-lenis-prevent
            >
              {notifications.length === 0 ? (
                <p className="text-xs text-on-surface-variant text-center pt-10">
                  No notifications yet.
                </p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`w-full rounded-2xl p-3.5 border transition-colors ${
                      n.is_read
                        ? 'bg-surface border-outline-variant opacity-75'
                        : 'bg-surface-variant border-on-surface'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-on-surface">{n.title}</span>
                      {!n.is_read ? (
                        <button
                          type="button"
                          onClick={() => handleMarkSingleRead(n.id)}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-primary text-on-primary flex-shrink-0"
                        >
                          Mark Read
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-success-ink flex-shrink-0">
                          Read
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-on-surface-variant mt-1">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <SignOutConfirmModal
        open={signOutConfirmOpen}
        onConfirm={() => void performConfirmedLogout()}
        onCancel={() => setSignOutConfirmOpen(false)}
      />

      {/* Deduplicated Single-Instance Toast Stack (Uniform 4-Side Border) */}
      <div className="fixed top-16 right-3 left-3 sm:left-auto sm:w-80 z-50 space-y-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="bg-surface border-2 border-on-surface/85 dark:border-white/75 rounded-xl px-4 py-3 text-xs font-bold text-on-surface shadow-xl pointer-events-auto"
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
