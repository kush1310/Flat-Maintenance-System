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
import { AnimatePresence, motion } from 'motion/react';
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
import {
  checkGithubAppUpdateNative,
  closeAppFromMemoryNative,
  downloadAndInstallUpdateNative,
  isNativeAndroid,
  openInstallUnknownAppsSettingsNative,
  setScreenSecureFlag,
  subscribeUpdateDownloadProgress,
} from '@/services/nativeBridge';
import type { AppUpdateCheckResult, UpdateDownloadProgress } from '@/types';
import { AppUpdateGateModals } from '@/components/common/AppUpdateModal';
import { UiverseAiLoader } from '@/components/common/UiverseAiLoader';
import {
  OFFICIAL_PNB_MC,
  OFFICIAL_PNB_PAYEE,
  OFFICIAL_PNB_VPA,
} from '@/data/officialPnbQr';
import {
  BackdropBlurBiometricLock,
  LegalConsentOnboardingModal,
} from '@/components/common/BrandAndMotion';
import {
  applyFontCustomization,
  loadFontCustomization,
  MaterialIcon,
  SignOutConfirmModal,
  UI_COLOR_THEMES,
  useBodyScrollLock,
} from '@/components/common/AppleUI';
import { BottomNavbar, TopAppBar } from '@/components/navigation/NavigationChrome';
import { AuthScreenHost } from '@/pages/AuthPages';
import { HomeOverviewPage } from '@/pages/HomeOverviewPage';
import { MaintenancePage } from '@/pages/MaintenancePage';
import { BudgetPage, ReportsPage } from '@/pages/BudgetAndReportsPages';
import { ComplaintsPage, SettingsPage } from '@/pages/ComplaintsAndSettingsPages';

const DEFAULT_UPI_CONFIG: UpiConfig = {
  vpa: OFFICIAL_PNB_VPA,
  payeeName: OFFICIAL_PNB_PAYEE,
  merchantCode: OFFICIAL_PNB_MC,
  monthlyAmount: 500,
  qrMode: 'VERIFIED',
  qrNote: 'Official Punjab National Bank Society QR verified by committee.',
  sampleUpiUri:
    `upi://pay?pa=${encodeURIComponent(OFFICIAL_PNB_VPA)}&pn=${encodeURIComponent(OFFICIAL_PNB_PAYEE)}&mc=${OFFICIAL_PNB_MC}&am=500.00&cu=INR&mode=02`,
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

  const [updateInfo, setUpdateInfo] = useState<AppUpdateCheckResult | null>(null);
  const [offlineNoticeOpen, setOfflineNoticeOpen] = useState(false);
  const [updateDownloading, setUpdateDownloading] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<UpdateDownloadProgress | null>(null);
  const [needsInstallPerm, setNeedsInstallPerm] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const checkingUpdateRef = useRef(false);
  const lastCheckOfflineRef = useRef(false);

  const [themeTransition, setThemeTransition] = useState<{
    active: boolean;
    name: string;
    swatchHex: string;
  } | null>(null);
  const themeSwapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const themeEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useBodyScrollLock(notifOpen || Boolean(themeTransition?.active));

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

  const handleUpdateFontPrefs = useCallback(
    (next: FontCustomization) => {
      if (next.uiTheme !== fontPrefs.uiTheme) {
        if (themeSwapTimerRef.current) clearTimeout(themeSwapTimerRef.current);
        if (themeEndTimerRef.current) clearTimeout(themeEndTimerRef.current);

        const targetTheme = UI_COLOR_THEMES.find((t) => t.id === next.uiTheme) || UI_COLOR_THEMES[0];
        setThemeTransition({ active: true, name: targetTheme.name, swatchHex: targetTheme.swatchHex });

        themeSwapTimerRef.current = setTimeout(() => {
          setFontPrefs(next);
        }, 420);

        themeEndTimerRef.current = setTimeout(() => {
          setThemeTransition(null);
          showToast(`UI theme changed to ${targetTheme.name}`, 'success');
        }, 3000);
        return;
      }
      setFontPrefs(next);
    },
    [fontPrefs.uiTheme, showToast]
  );

  useEffect(() => {
    return () => {
      if (themeSwapTimerRef.current) clearTimeout(themeSwapTimerRef.current);
      if (themeEndTimerRef.current) clearTimeout(themeEndTimerRef.current);
    };
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    const [fData, bData, uCfg, uAttempts, cData, rData, nNotices, nFeed] = await Promise.all([
      fetchFlats().catch(() => ({})),
      fetchBudget().catch(() => ({ totalFunds: 0, history: [] })),
      fetchUpiConfig().catch(() => DEFAULT_UPI_CONFIG),
      fetchUpiAttempts().catch(() => []),
      fetchComplaints().catch(() => []),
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

  const runForegroundUpdateCheck = useCallback(async (showOfflinePopup: boolean) => {
    if (!isNativeAndroid() || checkingUpdateRef.current) return;
    checkingUpdateRef.current = true;
    try {
      const result = await checkGithubAppUpdateNative();
      if (result.offline) {
        lastCheckOfflineRef.current = true;
        if (showOfflinePopup) {
          setOfflineNoticeOpen(true);
        }
        return;
      }
      lastCheckOfflineRef.current = false;
      setOfflineNoticeOpen(false);
      setUpdateInfo(result);
    } catch {
      /* ignore transient check failure */
    } finally {
      checkingUpdateRef.current = false;
    }
  }, []);

  useEffect(() => {
    let cleanupProgress: (() => Promise<void>) | null = null;
    void subscribeUpdateDownloadProgress((prog) => {
      setUpdateProgress(prog);
    }).then((unsub) => {
      cleanupProgress = unsub;
    });

    // Ensure screenshots remain enabled globally on launch (locked only during payment sheets).
    // Bound startup wait so a slow network/server check never stalls first paint.
    void setScreenSecureFlag(false);
    Promise.all([
      Promise.race([
        runForegroundUpdateCheck(true),
        new Promise<void>((resolve) => {
          setTimeout(resolve, 3800);
        }),
      ]),
      checkActiveSession(),
    ])
      .then(([, sessionUser]) => {
        if (sessionUser) {
          setUser(sessionUser);
          const alreadyBio =
            !sessionUser.biometricMandatory ||
            sessionStorage.getItem('shreeji_biometric_verified') === sessionUser.username;
          setBiometricUnlocked(alreadyBio);
        }
      })
      .finally(() => setBooting(false));

    return () => {
      if (cleanupProgress) void cleanupProgress();
    };
  }, [runForegroundUpdateCheck]);

  useEffect(() => {
    if (user && biometricUnlocked) {
      void loadWorkspaceData();
    }
  }, [user, biometricUnlocked, loadWorkspaceData]);

  // Automatically sync workspace data & committee reports when navigating tabs or every 20s
  useEffect(() => {
    if (!user || !biometricUnlocked) return;
    if (activeTab === 'reports') {
      void loadWorkspaceData();
    }
    const interval = setInterval(() => {
      void loadWorkspaceData();
    }, 20000);
    return () => clearInterval(interval);
  }, [user, biometricUnlocked, activeTab, loadWorkspaceData]);

  // Trigger foreground update check immediately if internet comes online after offline bypass
  useEffect(() => {
    if (!isNativeAndroid()) return;
    const handleOnline = () => {
      if (lastCheckOfflineRef.current) {
        void runForegroundUpdateCheck(false);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [runForegroundUpdateCheck]);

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

  // Re-lock privileged accounts and perform foreground-only update check whenever app resumes
  useEffect(() => {
    const subPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        if (Date.now() - lastActivityRef.current >= 5 * 60 * 1000) {
          void closeAppFromMemoryNative();
          return;
        }
        void runForegroundUpdateCheck(false);
      } else if (user?.biometricMandatory) {
        sessionStorage.removeItem('shreeji_biometric_verified');
        setBiometricUnlocked(false);
      }
    });
    const backPromise = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (updateInfo?.hasUpdate) {
        return;
      }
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
  }, [user, activeTab, notifOpen, signOutConfirmOpen, updateInfo?.hasUpdate, runForegroundUpdateCheck]);

  const handleStartInAppUpdate = async (useCached = false) => {
    if (!updateInfo?.downloadUrl) return;
    setUpdateError(null);
    setUpdateDownloading(true);
    if (!useCached) {
      setUpdateProgress({ percent: 0, downloadedBytes: 0, totalBytes: updateInfo.assetSizeBytes || 0 });
    }
    try {
      const res = await downloadAndInstallUpdateNative(updateInfo.downloadUrl, useCached);
      if (res.needsInstallPermission) {
        setNeedsInstallPerm(true);
      } else {
        setNeedsInstallPerm(false);
      }
    } catch (err) {
      setUpdateError(
        err instanceof Error
          ? `${err.message} Tap Retry or open GitHub Release in your browser.`
          : 'Could not download update right now. Check your internet and try again.'
      );
    } finally {
      setUpdateDownloading(false);
    }
  };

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

  const updateGateOverlay = (
    <AppUpdateGateModals
      updateInfo={updateInfo}
      needsInstallPerm={needsInstallPerm}
      downloading={updateDownloading}
      progress={updateProgress}
      errorMsg={updateError}
      offlineNoticeOpen={offlineNoticeOpen}
      onDismissOfflineNotice={() => setOfflineNoticeOpen(false)}
      onStartUpdate={() => handleStartInAppUpdate(false)}
      onOpenInstallSettings={async () => {
        await openInstallUnknownAppsSettingsNative();
      }}
      onRetryInstallCached={() => handleStartInAppUpdate(true)}
      onRecheckUpdate={async () => {
        setUpdateError(null);
        setNeedsInstallPerm(false);
        await runForegroundUpdateCheck(true);
      }}
      onOpenBrowserFallback={() => {
        const target =
          updateInfo?.releasePageUrl ||
          'https://github.com/kush1310/Flat-Maintenance-System/releases/latest';
        window.open(target, '_blank', 'noopener,noreferrer');
      }}
    />
  );

  if (booting) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-5 bg-[var(--md-sys-color-background)] px-6 text-center">
        <UiverseAiLoader size={0.85} label="Checking Solvance status and updates" />
        <p className="text-xs font-semibold text-on-surface-variant">
          Checking Solvance status and updates...
        </p>
        {updateGateOverlay}
      </div>
    );
  }

  if (updateInfo?.hasUpdate) {
    return (
      <div className="min-h-screen bg-[var(--md-sys-color-background)]">
        {updateGateOverlay}
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreenHost onAuthenticated={handleAuthenticated} />
        {updateGateOverlay}
      </>
    );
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

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 pt-header-safe">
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
            onReload={loadWorkspaceData}
            showToast={showToast}
          />
        )}

        {activeTab === 'budget' && isPrivileged && (
          <BudgetPage
            user={user}
            budget={budget}
            onReload={loadWorkspaceData}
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
            onReload={loadWorkspaceData}
            showToast={showToast}
          />
        )}

        {activeTab === 'complaints' && (
          <ComplaintsPage
            user={user}
            complaints={complaints}
            notices={notices}
            onReload={loadWorkspaceData}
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
            onUpdateFontPrefs={handleUpdateFontPrefs}
            onToggleDark={() => setDarkMode((d) => !d)}
            onReload={loadWorkspaceData}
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
                        ? 'bg-surface border-outline-variant opacity-80'
                        : 'bg-primary-tint border-primary shadow-sm'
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
            className="bg-surface border-2 border-primary rounded-xl px-4 py-3 text-xs font-bold text-on-surface shadow-xl pointer-events-auto"
          >
            {t.message}
          </div>
        ))}
      </div>

      {/* 3-Second Frosted Blur + Smooth Loading Transition Overlay for UI Color Theme Switch */}
      <AnimatePresence>
        {themeTransition?.active && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[90] flex flex-col items-center justify-center p-6 bg-black/55 backdrop-blur-2xl"
            style={{ backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}
            role="status"
            aria-live="polite"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="w-full max-w-xs rounded-3xl bg-surface-frosted border border-outline-variant p-6 text-center space-y-5 shadow-2xl"
            >
              <div className="pt-1 pb-1">
                <UiverseAiLoader size={0.95} label={`Applying ${themeTransition.name}`} />
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-on-surface">Applying Color Theme</p>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-surface-variant border border-outline-variant">
                  <span
                    className="w-3 h-3 rounded-[3px] rotate-45 flex-shrink-0"
                    style={{ backgroundColor: themeTransition.swatchHex }}
                  />
                  <span className="text-xs font-semibold text-on-surface">{themeTransition.name}</span>
                </div>
              </div>
              <div className="w-full h-1.5 rounded-lg bg-surface-variant overflow-hidden">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 2.85, ease: [0.4, 0, 0.2, 1] }}
                  className="h-full rounded-lg"
                  style={{ backgroundColor: themeTransition.swatchHex }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {updateGateOverlay}
    </div>
  );
}
