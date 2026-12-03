/**
 * Typed Capacitor Native Bridge wrapping ShreejiBridgePlugin.kt
 * with safe browser/desktop fallbacks.
 */

import type { DeviceSecurityStatus, InstalledUpiApp } from '@/types';

interface ShreejiBridgePluginInterface {
  saveSecureValue(args: { key: string; value: string }): Promise<{ saved: boolean }>;
  getSecureValue(args: { key: string }): Promise<{ value: string | null }>;
  removeSecureValue(args: { key: string }): Promise<{ removed: boolean }>;
  authenticateBiometric(args: { title: string; subtitle: string }): Promise<{
    success: boolean;
    error?: string | null;
    errorCode?: number;
    noSecurityConfigured?: boolean;
  }>;
  getInstalledUpiApps(): Promise<{ apps: InstalledUpiApp[]; count: number }>;
  launchUpiIntent(args: {
    upiUri: string;
    packageName?: string;
    appName?: string;
  }): Promise<{
    completed: boolean;
    status: 'PENDING_VERIFICATION' | 'FAILED' | 'CANCELLED';
    rawStatus?: string;
    txnId?: string;
    approvalRefNo?: string;
    txnRef?: string;
    error?: string;
  }>;
  renderPdfPages(args: { base64Pdf: string; maxWidth?: number }): Promise<{
    pageCount: number;
    renderedCount: number;
    pages: string[];
  }>;
  saveAndSharePdf(args: {
    base64Pdf: string;
    fileName: string;
    share?: boolean;
  }): Promise<{ saved: boolean; location: string; fileName: string }>;
  checkNotificationPermission(): Promise<{ granted: boolean }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  openAppNotificationSettings(): Promise<{ opened: boolean }>;
  showLocalNotification(args: { id?: number; title: string; body: string }): Promise<{ shown: boolean }>;
  openAutostartSettings(): Promise<{ opened: boolean }>;
  setScreenSecure(args: { enabled: boolean }): Promise<{ enabled: boolean }>;
  checkDeviceSecurity(): Promise<DeviceSecurityStatus>;
}

type CapacitorGlobal = {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      ShreejiBridge?: ShreejiBridgePluginInterface;
    };
  };
};

function getBridge(): ShreejiBridgePluginInterface | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as CapacitorGlobal).Capacitor?.Plugins?.ShreejiBridge;
}

export function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as CapacitorGlobal).Capacitor?.isNativePlatform?.());
}

export async function saveSecureToken(key: string, value: string): Promise<void> {
  const bridge = getBridge();
  if (bridge) {
    await bridge.saveSecureValue({ key, value });
    return;
  }
  try {
    sessionStorage.setItem(`shreeji_sec_${key}`, value);
  } catch {
    /* non-fatal */
  }
}

export async function getSecureToken(key: string): Promise<string | null> {
  const bridge = getBridge();
  if (bridge) {
    const res = await bridge.getSecureValue({ key });
    return res.value ?? null;
  }
  try {
    return sessionStorage.getItem(`shreeji_sec_${key}`);
  } catch {
    return null;
  }
}

export async function removeSecureToken(key: string): Promise<void> {
  const bridge = getBridge();
  if (bridge) {
    await bridge.removeSecureValue({ key });
    return;
  }
  try {
    sessionStorage.removeItem(`shreeji_sec_${key}`);
  } catch {
    /* non-fatal */
  }
}

export async function authenticateWithBiometric(
  title = 'Verify Committee Identity',
  subtitle = 'Fingerprint or Android device lock is mandatory'
): Promise<{ success: boolean; error?: string | null; noSecurityConfigured?: boolean }> {
  const bridge = getBridge();
  if (!bridge) {
    return { success: true };
  }
  return bridge.authenticateBiometric({ title, subtitle });
}

export async function getInstalledUpiApps(): Promise<InstalledUpiApp[]> {
  const bridge = getBridge();
  if (!bridge) {
    return [];
  }
  const res = await bridge.getInstalledUpiApps();
  return res.apps || [];
}

export async function launchUpiPaymentIntent(
  upiUri: string,
  packageName?: string,
  appName?: string
) {
  const bridge = getBridge();
  if (!bridge) {
    window.open(upiUri, '_blank', 'noopener,noreferrer');
    return {
      completed: true,
      status: 'PENDING_VERIFICATION' as const,
      txnId: '',
      approvalRefNo: '',
      txnRef: '',
    };
  }
  return bridge.launchUpiIntent({ upiUri, packageName, appName });
}

export async function renderPdfPreviewPages(base64Pdf: string): Promise<string[]> {
  const bridge = getBridge();
  if (!bridge) {
    return [];
  }
  const res = await bridge.renderPdfPages({ base64Pdf, maxWidth: 1080 });
  return res.pages || [];
}

export async function saveOrSharePdfNative(
  base64Pdf: string,
  fileName: string,
  share = false
): Promise<{ saved: boolean; location: string }> {
  const bridge = getBridge();
  if (bridge) {
    return bridge.saveAndSharePdf({ base64Pdf, fileName, share });
  }

  // Browser download fallback
  const cleanB64 = base64Pdf.includes('base64,') ? base64Pdf.split('base64,')[1] : base64Pdf;
  const bin = atob(cleanB64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { saved: true, location: `Browser Downloads/${fileName}` };
}

export async function checkNotificationPermissionNative(): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return true;
  const res = await bridge.checkNotificationPermission();
  return res.granted;
}

export async function requestNotificationPermissionNative(): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return true;
  const res = await bridge.requestNotificationPermission();
  return res.granted;
}

export async function openAppNotificationSettingsNative(): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  const res = await bridge.openAppNotificationSettings();
  return res.opened;
}

export async function fireAndroidNotification(title: string, body: string): Promise<void> {
  const bridge = getBridge();
  if (bridge) {
    await bridge.showLocalNotification({ title, body });
  }
}

export async function openOemAutostartSettings(): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  const res = await bridge.openAutostartSettings();
  return res.opened;
}

export async function setScreenSecureFlag(enabled: boolean): Promise<void> {
  const bridge = getBridge();
  if (bridge) {
    await bridge.setScreenSecure({ enabled });
  }
}

export async function inspectDeviceSecurity(): Promise<DeviceSecurityStatus> {
  const bridge = getBridge();
  if (!bridge) {
    return {
      isRooted: false,
      isEmulator: false,
      isDeviceSecure: true,
      manufacturer: 'Web Browser',
      model: 'Desktop/Mobile Web',
      androidVersion: 'N/A',
    };
  }
  return bridge.checkDeviceSecurity();
}
