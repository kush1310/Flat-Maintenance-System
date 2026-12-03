/**
 * Authentication Pages: Login, Resident Sign Up, and Forgot Password.
 * Complies with SKILL 06: no bottom navbar or logout button on auth pages;
 * Forgot Password and Sign Up rendered as clickable text links.
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { AuthUser, UserRole } from '@/types';
import {
  enterSandboxSession,
  forgotSendOtp,
  forgotVerifyReset,
  loginSendOtp,
  loginVerifyOtp,
  registerSendOtp,
  registerVerifyOtp,
} from '@/services/api';
import { AppBrand } from '@/components/common/BrandAndMotion';

const ALL_FLATS = [
  '101', '102', '103', '104',
  '201', '202', '203', '204',
  '301', '302', '303', '304',
  '401', '402', '403', '404',
  '501', '502', '503', '504',
  '601', '602', '603', '604',
];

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

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = 'rgba(8, 145, 178, 0.25)';
      ctx.beginPath();
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.stroke();
    }
    ctx.font = 'bold 20px JetBrains Mono, monospace';
    ctx.fillStyle = '#0891b2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, canvas.width / 2, canvas.height / 2);
  };

  useEffect(() => {
    refreshCaptcha();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (captchaInput.trim().toUpperCase() !== captchaCode) {
      setErrorMsg('CAPTCHA code did not match. Please try again.');
      setCaptchaInput('');
      refreshCaptcha();
      return;
    }

    setLoading(true);
    try {
      const res = await loginSendOtp(username.trim(), password);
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
    if (!/^\d{6}$/.test(otpInput.trim())) {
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
    const user = await enterSandboxSession(role);
    onAuthenticated(user);
  };

  return (
    <main className="min-h-screen flex flex-col justify-center px-4 py-8 pt-safe pb-safe bg-[var(--md-sys-color-background)]">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md mx-auto space-y-5"
      >
        <div className="glass-surface rounded-3xl p-6 space-y-5">
          <AppBrand size="lg" subtitle="Sign in to Solvance • Shreeji Complex" />

          <form onSubmit={handleSubmit} className="space-y-4">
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
                placeholder="e.g. secretary or resident@email.com"
                className="w-full rounded-xl border-outline bg-surface text-sm text-on-surface focus:border-primary focus:ring-primary"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-bold text-on-surface mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border-outline bg-surface text-sm text-on-surface pr-11 focus:border-primary focus:ring-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-on-surface-variant"
                  aria-label="Toggle password visibility"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="login-captcha" className="block text-xs font-bold text-on-surface mb-1">
                Security CAPTCHA
              </label>
              <div className="flex items-center gap-2">
                <canvas
                  ref={canvasRef}
                  width={120}
                  height={42}
                  className="rounded-xl border border-outline-variant flex-shrink-0"
                />
                <button
                  type="button"
                  onClick={refreshCaptcha}
                  className="touch-target flex items-center justify-center rounded-xl border border-outline-variant bg-surface text-primary"
                  aria-label="Reload CAPTCHA"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <input
                  id="login-captcha"
                  type="text"
                  required
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value)}
                  placeholder="Code"
                  className="w-full rounded-xl border-outline bg-surface text-sm font-mono uppercase text-on-surface focus:border-primary focus:ring-primary"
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
              className="tactile-cta w-full rounded-2xl py-3.5 font-bold text-sm flex items-center justify-center gap-2 touch-target"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              <span>{loading ? 'Sending Verification OTP...' : 'Sign In Securely'}</span>
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={onGoForgot}
                className="font-semibold text-primary hover:underline"
              >
                Forgot Password?
              </button>
              <button
                type="button"
                onClick={onGoSignup}
                className="font-semibold text-primary hover:underline"
              >
                New Resident? Sign Up
              </button>
            </div>
          </form>
        </div>

        {/* Offline Preview Sandbox Box for instant testing before NeonDB deployment */}
        <section className="tactile-card rounded-3xl p-4 space-y-3 border-dashed border-primary/50">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <h2 className="text-xs font-extrabold text-on-surface uppercase tracking-wide">
              Offline App Preview (Before NeonDB Setup)
            </h2>
          </div>
          <p className="text-2xs text-on-surface-variant leading-relaxed">
            Preview all screens, mandatory biometric blur lock, dummy UPI payment flow, and PDF reports directly on-device:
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
                className="py-2.5 px-3 rounded-xl bg-primary-container/60 hover:bg-primary-container text-on-primary-container text-2xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </section>
      </motion.div>

      {/* 2FA OTP Modal */}
      {otpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="glass-surface-strong w-full max-w-sm rounded-3xl p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl cyan-hero-gradient text-white flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-on-surface">Two-Factor Email OTP</h3>
            <p className="text-xs text-on-surface-variant">
              Enter the 6-digit verification code sent to <strong>{maskedEmail}</strong>.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
              placeholder="6-digit OTP"
              className="w-full rounded-xl border-outline bg-surface text-center font-mono text-lg tracking-widest text-on-surface"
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
    setLoading(true);
    try {
      await registerSendOtp({ username, email, fullName, flatNumber, phone, password });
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
    setLoading(true);
    try {
      const user = await registerVerifyOtp({ username, email, fullName, flatNumber, phone, password, otp });
      onAuthenticated(user);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col justify-center px-4 py-8 pt-safe pb-safe bg-[var(--md-sys-color-background)]">
      <div className="glass-surface w-full max-w-md mx-auto rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl cyan-hero-gradient text-white flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-on-surface">Resident Registration</h1>
            <p className="text-2xs text-on-surface-variant">Create an account tied to your flat number</p>
          </div>
        </div>

        {step === 'form' ? (
          <form onSubmit={handleSend} className="space-y-3">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-xl border-outline bg-surface text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                className="w-full rounded-xl border-outline bg-surface text-sm"
              />
              <select
                value={flatNumber}
                onChange={(e) => setFlatNumber(e.target.value)}
                className="w-full rounded-xl border-outline bg-surface text-sm"
              >
                {ALL_FLATS.map((f) => (
                  <option key={f} value={f}>
                    Flat {f}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address (for receipts & OTP)"
              className="w-full rounded-xl border-outline bg-surface text-sm"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile Number (Optional)"
              className="w-full rounded-xl border-outline bg-surface text-sm"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Strong Password (8+ chars, Aa1@)"
              className="w-full rounded-xl border-outline bg-surface text-sm"
            />
            {err && <p className="text-xs font-semibold text-error">{err}</p>}
            <button type="submit" disabled={loading} className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold">
              {loading ? 'Sending Email OTP...' : 'Continue & Verify Email'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-3">
            <p className="text-xs text-on-surface-variant">
              Enter the 6-digit OTP sent to <strong>{email}</strong>:
            </p>
            <input
              type="text"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="6-digit OTP"
              className="w-full rounded-xl border-outline bg-surface text-center font-mono text-lg tracking-widest"
            />
            {err && <p className="text-xs font-semibold text-error">{err}</p>}
            <button type="submit" disabled={loading} className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold">
              {loading ? 'Creating Account...' : 'Verify & Complete Registration'}
            </button>
          </form>
        )}

        <div className="text-center pt-1">
          <button type="button" onClick={onBack} className="text-xs font-semibold text-primary hover:underline">
            Already registered? Sign In
          </button>
        </div>
      </div>
    </main>
  );
}

function ForgotPasswordView({ onBack }: { readonly onBack: () => void }) {
  const [step, setStep] = useState<'email' | 'reset' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      await forgotSendOtp(email.trim());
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
    setLoading(true);
    try {
      await forgotVerifyReset(email.trim(), otp.trim(), newPassword);
      setStep('done');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col justify-center px-4 py-8 pt-safe pb-safe bg-[var(--md-sys-color-background)]">
      <div className="glass-surface w-full max-w-md mx-auto rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-error-container text-error flex items-center justify-center">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-on-surface">Reset Password</h1>
            <p className="text-2xs text-on-surface-variant">OTP-verified account recovery</p>
          </div>
        </div>

        {step === 'email' && (
          <form onSubmit={handleSend} className="space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Registered Email Address"
              className="w-full rounded-xl border-outline bg-surface text-sm"
            />
            {err && <p className="text-xs font-semibold text-error">{err}</p>}
            <button type="submit" disabled={loading} className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold">
              {loading ? 'Dispatching OTP...' : 'Send Recovery OTP'}
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleReset} className="space-y-3">
            <input
              type="text"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="6-digit OTP"
              className="w-full rounded-xl border-outline bg-surface font-mono text-center tracking-widest"
            />
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Strong Password (8+ chars, Aa1@)"
              className="w-full rounded-xl border-outline bg-surface text-sm"
            />
            {err && <p className="text-xs font-semibold text-error">{err}</p>}
            <button type="submit" disabled={loading} className="tactile-cta w-full py-3.5 rounded-2xl text-sm font-bold">
              {loading ? 'Updating Password...' : 'Verify OTP & Update Password'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="rounded-2xl p-4 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
            Password updated successfully. You can now sign in with your new credentials.
          </div>
        )}

        <div className="text-center pt-1">
          <button type="button" onClick={onBack} className="text-xs font-semibold text-primary hover:underline">
            Back to Sign In
          </button>
        </div>
      </div>
    </main>
  );
}
