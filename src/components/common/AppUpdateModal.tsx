/**
 * Foreground-Only Mandatory GitHub Release Update & Offline Connectivity Modals.
 *
 * Enforces mandatory version upgrades whenever internet connectivity is present and a newer
 * release exists on GitHub Releases, while cleanly permitting offline entry until connectivity
 * resumes on next launch or foreground resume.
 */

import { motion, AnimatePresence } from 'motion/react';
import type { AppUpdateCheckResult, UpdateDownloadProgress } from '@/types';
import { MaterialIcon, useBodyScrollLock } from './AppleUI';
import { UiverseAiLoader } from './UiverseAiLoader';

function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0';
  return (bytes / (1024 * 1024)).toFixed(2);
}

/**
 * Mandatory blocking update modal & plain-language offline connectivity popup.
 */
export function AppUpdateGateModals({
  updateInfo,
  needsInstallPerm,
  downloading,
  progress,
  errorMsg,
  offlineNoticeOpen,
  onDismissOfflineNotice,
  onStartUpdate,
  onOpenInstallSettings,
  onRetryInstallCached,
  onRecheckUpdate,
  onOpenBrowserFallback,
}: {
  readonly updateInfo: AppUpdateCheckResult | null;
  readonly needsInstallPerm: boolean;
  readonly downloading: boolean;
  readonly progress: UpdateDownloadProgress | null;
  readonly errorMsg: string | null;
  readonly offlineNoticeOpen: boolean;
  readonly onDismissOfflineNotice: () => void;
  readonly onStartUpdate: () => Promise<void>;
  readonly onOpenInstallSettings: () => Promise<void>;
  readonly onRetryInstallCached: () => Promise<void>;
  readonly onRecheckUpdate: () => Promise<void>;
  readonly onOpenBrowserFallback: () => void;
}) {
  const mustUpdate = Boolean(updateInfo?.hasUpdate);
  useBodyScrollLock(mustUpdate || offlineNoticeOpen);

  const percent = progress && progress.percent >= 0 ? progress.percent : 0;
  const totalSize = progress?.totalBytes || updateInfo?.assetSizeBytes || 0;
  const downloadedSize = progress?.downloadedBytes || 0;

  return (
    <>
      <AnimatePresence>
        {mustUpdate && updateInfo && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="mandatory-update-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-md rounded-3xl bg-surface border border-outline-variant p-6 space-y-4 shadow-2xl"
            >
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-primary-container text-on-primary-container">
                  <MaterialIcon name="download" className="w-3.5 h-3.5" />
                  <span>App Update Required ({updateInfo.tagName || `v${updateInfo.latestVersion}`})</span>
                </span>
                <h2 id="mandatory-update-title" className="text-xl font-bold pt-1">
                  Please Update Solvance to Continue
                </h2>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  You are currently on version <strong className="text-on-surface">{updateInfo.currentVersion}</strong>,
                  and a newer version (<strong className="text-on-surface">{updateInfo.latestVersion}</strong>) is ready.
                  For your security and smooth society payments, this update must be installed before opening the app.
                </p>
              </div>

              {updateInfo.releaseNotes && (
                <div className="rounded-2xl p-3 bg-surface-variant border border-outline-variant max-h-28 overflow-y-auto modal-scroll-region">
                  <p className="text-[11px] font-bold text-on-surface mb-1">What Changed:</p>
                  <p className="text-[11px] text-on-surface-variant whitespace-pre-line leading-relaxed">
                    {updateInfo.releaseNotes}
                  </p>
                </div>
              )}

              {downloading && (
                <div className="rounded-2xl p-3.5 bg-primary-tint border border-primary-soft space-y-2.5">
                  <div className="flex items-center justify-center py-1">
                    <UiverseAiLoader size={0.62} />
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold text-on-surface">
                    <span>Downloading update...</span>
                    <span>
                      {progress && progress.percent >= 0
                        ? `${percent}% (${formatBytesMb(downloadedSize)} / ${formatBytesMb(totalSize)} MB)`
                        : `${formatBytesMb(downloadedSize)} MB`}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-surface border border-outline-variant overflow-hidden">
                    <div
                      className={`h-full bg-primary rounded-full transition-all duration-150 ${
                        progress && progress.percent < 0 ? 'w-1/2 animate-pulse' : ''
                      }`}
                      style={progress && progress.percent >= 0 ? { width: `${percent}%` } : undefined}
                    />
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    Please keep this screen open. As soon as download finishes, Android will ask you to confirm Install.
                  </p>
                </div>
              )}

              {needsInstallPerm && (
                <div className="rounded-2xl p-3.5 bg-warning-container border border-[var(--md-sys-color-warning)] space-y-2">
                  <p className="text-xs font-bold text-[var(--md-sys-color-on-warning-container)]">
                    One-Time Android Permission Needed
                  </p>
                  <p className="text-[11px] text-[var(--md-sys-color-on-warning-container)] leading-relaxed">
                    Your update file is downloaded and ready. Tap &quot;Open Permission Settings&quot; below, turn ON
                    &quot;Allow from this source&quot;, then return to Solvance and tap &quot;Install Downloaded Update&quot;.
                  </p>
                  <div className="grid grid-cols-1 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void onOpenInstallSettings()}
                      className="tactile-cta w-full py-2.5 rounded-xl text-xs font-bold"
                    >
                      Open Permission Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRetryInstallCached()}
                      className="w-full py-2.5 rounded-xl bg-surface border border-outline text-xs font-bold text-on-surface"
                    >
                      Install Downloaded Update
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-2xl p-3 bg-error-container text-xs font-semibold text-[var(--md-sys-color-on-error-container)]">
                  {errorMsg}
                </div>
              )}

              {!needsInstallPerm && (
                <div className="space-y-2 pt-1">
                  {updateInfo.downloadUrl ? (
                    <button
                      type="button"
                      disabled={downloading}
                      onClick={() => void onStartUpdate()}
                      className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 touch-target"
                    >
                      <MaterialIcon name="download" className="w-5 h-5" />
                      <span>
                        {downloading
                          ? 'Downloading Update...'
                          : `Update Now (${totalSize > 0 ? `${formatBytesMb(totalSize)} MB` : 'Direct Install'})`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenBrowserFallback}
                      className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold"
                    >
                      Download Update From GitHub
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={downloading}
                      onClick={() => void onRecheckUpdate()}
                      className="py-2.5 px-3 rounded-xl border border-outline text-xs font-bold text-on-surface hover:bg-surface-variant"
                    >
                      Check Again
                    </button>
                    <button
                      type="button"
                      onClick={onOpenBrowserFallback}
                      className="py-2.5 px-3 rounded-xl border border-outline text-xs font-bold text-on-surface-variant hover:bg-surface-variant"
                    >
                      Open Release Page
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {offlineNoticeOpen && !mustUpdate && (
          <div
            className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="offline-bypass-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-sm rounded-3xl bg-surface border border-outline-variant p-6 space-y-4 shadow-2xl"
            >
              <div className="space-y-1.5">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-warning-container text-[var(--md-sys-color-on-warning-container)]">
                  No Internet Connection Detected
                </span>
                <h3 id="offline-bypass-title" className="text-lg font-bold pt-1">
                  Continuing Without Update Check
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Your phone is not connected to the internet right now, so Solvance could not check if a newer app update is available. You can enter the app normally, and Solvance will automatically check for updates as soon as you open it again with internet turned on.
                </p>
              </div>
              <button
                type="button"
                onClick={onDismissOfflineNotice}
                className="tactile-cta w-full py-3 rounded-2xl text-sm font-bold"
              >
                Okay, Continue
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
