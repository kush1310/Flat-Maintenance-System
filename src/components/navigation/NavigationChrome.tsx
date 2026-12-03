/**
 * Navigation Chrome - Minimalist Apple TopAppBar & Smooth Active-Only Bottom Navigation
 * Uses strict monochrome Material icons (#000000 in Light / #FFFFFF in OLED Dark) with
 * zero animated icons, highlighting only the active navigation destination.
 */

import { motion } from 'motion/react';
import type { AuthUser, NavTab } from '@/types';
import { MaterialIcon, type MaterialIconName } from '@/components/common/AppleUI';

export function TopAppBar({
  user,
  unreadCount,
  darkMode,
  onToggleDark,
  onOpenNotifications,
}: {
  readonly user: AuthUser;
  readonly unreadCount: number;
  readonly darkMode: boolean;
  readonly onToggleDark: () => void;
  readonly onOpenNotifications: () => void;
}) {
  const roleLabel = user.role.replace('_', ' ').toUpperCase();

  return (
    <header className="fixed top-0 inset-x-0 z-40 frosted-fixed-header pt-safe border-b border-outline-variant transition-colors duration-200">
      <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="baron-editorial-title text-xl font-semibold text-on-surface truncate leading-none">
            Solvance
          </h1>
          <p className="text-[11px] font-medium text-on-surface-variant truncate mt-0.5">
            Shreeji Complex • {roleLabel}
            {user.flatNumber ? ` • Flat ${user.flatNumber}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleDark}
            className="touch-target flex items-center justify-center rounded-xl hover:bg-surface-variant text-primary transition-colors"
            aria-label="Toggle Light or Dark Theme"
          >
            <MaterialIcon name={darkMode ? 'sun' : 'moon'} className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            className={`relative touch-target flex items-center justify-center rounded-xl hover:bg-surface-variant transition-colors ${
              unreadCount > 0 ? 'text-primary' : 'text-on-surface'
            }`}
            aria-label="Open Notifications"
          >
            <MaterialIcon name="notifications" className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-white ring-2 ring-surface shadow-sm text-[10px] font-bold flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

export function BottomNavbar({
  activeTab,
  onTabChange,
  isPrivileged,
}: {
  readonly activeTab: NavTab;
  readonly onTabChange: (tab: NavTab) => void;
  readonly isPrivileged: boolean;
}) {
  const items: Array<{ tab: NavTab; label: string; icon: MaterialIconName }> = isPrivileged
    ? [
        { tab: 'home', label: 'Home', icon: 'home' },
        { tab: 'maintenance', label: 'Flats', icon: 'flats' },
        { tab: 'budget', label: 'Budget', icon: 'budget' },
        { tab: 'reports', label: 'Reports', icon: 'reports' },
        { tab: 'complaints', label: 'Desk', icon: 'complaints' },
        { tab: 'settings', label: 'Settings', icon: 'settings' },
      ]
    : [
        { tab: 'home', label: 'Home', icon: 'home' },
        { tab: 'maintenance', label: 'Pay', icon: 'flats' },
        { tab: 'reports', label: 'Reports', icon: 'reports' },
        { tab: 'complaints', label: 'Issues', icon: 'complaints' },
        { tab: 'settings', label: 'Settings', icon: 'settings' },
      ];

  return (
    <nav
      aria-label="Primary Navigation"
      className="fixed bottom-0 inset-x-0 z-30 px-2 pb-safe pointer-events-none"
    >
      <div className="max-w-2xl mx-auto mb-2 bg-surface border border-outline-variant rounded-2xl px-1.5 py-1.5 flex items-center justify-around pointer-events-auto shadow-lg transition-colors duration-200">
        {items.map(({ tab, label, icon }) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onTabChange(tab)}
              className="relative flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-all duration-150"
              aria-current={active ? 'page' : undefined}
            >
              {active && (
                <motion.div
                  layoutId="nav-active-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                  className="absolute inset-0 rounded-xl bg-primary-container border border-primary-soft"
                />
              )}
              <MaterialIcon
                name={icon}
                className={`relative z-10 w-5 h-5 transition-opacity duration-150 ${
                  active ? 'text-[var(--md-sys-color-on-primary-container)] opacity-100' : 'text-on-surface-variant opacity-70'
                }`}
              />
              {active ? (
                <motion.span
                  initial={{ opacity: 0, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14 }}
                  className="relative z-10 text-[10px] font-bold text-[var(--md-sys-color-on-primary-container)] tracking-tight"
                >
                  {label}
                </motion.span>
              ) : (
                <span className="relative z-10 text-[9px] font-medium text-on-surface-variant opacity-70 tracking-tight">
                  {label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
