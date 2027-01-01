import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, AlertCircle, Lock, Mail, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { extractFriendlyError } from '../lib/firebase';
import { BrandMark } from '../components/Logo';

type AuthMode = 'login' | 'register' | 'forgot';

const WAREHOUSE_IMAGE = '/src/assets/images/auth_warehouse_panel_1798814212085.jpg';

export function AuthPage() {
  const { loginWithGoogle, loginWithEmail, registerWithEmail, resetPassword, authError } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const displayedError = localError || authError;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);

    if (!email.trim()) {
      setLocalError('Please enter your email address.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        if (!password) {
          setLocalError('Please enter your password.');
          return;
        }
        await loginWithEmail(email, password);
      } else if (mode === 'register') {
        if (!name.trim()) {
          setLocalError('Please enter your full name.');
          return;
        }
        if (password.length < 6) {
          setLocalError('Password must be at least 6 characters.');
          return;
        }
        if (password !== confirmPassword) {
          setLocalError('Passwords do not match.');
          return;
        }
        await registerWithEmail(name, email, password);
      } else {
        await resetPassword(email);
        setNotice('Password reset instructions have been sent if an account exists for this email.');
      }
    } catch (err) {
      setLocalError(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    setNotice(null);
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setLocalError(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setNotice(null);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="relative lg:w-[46%] xl:w-[48%] bg-[#142D4E] text-white overflow-hidden flex flex-col justify-between p-8 lg:p-12 min-h-[260px] lg:min-h-screen">
        {!imgFailed && (
          <img
            src={WAREHOUSE_IMAGE}
            alt="Organized industrial warehouse aisle"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E2038] via-[#142D4E]/80 to-[#142D4E]/60" />

        <div className="relative z-10 flex items-center gap-3">
          <BrandMark size={36} inverted />
          <div>
            <p className="font-display text-lg font-extrabold tracking-wide leading-none">STOCKPILOT</p>
            <p className="text-xs text-slate-300 mt-1">Smart Inventory. Better Decisions.</p>
          </div>
        </div>

        <div className="relative z-10 mt-10 lg:mt-0 max-w-md">
          <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight text-white [text-wrap:balance]">
            Centralized inventory control built for accuracy.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-200 leading-relaxed">
            Manage products, raw materials, suppliers, purchases, sales, and real-time stock movements with AI-assisted material standardization.
          </p>
          <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-3 gap-4 text-xs">
            <div>
              <p className="font-semibold text-white">Real-time ledger</p>
              <p className="text-slate-300 mt-1">Atomic stock updates</p>
            </div>
            <div>
              <p className="font-semibold text-white">AI matching</p>
              <p className="text-slate-300 mt-1">Spot duplicate names</p>
            </div>
            <div>
              <p className="font-semibold text-white">Role access</p>
              <p className="text-slate-300 mt-1">Admin &amp; Staff controls</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 hidden lg:block text-xs text-slate-300">
          StockPilot Inventory Management System
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <h2 className="font-display text-2xl font-bold text-[#142D4E]">
              {mode === 'login' && 'Sign in to StockPilot'}
              {mode === 'register' && 'Create a Staff account'}
              {mode === 'forgot' && 'Reset your password'}
            </h2>
            <p className="text-sm text-slate-500 mt-1.5">
              {mode === 'login' && 'Access your inventory workspace, transactions, and reports.'}
              {mode === 'register' && 'New accounts start with Staff access. Admins can upgrade permissions.'}
              {mode === 'forgot' && 'Enter your account email to receive a password reset link.'}
            </p>
          </div>

          {displayedError && (
            <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{displayedError}</span>
            </div>
          )}

          {notice && (
            <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-teal-50 border border-teal-200 text-sm text-teal-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full flex items-center justify-center gap-3 px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-medium text-[#1E293B] hover:bg-slate-50 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                Continue with Google
              </button>

              <div className="my-6 flex items-center gap-3">
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-xs text-slate-400">or use email</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5" htmlFor="auth-name">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Arjun Sharma"
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5" htmlFor="auth-email">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700" htmlFor="auth-password">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-[#2563EB] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5" htmlFor="auth-confirm">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-confirm"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-[#142D4E] text-white text-sm font-semibold rounded-lg hover:bg-[#1E3F6B] transition-colors disabled:opacity-60"
            >
              {busy
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : 'Send Reset Link'}
              {!busy && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-slate-600">
            {mode === 'login' && (
              <>
                Don&apos;t have an account?{' '}
                <button type="button" onClick={() => switchMode('register')} className="font-semibold text-[#2563EB] hover:underline">
                  Register
                </button>
              </>
            )}
            {mode === 'register' && (
              <>
                Already have an account?{' '}
                <button type="button" onClick={() => switchMode('login')} className="font-semibold text-[#2563EB] hover:underline">
                  Sign in
                </button>
              </>
            )}
            {mode === 'forgot' && (
              <button type="button" onClick={() => switchMode('login')} className="font-semibold text-[#2563EB] hover:underline">
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
