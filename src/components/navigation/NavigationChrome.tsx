/**
 * Navigation Chrome — Responsive TopAppBar & Glassmorphic Material 3 BottomNavbar
 */

import React from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  Building2,
  FileText,
  Home,
  MessageSquareWarning,
  Moon,
  Settings,
  Sun,
  Wallet,
} from 'lucide-react';
import type { AuthUser, NavTab } from '@/types';
import { ShreejiLogo } from '@/components/common/BrandAndMotion';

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
    <header className="sticky top-0 z-30 glass-surface-strong pt-safe border-b border-outline-variant/60">
      <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShreejiLogo size={34} />
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-on-surface truncate leading-tight">
              Solvance
            </h1>
            <p className="text-2xs font-semibold text-primary truncate">
              Shreeji Complex • {roleLabel}
              {user.flatNumber ? ` • Flat ${user.flatNumber}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleDark}
            className="touch-target flex items-center justify-center rounded-2xl hover:bg-surface-variant text-on-surface-variant transition-colors"
            aria-label="Toggle Light or Dark Theme"
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            className="relative touch-target flex items-center justify-center rounded-2xl hover:bg-surface-variant text-on-surface-variant transition-colors"
            aria-label="Open Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-error text-white text-[10px] font-bold flex items-center justify-center">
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
  const items: Array<{ tab: NavTab; label: string; Icon: React.ComponentType<{ className?: string }> }> = isPrivileged
    ? [
        { tab: 'home', label: 'Home', Icon: Home },
        { tab: 'maintenance', label: 'Flats', Icon: Building2 },
        { tab: 'budget', label: 'Budget', Icon: Wallet },
        { tab: 'reports', label: 'Reports', Icon: FileText },
        { tab: 'complaints', label: 'Desk', Icon: MessageSquareWarning },
        { tab: 'settings', label: 'Settings', Icon: Settings },
      ]
    : [
        { tab: 'home', label: 'Home', Icon: Home },
        { tab: 'maintenance', label: 'Pay', Icon: Building2 },
        { tab: 'reports', label: 'Reports', Icon: FileText },
        { tab: 'complaints', label: 'Issues', Icon: MessageSquareWarning },
        { tab: 'settings', label: 'Settings', Icon: Settings },
      ];

  return (
    <nav
      aria-label="Primary Navigation"
      className="fixed bottom-0 inset-x-0 z-30 px-2 pb-safe pointer-events-none"
    >
      <div className="max-w-2xl mx-auto mb-2 glass-surface-strong rounded-3xl px-1.5 py-1.5 flex items-center justify-around pointer-events-auto shadow-xl">
        {items.map(({ tab, label, Icon }) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onTabChange(tab)}
              className="relative flex-1 min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors"
              aria-current={active ? 'page' : undefined}
            >
              {active && (
                <motion.div
                  layoutId="nav-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-2xl bg-primary-container/80"
                />
              )}
              <Icon
                className={`relative z-10 w-5 h-5 ${
                  active ? 'text-on-primary-container' : 'text-on-surface-variant'
                }`}
              />
              <span
                className={`relative z-10 text-[10px] font-bold tracking-tight ${
                  active ? 'text-on-primary-container' : 'text-on-surface-variant'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
