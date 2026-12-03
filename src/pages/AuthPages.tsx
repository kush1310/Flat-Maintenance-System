/**
 * Authentication Pages: Login, Resident Sign Up, and Forgot Password.
 * Features zero decorative/animated icons, regex input validations,
 * mandatory Android notification enforcement prior to login interaction/submit,
 * custom dropdown pickers (zero native select glitches), and Strict Flat+Email Forgot Password validation.
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { AuthUser, UserRole } from '@/types';
import {
  enterSandboxSession,
  forgotSendOtp,
  forgotVerifyReset,
  getActiveAppMode,
  loginSendOtp,
  loginVerifyOtp,
  registerSendOtp,
  registerVerifyOtp,
  setActiveAppMode,
} from '@/services/api';
import {
  checkNotificationPermissionNative,
  openAppNotificationSettingsNative,
  requestNotificationPermissionNative,
} from '@/services/nativeBridge';
import { AppBrand } from '@/components/common/BrandAndMotion';
import {
  CustomSelect,
  MaterialIcon,
  NotificationRequiredModal,
  useBodyScrollLock,
  type SelectOption,
} from '@/components/common/AppleUI';

const ALL_FLATS = [
  '101', '102', '103', '104',
  '201', '202', '203', '204',
  '301', '302', '303', '304',
  '401', '402', '403', '404',
  '501', '502', '503', '504',
  '601', '602', '603', '604',
];

const FLAT_OPTIONS: SelectOption[] = ALL_FLATS.map((f) => ({
  value: f,
  label: `Flat ${f}`,
  subtitle: `Floor ${f.charAt(0)}`,
}));

const USERNAME_OR_EMAIL_RE = /^([a-zA-Z0-9_.-]{3,32}|[^\s@]+@[^\s@]+\.[^\s@]{2,})$/;
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,28}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^(\+?\d{10,14})?$/;
const STRONG_PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;
const OTP_RE = /^\d{6}$/;

export type AuthView = 'login' | 'signup' | 'forgot';

export function AuthScreenHost({
  onAuthenticated,
}: {
  readonly onAuthenticated: (user: AuthUser) => void;
}) {
  const [view, setView] = useState<AuthView>('login');

  if (view === 'signup') {
    return <SignUpView onBack={() => setView('login')} onAuthenticated={onAuthenticated} />;
  }
  if (view === 'forgot') {
    return <ForgotPasswordView onBack={() => setView('login')} />;
  }
  return (
    <LoginView
      onGoSignup={() => setView('signup')}
      onGoForgot={() => setView('forgot')}
      onAuthenticated={onAuthenticated}
    />
  );
}

function LoginView({
  onGoSignup,
  onGoForgot,
  onAuthenticated,
}: {
  readonly onGoSignup: () => void;
  readonly onGoForgot: () => void;
  readonly onAuthenticated: (user: AuthUser) => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaCode, setCaptchaCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpError, setOtpError] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const [notifBlockedModal, setNotifBlockedModal] = useState(false);
  const lastNotifCheckRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useBodyScrollLock(otpModalOpen);

  const verifyNotificationsActive = async (forcePrompt = false): Promise<boolean> => {
    const now = Date.now();
    if (!forcePrompt && now - lastNotifCheckRef.current < 1500) {
      return true;
    }
    lastNotifCheckRef.current = now;
    const enabled = await checkNotificationPermissionNative();
    if (!enabled) {
      setNotifBlockedModal(true);
      return false;
    }
    setNotifBlockedModal(false);
    return true;
  };

  const refreshCaptcha = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setCaptchaCode(code);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = document.documentElement.classList.contains('dark');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = isDark ? '#141414' : '#f4f4f5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
      ctx.beginPath();
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.stroke();
    }
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillStyle = isDark ? '#ffffff' : '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, canvas.width / 2, canvas.height / 2);
  };

  useEffect(() => {
    refreshCaptcha();
    void verifyNotificationsActive(true);
  }, []);

  const handleFieldInteraction = () => {
    void verifyNotificationsActive(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const allowed = await verifyNotificationsActive(true);
    if (!allowed) return;

    const cleanUser = username.trim();
    if (!USERNAME_OR_EMAIL_RE.test(cleanUser)) {
      setErrorMsg('Enter a valid username (3+ chars) or email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must contain at least 6 characters.');
      return;
    }
    if (captchaInput.trim().toUpperCase() !== captchaCode) {
      setErrorMsg('Security code did not match. Please try again.');
      setCaptchaInput('');
      refreshCaptcha();
      return;
    }

    setLoading(true);
    try {
      const res = await loginSendOtp(cleanUser, password);
      setMaskedEmail(res.maskedEmail || 'your registered email');
      setOtpInput('');
      setOtpError('');
      setOtpModalOpen(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!OTP_RE.test(otpInput.trim())) {
      setOtpError('Enter the 6-digit OTP sent to your email.');
      return;
    }
    setVerifyingOtp(true);
    setOtpError('');
    try {
      const user = await loginVerifyOtp(username.trim(), otpInput.trim());
      setOtpModalOpen(false);
      onAuthenticated(user);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSandboxEnter = async (role: UserRole) => {
    const allowed = await verifyNotificationsActive(true);
    if (!allowed) return;
    const user = await enterSandboxSession(role);
    onAuthenticated(user);
  };

  return (
    <main className="min-h-screen flex flex-col justify-center px-4 py-6 pt-safe pb-safe bg-[var(--md-sys-color-background)]">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md mx-auto space-y-4"
      >
        <div
          className="tactile-card rounded-3xl p-6 space-y-5"
          onFocusCapture={handleFieldInteraction}
        >
          <AppBrand size="lg" subtitle="Sign in to Solvance • Shreeji Complex" />

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div>
              <label htmlFor="login-username" className="block text-xs font-bold text-on-surface mb-1">
                Username or Registered Email
              </label>
              <input
                id="login-username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onClick={handleFieldInteraction}
                placeholder="e.g. secretary or resident@email.com"
                className="w-full rounded-xl text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="login-password" className="text-xs font-bold text-on-surface">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="text-2xs font-bold text-on-surface-variant hover:text-on-surface"
                >
                  {showPwd ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                id="login-password"
                type={showPwd ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onClick={handleFieldInteraction}
                placeholder="Enter password"
                className="w-full rounded-xl text-sm"
              />
            </div>

            <div>
              <label htmlFor="login-captcha" className="block text-xs font-bold text-on-surface mb-1">
                Security Verification Code
              </label>
              <div className="flex items-center gap-2">
                <canvas
                  ref={canvasRef}
                  width={112}
                  height={42}
                  className="rounded-xl border border-outline-variant flex-shrink-0"
                />
                <button
                  type="button"
                  onClick={refreshCaptcha}
                  className="w-[42px] h-[42px] flex items-center justify-center rounded-xl border border-outline bg-surface-variant text-on-surface flex-shrink-0"
                  aria-label="Refresh security code"
                >
                  <MaterialIcon name="refresh" className="w-5 h-5" />
                </button>
                <input
                  id="login-captcha"
                  type="text"
                  required
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value)}
                  onClick={handleFieldInteraction}
                  placeholder="Code"
                  className="w-full rounded-xl text-sm font-mono uppercase"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl p-3 bg-error-container text-xs font-semibold text-[var(--md-sys-color-on-error-container)]">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="tactile-cta w-full rounded-2xl py-3.5 font-bold text-sm touch-target"
            >
              {loading ? 'Sending Verification OTP...' : 'Sign In Securely'}
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={onGoForgot}
                className="font-semibold text-on-surface hover:underline underline-offset-4"
              >
                Forgot Password?
              </button>
              <button
                type="button"
                onClick={onGoSignup}
                className="font-semibold text-on-surface hover:underline underline-offset-4"
              >
                New Resident? Sign Up
              </button>
            </div>
          </form>
        </div>

        {/* Offline Preview Sandbox Box */}
        <section className="tactile-card rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-on-surface uppercase tracking-wide">
              Offline App Preview (No Backend Required)
            </h2>
          </div>
          <p className="text-2xs text-on-surface-variant leading-relaxed">
            Test role access, mandatory biometric blur lock, UPI payment chooser, and monochrome PDF reports locally:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { role: 'secretary', label: 'Secretary (Bio Lock)' },
                { role: 'treasurer', label: 'Treasurer (Bio Lock)' },
                { role: 'committee_member', label: 'Committee (Bio Lock)' },
                { role: 'resident', label: 'Resident (Flat 101)' },
              ] as const
            ).map((item) => (
              <button
                key={item.role}
                type="button"
                onClick={() => void handleSandboxEnter(item.role)}
                className="py-2.5 px-3 rounded-xl bg-surface-variant border border-outline-variant hover:border-on-surface text-on-surface text-2xs font-bold transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>
      </motion.div>

      {/* 2FA OTP Modal */}
      {otpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="w-full max-w-sm rounded-3xl bg-surface border border-outline-variant p-6 space-y-4 text-center shadow-2xl">
            <h3 className="text-lg font-bold text-on-surface">Two-Factor Email OTP</h3>
            <p className="text-xs text-on-surface-variant">
              Enter the 6-digit verification code sent to <strong className="text-on-surface">{maskedEmail}</strong>.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
              placeholder="6-digit OTP"
              className="w-full rounded-xl text-center font-mono text-lg tracking-widest"
            />
            {otpError && <p className="text-xs font-semibold text-error">{otpError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOtpModalOpen(false)}
                className="flex-1 py-3 rounded-xl border border-outline text-xs font-bold text-on-surface-variant"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={verifyingOtp}
                onClick={() => void handleVerifyOtp()}
                className="flex-1 tactile-cta py-3 rounded-xl text-xs font-bold"
              >
                {verifyingOtp ? 'Verifying...' : 'Verify & Open'}
              </button>
            </div>
          </div>
        </div>
      )}

      <NotificationRequiredModal
        open={notifBlockedModal}
        onEnableNow={async () => {
          const ok = await requestNotificationPermissionNative();
          if (ok) {
            setNotifBlockedModal(false);
          } else {
            await openAppNotificationSettingsNative();
          }
        }}
        onOpenSettings={async () => {
          await openAppNotificationSettingsNative();
        }}
        onRecheck={async () => {
          await verifyNotificationsActive(true);
        }}
        onDismiss={() => setNotifBlockedModal(false)}
      />
    </main>
  );
}

function SignUpView({
  onBack,
  onAuthenticated,
}: {
  readonly onBack: () => void;
  readonly onAuthenticated: (user: AuthUser) => void;
}) {
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [flatNumber, setFlatNumber] = useState('101');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');

    if (fullName.trim().length < 2) {
      setErr('Enter your full name (minimum 2 characters).');
      return;
    }
    if (!USERNAME_RE.test(username.trim())) {
      setErr('Username must be 3 to 28 characters using letters, numbers, underscores, or dots.');
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setErr('Please enter a valid email address.');
      return;
    }
    if (!PHONE_RE.test(phone.trim())) {
      setErr('Enter a valid 10 to 14 digit mobile number (optional).');
      return;
    }
    if (!STRONG_PASSWORD_RE.test(password)) {
      setErr('Password must be 8+ characters including uppercase, lowercase, digit, and special symbol.');
      return;
    }

    setLoading(true);
    try {
      await registerSendOtp({
        username: username.trim(),
        email: email.trim().toLowerCase(),
        fullName: fullName.trim(),
        flatNumber,
        phone: phone.trim(),
        password,
      });
      setStep('otp');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to initiate sign up.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!OTP_RE.test(otp.trim())) {
      setErr('Enter the 6-digit email verification code.');
      return;
    }
    setLoading(true);
    try {
      const user = await registerVerifyOtp({
        username: username.trim(),
        email: email.trim().toLowerCase(),
        fullName: fullName.trim(),
        flatNumber,
        phone: phone.trim(),
        password,
        otp: otp.trim(),
      });
      onAuthenticated(user);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col justify-center px-4 py-8 pt-safe pb-safe bg-[var(--md-sys-color-background)]">
      <div className="tactile-card w-full max-w-md mx-auto rounded-3xl p-6 space-y-4">
        <div>
          <h1 className="text-lg font-bold text-on-surface">Resident Registration</h1>
          <p className="text-2xs text-on-surface-variant">Create an account linked to your flat number</p>
        </div>

        {step === 'form' ? (
          <form onSubmit={handleSend} className="space-y-3" noValidate>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-xl text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                className="w-full rounded-xl text-sm"
              />
              <CustomSelect
                value={flatNumber}
                options={FLAT_OPTIONS}
                onChange={setFlatNumber}
                placeholder="Select Flat"
                searchable
              />
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address (for receipts & OTP)"
              className="w-full rounded-xl text-sm"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile Number (Optional)"
              className="w-full rounded-xl text-sm"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Strong Password (8+ chars, Aa1@)"
              className="w-full rounded-xl text-sm"
            />
            {err && <p className="text-xs font-semibold text-error">{err}</p>}
            <button type="submit" disabled={loading} className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold">
              {loading ? 'Sending Email OTP...' : 'Continue & Verify Email'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-3" noValidate>
            <p className="text-xs text-on-surface-variant">
              Enter the 6-digit OTP sent to <strong className="text-on-surface">{email}</strong>:
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="6-digit OTP"
              className="w-full rounded-xl text-center font-mono text-lg tracking-widest"
            />
            {err && <p className="text-xs font-semibold text-error">{err}</p>}
            <button type="submit" disabled={loading} className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold">
              {loading ? 'Creating Account...' : 'Verify & Complete Registration'}
            </button>
          </form>
        )}

        <div className="text-center pt-1">
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-semibold text-on-surface hover:underline underline-offset-4"
          >
            Already registered? Sign In
          </button>
        </div>
      </div>
    </main>
  );
}

function ForgotPasswordView({ onBack }: { readonly onBack: () => void }) {
  const [step, setStep] = useState<'email' | 'reset' | 'done'>('email');
  const [flatNumber, setFlatNumber] = useState('101');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'live' | 'sandbox'>(() => getActiveAppMode());

  const handleModeToggle = (nextMode: 'live' | 'sandbox') => {
    setMode(nextMode);
    setActiveAppMode(nextMode);
    setErr('');
    setInfo('');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setInfo('');

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setErr('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await forgotSendOtp(flatNumber, cleanEmail);
      if (res.simulated) {
        setInfo(`Offline Preview: OTP verified for Flat ${flatNumber}. Use code 123456 below.`);
      }
      setStep('reset');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');

    if (!OTP_RE.test(otp.trim())) {
      setErr('Please enter a valid 6-digit OTP.');
      return;
    }
    if (!STRONG_PASSWORD_RE.test(newPassword)) {
      setErr('New password must be 8+ characters with uppercase, lowercase, digit, and symbol.');
      return;
    }

    setLoading(true);
    try {
      await forgotVerifyReset(flatNumber, email.trim().toLowerCase(), otp.trim(), newPassword);
      setStep('done');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col justify-center px-4 py-8 pt-safe pb-safe bg-[var(--md-sys-color-background)]">
      <div className="tactile-card w-full max-w-md mx-auto rounded-3xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-on-surface">Reset Password</h1>
            <p className="text-2xs text-on-surface-variant">
              Flat number & linked email verification required
            </p>
          </div>
          <div className="flex rounded-xl border border-outline-variant p-0.5 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => handleModeToggle('live')}
              className={`px-2 py-1 rounded-lg ${mode === 'live' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'}`}
            >
              Live
            </button>
            <button
              type="button"
              onClick={() => handleModeToggle('sandbox')}
              className={`px-2 py-1 rounded-lg ${mode === 'sandbox' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'}`}
            >
              Preview
            </button>
          </div>
        </div>

        {step === 'email' && (
          <form onSubmit={handleSend} className="space-y-3" noValidate>
            <CustomSelect
              label="Flat Number"
              value={flatNumber}
              options={FLAT_OPTIONS}
              onChange={setFlatNumber}
              searchable
            />

            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Linked Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email linked with selected flat"
                className="w-full rounded-xl text-sm"
              />
            </div>

            {err && (
              <div className="rounded-xl p-3 bg-error-container text-xs font-semibold text-[var(--md-sys-color-on-error-container)]">
                {err}
              </div>
            )}

            <button type="submit" disabled={loading} className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold">
              {loading ? 'Checking Flat Email Link...' : 'Send Recovery OTP'}
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleReset} className="space-y-3" noValidate>
            {info && (
              <div className="rounded-xl p-2.5 bg-surface-variant border border-outline-variant text-2xs font-semibold text-on-surface">
                {info}
              </div>
            )}
            <p className="text-xs text-on-surface-variant">
              Flat <strong className="text-on-surface">{flatNumber}</strong> • {email}
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="6-digit OTP"
              className="w-full rounded-xl font-mono text-center tracking-widest"
            />
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Strong Password (8+ chars, Aa1@)"
              className="w-full rounded-xl text-sm"
            />
            {err && <p className="text-xs font-semibold text-error">{err}</p>}
            <button type="submit" disabled={loading} className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold">
              {loading ? 'Updating Password...' : 'Verify OTP & Update Password'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="rounded-2xl p-4 bg-success-container text-[var(--md-sys-color-on-success-container)] text-xs font-semibold">
            Password updated successfully. You can now sign in with your new credentials.
          </div>
        )}

        <div className="text-center pt-1">
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-semibold text-on-surface hover:underline underline-offset-4"
          >
            Back to Sign In
          </button>
        </div>
      </div>
    </main>
  );
}
