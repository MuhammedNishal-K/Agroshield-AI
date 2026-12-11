import React, { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Loader2,
  Check,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../contexts/AppContext';
import type { UserRole } from '../types/app';

function evaluatePasswordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ['Too short', 'Weak', 'Fair', 'Strong', 'Very strong'];
  const colors = [
    'bg-slate-300',
    'bg-red-500',
    'bg-amber-500',
    'bg-emerald-500',
    'bg-emerald-700',
  ];
  return { score, label: labels[score], color: colors[score] };
}

export function AuthView() {
  const {
    setViewMode,
    setActiveModule,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
    enterDemoMode,
  } = useApp();

  const [tab, setTab] = useState<'login' | 'register' | 'reset' | 'phone'>('login');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Register fields
  const [name, setName] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('Karnataka');

  const strength = evaluatePasswordStrength(password);

  const friendlyFirebaseError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Use Google Sign-In below right now, or enable Email/Password in your Firebase Console.';
    }
    if (raw.includes('popup-closed-by-user')) {
      return 'Sign-in popup was closed before completing authentication.';
    }
    if (raw.includes('invalid-credential') || raw.includes('wrong-password') || raw.includes('user-not-found')) {
      return 'Invalid email or password. Double-check your credentials or reset your password.';
    }
    if (raw.includes('email-already-in-use')) {
      return 'An account with this email already exists. Please sign in instead.';
    }
    return raw;
  };

  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      await loginWithGoogle(rememberMe);
    } catch (err) {
      setErrorMsg(friendlyFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      await loginWithEmail(email, password, rememberMe);
    } catch (err) {
      setErrorMsg(friendlyFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (strength.score < 2) {
      setErrorMsg('Please choose a stronger password (at least 8 characters with numbers or mixed case).');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      await registerWithEmail({
        name,
        email,
        password,
        district,
        state: stateName,
      });
    } catch (err) {
      setErrorMsg(friendlyFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setErrorMsg('Enter your registered email address first.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      await requestPasswordReset(email);
      setTab('login');
    } catch (err) {
      setErrorMsg(friendlyFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F8FAF9] dark:bg-[#09120E]">
      {/* Left Brand Editorial Column */}
      <div className="lg:col-span-5 bg-[#0B2E22] text-white p-8 lg:p-12 flex flex-col justify-between">
        <div>
          <button
            type="button"
            onClick={() => setViewMode('landing')}
            className="inline-flex items-center gap-2 text-xs text-emerald-200 hover:text-white mb-10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to AgroShield AI</span>
          </button>

          <div className="flex items-center gap-3">
            <BrandLogo size={36} inverted />
            <div>
              <h1 className="text-xl font-bold tracking-tight">AgroShield AI</h1>
              <p className="text-xs text-emerald-300">Predict. Protect. Prevent.</p>
            </div>
          </div>

          <h2 className="text-2xl sm:text-3xl font-bold mt-10 leading-snug">
            Role-protected clinical screening and toxicology research workspace.
          </h2>
          <p className="text-sm text-emerald-100/80 mt-4 leading-relaxed">
            Sign in with Firebase Authentication to securely persist patient profiles, supervised ML
            assessments, Explainable AI reports, and research experiments in Cloud Firestore.
          </p>

          <div className="mt-8 space-y-3 text-xs text-emerald-100/90">
            {[
              'Google Sign-In enabled immediately via Firebase Authentication',
              'Strict Role-Based Access Control (Farmer, Doctor, Researcher, Admin)',
              'Zero self-assigned Admin, Doctor, or Researcher privileges',
              'Emergency Assistance & first-aid remain accessible without login',
            ].map((line) => (
              <div key={line} className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{line}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-emerald-900 space-y-3">
          <div className="text-xs font-semibold text-emerald-200">
            Immediate Emergency Access (No Sign-In)
          </div>
          <button
            type="button"
            onClick={() => {
              enterDemoMode('farmer');
              setActiveModule('emergency');
            }}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Open Emergency Contacts & First-Aid (108 / 112)</span>
          </button>
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          {/* Segmented Mode Selector */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#0F1E17] rounded-lg">
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'register', label: 'Register' },
              { id: 'phone', label: 'Mobile OTP' },
              { id: 'reset', label: 'Reset' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id as typeof tab);
                  setErrorMsg('');
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-white dark:bg-[#173025] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Primary Google Sign-In */}
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full py-3 px-4 rounded-xl border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] hover:bg-slate-50 dark:hover:bg-[#142920] text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.2 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c1-2.9 3.6-5 6.8-5z"
                />
              </svg>
            )}
            <span>Continue with Google (Recommended)</span>
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200 dark:border-emerald-950" />
            <span className="px-3 text-xs text-slate-400">or use email credentials</span>
            <div className="flex-grow border-t border-slate-200 dark:border-emerald-950" />
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-200 leading-relaxed">
              {errorMsg}
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Remember me on this device</span>
                </label>
                <button
                  type="button"
                  onClick={() => setTab('reset')}
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Signing in...' : 'Sign In with Email'}
              </button>
            </form>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                />
              </div>

              <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/25 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  All new accounts start with a standard <strong>Farmer / Agricultural Worker</strong> profile after email verification. Once your email is verified, you can request <strong>Doctor</strong> or <strong>Researcher</strong> verification (reviewed by an Administrator) anytime in <strong>Settings</strong>.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">District</label>
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g., Mandya"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">State</label>
                  <input
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Karnataka"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-3.5 py-2 pr-10 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-2 p-1 text-slate-400 cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {password && (
                  <div className="mt-2 space-y-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((idx) => (
                        <div
                          key={idx}
                          className={`h-1 rounded-full ${
                            strength.score >= idx ? strength.color : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500">Password strength: {strength.label}</p>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          )}

          {tab === 'phone' && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Smartphone className="w-4 h-4 text-emerald-700" />
                <span>Mobile Number & OTP Configuration Status</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Firebase Phone SMS OTP requires enabling the <strong>Phone</strong> sign-in provider
                and configuring a Blaze SMS quota / reCAPTCHA verifier in Firebase Console. To avoid
                pretending SMS verification works without carrier provisioning, use{' '}
                <strong>Google Sign-In</strong> above for full cloud persistence right now.
              </p>
              <button
                type="button"
                onClick={() => toast.info('Enable Authentication → Sign-in method → Phone in Firebase Console to activate SMS OTP.')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
                <span>View Firebase Phone Auth setup step</span>
              </button>
            </div>
          )}

          {tab === 'reset' && (
            <form onSubmit={handleReset} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Enter your registered email address and Firebase Authentication will send a secure
                password reset link.
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] rounded-lg cursor-pointer"
              >
                {busy ? 'Sending...' : 'Send Password Reset Email'}
              </button>
            </form>
          )}

          {/* Anonymous Educational Demo Mode */}
          <div className="pt-4 border-t border-slate-200 dark:border-emerald-950 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>Anonymous Educational Demo Mode (Local Preview)</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { role: 'farmer', label: 'Farmer View' },
                  { role: 'doctor', label: 'Doctor View' },
                  { role: 'researcher', label: 'Researcher View' },
                ] as { role: UserRole; label: string }[]
              ).map((item) => (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => enterDemoMode(item.role)}
                  className="py-2 px-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] hover:border-emerald-600 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
