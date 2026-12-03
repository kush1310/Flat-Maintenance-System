/**
 * Apple Minimalist Shared UI Primitives, Strict Background Scroll-Lock Hook,
 * Material Symbols Icon Helper (#000000 light / #FFFFFF dark), Custom Modal Picker,
 * Mandatory Notification Gate Dialog, Sign-Out Confirmation, and Dynamic Typography.
 */

import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { FontCustomization } from '@/types';

declare global {
  interface Window {
    __solvanceLenis?: {
      stop: () => void;
      start: () => void;
    };
  }
}

const FONT_PREFS_STORAGE_KEY = 'solvance_font_prefs_v3';

export interface UiThemeDefinition {
  readonly id: FontCustomization['uiTheme'];
  readonly name: string;
  readonly description: string;
  readonly swatchHex: string;
  readonly light: {
    readonly primary: string;
    readonly onPrimary: string;
    readonly primaryContainer: string;
    readonly onPrimaryContainer: string;
    readonly secondary: string;
    readonly secondaryContainer: string;
    readonly onSecondaryContainer: string;
    readonly tealDepth: string;
    readonly cyanLight: string;
    readonly defaultHeading: string;
  };
  readonly dark: {
    readonly primary: string;
    readonly onPrimary: string;
    readonly primaryContainer: string;
    readonly onPrimaryContainer: string;
    readonly secondary: string;
    readonly secondaryContainer: string;
    readonly onSecondaryContainer: string;
    readonly tealDepth: string;
    readonly cyanLight: string;
    readonly defaultHeading: string;
  };
}

export const UI_COLOR_THEMES: ReadonlyArray<UiThemeDefinition> = [
  {
    id: 'monochrome_bw',
    name: 'Original Apple B&W (Default)',
    description: 'Crisp pure black & white Apple surfaces with vivid status badges',
    swatchHex: '#111111',
    light: {
      primary: '#111111',
      onPrimary: '#ffffff',
      primaryContainer: '#e5e5ea',
      onPrimaryContainer: '#09090b',
      secondary: '#059669',
      secondaryContainer: '#d1fae5',
      onSecondaryContainer: '#064e3b',
      tealDepth: '#111111',
      cyanLight: '#3f3f46',
      defaultHeading: '#09090b',
    },
    dark: {
      primary: '#ffffff',
      onPrimary: '#000000',
      primaryContainer: '#222226',
      onPrimaryContainer: '#ffffff',
      secondary: '#16a34a',
      secondaryContainer: '#052e16',
      onSecondaryContainer: '#86efac',
      tealDepth: '#e5e5e5',
      cyanLight: '#d4d4d8',
      defaultHeading: '#ffffff',
    },
  },
  {
    id: 'ocean_teal',
    name: 'Cyan Harbor Teal',
    description: 'Bright Shreeji Complex teal & crisp cyan highlights',
    swatchHex: '#0891b2',
    light: {
      primary: '#0891b2',
      onPrimary: '#ffffff',
      primaryContainer: '#cffafe',
      onPrimaryContainer: '#155e75',
      secondary: '#0284c7',
      secondaryContainer: '#e0f2fe',
      onSecondaryContainer: '#075985',
      tealDepth: '#0e7490',
      cyanLight: '#22d3ee',
      defaultHeading: '#0e7490',
    },
    dark: {
      primary: '#22d3ee',
      onPrimary: '#042f2e',
      primaryContainer: '#083344',
      onPrimaryContainer: '#67e8f9',
      secondary: '#38bdf8',
      secondaryContainer: '#0c4a6e',
      onSecondaryContainer: '#bae6fd',
      tealDepth: '#06b6d4',
      cyanLight: '#67e8f9',
      defaultHeading: '#22d3ee',
    },
  },
  {
    id: 'cobalt_royal',
    name: 'Royal Sapphire Blue',
    description: 'Bright electric sapphire for sharp fintech readability',
    swatchHex: '#2563eb',
    light: {
      primary: '#2563eb',
      onPrimary: '#ffffff',
      primaryContainer: '#dbeafe',
      onPrimaryContainer: '#1e3a8a',
      secondary: '#1d4ed8',
      secondaryContainer: '#eff6ff',
      onSecondaryContainer: '#1e40af',
      tealDepth: '#1d4ed8',
      cyanLight: '#60a5fa',
      defaultHeading: '#1d4ed8',
    },
    dark: {
      primary: '#60a5fa',
      onPrimary: '#0f172a',
      primaryContainer: '#172554',
      onPrimaryContainer: '#bfdbfe',
      secondary: '#3b82f6',
      secondaryContainer: '#1e3a8a',
      onSecondaryContainer: '#dbeafe',
      tealDepth: '#3b82f6',
      cyanLight: '#93c5fd',
      defaultHeading: '#60a5fa',
    },
  },
  {
    id: 'emerald_mint',
    name: 'Electric Emerald',
    description: 'Vivid mint emerald celebrating clean financial health',
    swatchHex: '#059669',
    light: {
      primary: '#059669',
      onPrimary: '#ffffff',
      primaryContainer: '#d1fae5',
      onPrimaryContainer: '#064e3b',
      secondary: '#0d9488',
      secondaryContainer: '#ccfbf1',
      onSecondaryContainer: '#115e59',
      tealDepth: '#047857',
      cyanLight: '#34d399',
      defaultHeading: '#047857',
    },
    dark: {
      primary: '#34d399',
      onPrimary: '#022c22',
      primaryContainer: '#022c22',
      onPrimaryContainer: '#6ee7b7',
      secondary: '#2dd4bf',
      secondaryContainer: '#134e4a',
      onSecondaryContainer: '#99f6e4',
      tealDepth: '#10b981',
      cyanLight: '#6ee7b7',
      defaultHeading: '#34d399',
    },
  },
  {
    id: 'amber_sunset',
    name: 'Warm Sunset Amber',
    description: 'Vibrant warm gold & tangerine energy accents',
    swatchHex: '#d97706',
    light: {
      primary: '#d97706',
      onPrimary: '#ffffff',
      primaryContainer: '#fef3c7',
      onPrimaryContainer: '#78350f',
      secondary: '#ea580c',
      secondaryContainer: '#ffedd5',
      onSecondaryContainer: '#9a3412',
      tealDepth: '#b45309',
      cyanLight: '#fbbf24',
      defaultHeading: '#b45309',
    },
    dark: {
      primary: '#fbbf24',
      onPrimary: '#271502',
      primaryContainer: '#451a03',
      onPrimaryContainer: '#fde68a',
      secondary: '#fb923c',
      secondaryContainer: '#431407',
      onSecondaryContainer: '#fed7aa',
      tealDepth: '#f59e0b',
      cyanLight: '#fcd34d',
      defaultHeading: '#fbbf24',
    },
  },
];

export const DEFAULT_FONT_CUSTOMIZATION: FontCustomization = {
  family: 'apple',
  scale: 'standard',
  weight: '500',
  color: 'monochrome',
  uiTheme: 'monochrome_bw',
};

const FONT_FAMILY_MAP: Record<FontCustomization['family'], string> = {
  apple: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
  inter: "'Inter', system-ui, sans-serif",
  plus_jakarta: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
  serif: "'Cormorant Garamond', Georgia, serif",
  mono: "'JetBrains Mono', monospace",
};

const FONT_SCALE_MAP: Record<FontCustomization['scale'], string> = {
  compact: '0.92',
  standard: '1',
  large: '1.08',
  xlarge: '1.15',
};

const HEADING_INK_OPTIONS = new Set<FontCustomization['color']>([
  'monochrome',
  'graphite',
  'emerald',
  'amber',
  'ocean',
]);

/**
 * Persists and reads dynamic font & UI color theme settings cleanly from localStorage.
 */
export function loadFontCustomization(): FontCustomization {
  try {
    const raw = localStorage.getItem(FONT_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_FONT_CUSTOMIZATION;
    const parsed = JSON.parse(raw) as Partial<FontCustomization>;
    const validTheme = UI_COLOR_THEMES.some((t) => t.id === parsed.uiTheme)
      ? parsed.uiTheme!
      : 'monochrome_bw';
    return {
      family: parsed.family && parsed.family in FONT_FAMILY_MAP ? parsed.family : 'apple',
      scale: parsed.scale && parsed.scale in FONT_SCALE_MAP ? parsed.scale : 'standard',
      weight: parsed.weight || '500',
      color: parsed.color && HEADING_INK_OPTIONS.has(parsed.color) ? parsed.color : 'monochrome',
      uiTheme: validTheme,
    };
  } catch {
    return DEFAULT_FONT_CUSTOMIZATION;
  }
}

/**
 * Applies dynamic typography, Heading Ink color, and active UI Color Theme palette CSS variables.
 */
export function applyFontCustomization(prefs: FontCustomization, darkMode: boolean): void {
  if (typeof document === 'undefined') return;
  try {
    localStorage.setItem(FONT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* non-fatal */
  }
  const root = document.documentElement;
  root.style.setProperty('--app-font-family', FONT_FAMILY_MAP[prefs.family]);
  root.style.setProperty('--app-font-scale', FONT_SCALE_MAP[prefs.scale]);
  root.style.setProperty('--app-font-weight', prefs.weight);

  const theme = UI_COLOR_THEMES.find((t) => t.id === prefs.uiTheme) || UI_COLOR_THEMES[0];
  const palette = darkMode ? theme.dark : theme.light;
  root.setAttribute('data-ui-theme', theme.id);
  root.style.setProperty('--md-sys-color-primary', palette.primary);
  root.style.setProperty('--md-sys-color-on-primary', palette.onPrimary);
  root.style.setProperty('--md-sys-color-primary-container', palette.primaryContainer);
  root.style.setProperty('--md-sys-color-on-primary-container', palette.onPrimaryContainer);
  root.style.setProperty('--md-sys-color-secondary', palette.secondary);
  root.style.setProperty('--md-sys-color-secondary-container', palette.secondaryContainer);
  root.style.setProperty('--md-sys-color-on-secondary-container', palette.onSecondaryContainer);
  root.style.setProperty('--brand-teal-depth', palette.tealDepth);
  root.style.setProperty('--brand-cyan-light', palette.cyanLight);

  let headingInk = darkMode ? '#ffffff' : '#09090b';
  if (prefs.color === 'graphite') headingInk = darkMode ? '#d4d4d8' : '#3f3f46';
  if (prefs.color === 'emerald') headingInk = darkMode ? '#34d399' : '#047857';
  if (prefs.color === 'amber') headingInk = darkMode ? '#fbbf24' : '#b45309';
  if (prefs.color === 'ocean') headingInk = darkMode ? '#38bdf8' : '#0369a1';
  root.style.setProperty('--app-heading-color', headingInk);
}

let activeScrollLockCount = 0;
let lockedScrollY = 0;

/**
 * Locks background page scroll cleanly via position-fixed scroll preservation (plus Lenis pause
 * on desktop) whenever any modal, custom dropdown sheet, or PDF overlay is open, without blocking
 * touch scrolling inside modal child regions on Android WebView.
 */
export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked || typeof document === 'undefined') return;

    activeScrollLockCount += 1;
    const body = document.body;

    if (activeScrollLockCount === 1) {
      lockedScrollY = window.scrollY || window.pageYOffset || 0;
      window.__solvanceLenis?.stop();
      body.style.overflow = 'hidden';
      body.style.position = 'fixed';
      body.style.top = `-${lockedScrollY}px`;
      body.style.left = '0';
      body.style.right = '0';
      body.style.width = '100%';
    }

    return () => {
      activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
      if (activeScrollLockCount === 0) {
        body.style.overflow = '';
        body.style.position = '';
        body.style.top = '';
        body.style.left = '';
        body.style.right = '';
        body.style.width = '';
        window.scrollTo(0, lockedScrollY);
        window.__solvanceLenis?.start();
      }
    };
  }, [isLocked]);
}

export type MaterialIconName =
  | 'home'
  | 'flats'
  | 'budget'
  | 'reports'
  | 'complaints'
  | 'settings'
  | 'notifications'
  | 'sun'
  | 'moon'
  | 'close'
  | 'chevron_down'
  | 'check'
  | 'download'
  | 'share'
  | 'fingerprint'
  | 'lock'
  | 'logout'
  | 'warning'
  | 'smartphone'
  | 'refresh';

const MATERIAL_ICON_PATHS: Record<MaterialIconName, string> = {
  home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8h5z',
  flats: 'M17 11V3H7v4H3v14h8v-4h2v4h8V11h-4zM7 19H5v-2h2v2zm0-4H5v-2h2v2zm0-4H5V9h2v2zm4 4H9v-2h2v2zm0-4H9V9h2v2zm0-4H9V5h2v2zm4 8h-2v-2h2v2zm0-4h-2V9h2v2zm0-4h-2V5h2v2zm4 12h-2v-2h2v2zm0-4h-2v-2h2v2z',
  budget: 'M21 7H3V5h18v2zm0 2H3v10h18V9zm-4 6.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
  reports: 'M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  complaints: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 11h-2v-2h2v2zm0-4h-2V5h2v4z',
  settings: 'M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87a.48.48 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z',
  notifications: 'M12 22c1.1 0 2-.9 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0-5v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41',
  moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  chevron_down: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  download: 'M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z',
  share: 'M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7a3.27 3.27 0 0 0 0-1.39l7.05-4.11A2.99 2.99 0 1 0 15 5c0 .24.04.47.09.7L8.04 9.81a3 3 0 1 0 0 4.38l7.12 4.16c-.05.21-.08.43-.08.65a2.92 2.92 0 1 0 2.92-2.92z',
  fingerprint: 'M17.81 4.47c-.08 0-.16-.02-.23-.06C15.66 3.42 14 3 12.01 3c-1.98 0-3.86.47-5.57 1.41-.24.13-.54.04-.68-.2-.13-.24-.04-.55.2-.68C7.82 2.52 9.86 2 12.01 2c2.13 0 3.99.47 6.03 1.52.25.13.34.43.21.67-.09.18-.26.28-.44.28zM12 11.47c-.28 0-.5.22-.5.5 0 2.28-.85 4.46-2.39 6.13-.19.2-.18.52.03.71.2.19.52.18.71-.03A9.97 9.97 0 0 0 12.5 11.97c0-.28-.22-.5-.5-.5zm-5.4 5.95c-.15 0-.31-.07-.41-.2a8.49 8.49 0 0 1-1.69-5.22c0-4.14 3.36-7.5 7.5-7.5 4.14 0 7.5 3.36 7.5 7.5 0 1.49-.44 2.93-1.27 4.16-.15.23-.46.29-.69.14-.23-.15-.29-.46-.14-.69.72-1.07 1.1-2.32 1.1-3.61 0-3.59-2.91-6.5-6.5-6.5s-6.5 2.91-6.5 6.5c0 1.65.51 3.24 1.47 4.61.16.23.1.54-.12.7-.09.06-.19.09-.29.09z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  logout: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
  warning: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
  smartphone: 'M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z',
  refresh: 'M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
};

/**
 * Static crisp Google Material Symbols SVG icon rendered in strict monochrome black (#000000)
 * on Light Mode and pure white (#FFFFFF) on OLED Dark Mode via currentColor.
 */
export function MaterialIcon({
  name,
  className = 'w-5 h-5',
  strokeOnly = false,
}: {
  readonly name: MaterialIconName;
  readonly className?: string;
  readonly strokeOnly?: boolean;
}) {
  if (name === 'sun') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <path d={MATERIAL_ICON_PATHS.sun} />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill={strokeOnly ? 'none' : 'currentColor'}
      stroke={strokeOnly ? 'currentColor' : 'none'}
      className={className}
      aria-hidden="true"
    >
      <path d={MATERIAL_ICON_PATHS[name]} />
    </svg>
  );
}

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly subtitle?: string;
}

/**
 * Custom accessible modal/sheet selector replacing ALL native HTML <select> elements
 * to prevent blank/white spinner popup glitches across Android OEM WebViews.
 */
export function CustomSelect({
  value,
  options,
  onChange,
  label,
  placeholder = 'Select an option',
  searchable = false,
  className = '',
}: {
  readonly value: string;
  readonly options: ReadonlyArray<SelectOption>;
  readonly onChange: (value: string) => void;
  readonly label?: string;
  readonly placeholder?: string;
  readonly searchable?: boolean;
  readonly className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useBodyScrollLock(open);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(clean) ||
        opt.value.toLowerCase().includes(clean) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(clean))
    );
  }, [options, query]);

  const handleClose = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <div className={className}>
      {label && (
        <label className="block text-xs font-semibold text-on-surface-variant mb-1">{label}</label>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-between gap-2 rounded-xl border border-outline bg-surface text-on-surface px-3.5 py-2.5 text-sm font-medium text-left hover:border-primary transition-colors"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <MaterialIcon name="chevron_down" className="w-4 h-4 text-on-surface flex-shrink-0" />
      </button>

      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
            onClick={handleClose}
          >
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-surface border border-outline-variant shadow-2xl flex flex-col max-h-[75vh] overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant">
                <span className="text-sm font-bold text-on-surface">
                  {label || placeholder}
                </span>
                <button
                  type="button"
                  onClick={handleClose}
                  className="touch-target flex items-center justify-center rounded-xl text-on-surface"
                  aria-label="Close selector"
                >
                  <MaterialIcon name="close" className="w-5 h-5" />
                </button>
              </div>

              {(searchable || options.length > 8) && (
                <div className="px-4 py-2.5 border-b border-outline-variant">
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Type to filter..."
                    className="w-full rounded-xl text-sm"
                    autoFocus
                  />
                </div>
              )}

              <div className="flex-1 overflow-y-auto modal-scroll-region p-2 space-y-1" data-lenis-prevent>
                {filteredOptions.length === 0 ? (
                  <p className="text-xs text-on-surface-variant text-center py-6">
                    No matching option found.
                  </p>
                ) : (
                  filteredOptions.map((opt) => {
                    const isSelected = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onChange(opt.value);
                          handleClose();
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-left transition-colors ${
                          isSelected
                            ? 'bg-primary-container text-on-primary-container font-bold'
                            : 'text-on-surface hover:bg-surface-variant'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm truncate">{opt.label}</p>
                          {opt.subtitle && (
                            <p className="text-xs text-on-surface-variant truncate">{opt.subtitle}</p>
                          )}
                        </div>
                        {isSelected && <MaterialIcon name="check" className="w-4 h-4 flex-shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Mandatory confirmation dialog before signing out of Solvance.
 */
export function SignOutConfirmModal({
  open,
  onConfirm,
  onCancel,
}: {
  readonly open: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  useBodyScrollLock(open);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm rounded-3xl bg-surface border border-outline-variant p-5 space-y-4 shadow-2xl"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="signout-title"
      >
        <div className="space-y-1">
          <h3 id="signout-title" className="text-base font-bold text-on-surface">
            Confirm Sign Out
          </h3>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            Are you sure you want to sign out of your Solvance account on this device?
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="w-full rounded-xl py-2.5 border border-outline text-xs font-bold text-on-surface hover:bg-surface-variant"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="w-full rounded-xl py-2.5 bg-error text-white text-xs font-bold"
          >
            Yes, Sign Out
          </button>
        </div>
      </motion.div>
    </div>
  );
}

/**
 * Blocking Login Reminder shown whenever OS notifications are turned off on Android.
 */
export function NotificationRequiredModal({
  open,
  onEnableNow,
  onOpenSettings,
  onRecheck,
  onDismiss,
}: {
  readonly open: boolean;
  readonly onEnableNow: () => Promise<void>;
  readonly onOpenSettings: () => Promise<void>;
  readonly onRecheck: () => Promise<void>;
  readonly onDismiss: () => void;
}) {
  useBodyScrollLock(open);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm rounded-3xl bg-surface border border-outline-variant p-5 space-y-4 shadow-2xl"
        role="alertdialog"
        aria-modal="true"
      >
        <div className="space-y-1.5">
          <p className="text-2xs font-bold uppercase tracking-wider text-error">
            Notifications Disabled
          </p>
          <h3 className="text-base font-bold text-on-surface">
            Action Required Before Sign In
          </h3>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            Please do not turn off notifications, otherwise it may affect your application. Please turn it on.
          </p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => void onEnableNow()}
            className="tactile-cta w-full rounded-xl py-3 text-xs font-bold"
          >
            Allow Notifications
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void onOpenSettings()}
              className="w-full rounded-xl py-2.5 border border-outline text-xs font-semibold text-on-surface"
            >
              App Settings
            </button>
            <button
              type="button"
              onClick={() => void onRecheck()}
              className="w-full rounded-xl py-2.5 border border-outline text-xs font-semibold text-on-surface"
            >
              I Enabled It
            </button>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="w-full py-1.5 text-2xs font-medium text-on-surface-variant"
          >
            Close
          </button>
        </div>
      </motion.div>
    </div>
  );
}
