import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  PhoneCall,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import {
  completeGoogleOnboarding,
  isUsernameAvailable,
  loginWithGoogle,
  loginWithUsername,
  registerWithUsername,
  validateUsernameInput,
} from '../services/authService';
import { DEFAULT_ASSETS } from '../types';
import { firebaseConfig } from '../firebase';

interface AuthScreenProps {
  pendingGoogleUser: User | null;
  onGoogleOnboardingNeeded: (user: User) => void;
  onAuthComplete: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  pendingGoogleUser,
  onGoogleOnboardingNeeded,
  onAuthComplete,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsEmailProviderSetup, setNeedsEmailProviderSetup] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');

  const isOnboarding = Boolean(pendingGoogleUser);

  useEffect(() => {
    if (pendingGoogleUser?.displayName && !displayName) {
      setDisplayName(pendingGoogleUser.displayName);
    }
  }, [pendingGoogleUser, displayName]);

  useEffect(() => {
    if (mode !== 'register' && !isOnboarding) {
      setUsernameStatus('idle');
      return;
    }
    const trimmed = username.trim();
    if (!trimmed) {
      setUsernameStatus('idle');
      return;
    }
    if (validateUsernameInput(trimmed)) {
      setUsernameStatus('invalid');
      return;
    }
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const ok = await isUsernameAvailable(trimmed);
        setUsernameStatus(ok ? 'available' : 'taken');
      } catch {
        setUsernameStatus('idle');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [username, mode, isOnboarding]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNeedsEmailProviderSetup(false);
    setLoading(true);
    try {
      if (isOnboarding && pendingGoogleUser) {
        await completeGoogleOnboarding(pendingGoogleUser, username, displayName);
        onAuthComplete();
      } else if (mode === 'register') {
        await registerWithUsername(username, password, displayName || username);
        onAuthComplete();
      } else {
        await loginWithUsername(username, password);
        onAuthComplete();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (
        msg.includes('auth/operation-not-allowed') ||
        msg.includes('auth/admin-restricted-operation')
      ) {
        setNeedsEmailProviderSetup(true);
        setError(
          'Username & Password sign-in requires enabling the Email/Password provider in Firebase Authentication.'
        );
      } else if (msg.includes('auth/wrong-password') || msg.includes('auth/invalid-credential')) {
        setError('Incorrect username or password.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setNeedsEmailProviderSetup(false);
    setLoading(true);
    try {
      const res = await loginWithGoogle();
      if (res.needsOnboarding) {
        onGoogleOnboardingNeeded(res.user);
      } else {
        onAuthComplete();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Visual Column */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 overflow-hidden bg-slate-900 items-stretch">
        <img
          src={DEFAULT_ASSETS.AUTH_BACKDROP}
          alt="GUNJAN architectural glass backdrop"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/20" />
        <div className="relative z-10 flex flex-col justify-between p-12 w-full text-white">
          <BrandLogo size="lg" inverted />

          <div className="max-w-lg space-y-6">
            <h1 className="text-4xl xl:text-5xl font-bold tracking-tight leading-tight text-balance">
              Direct messaging, HD calls, and live screen sharing in one workspace.
            </h1>
            <p className="text-base text-slate-200 leading-relaxed">
              Connect instantly using your unique username or User ID. Create private channels and
              groups, share media, and jump into WebRTC voice or video calls seamlessly across desktop
              and mobile.
            </p>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15 text-sm text-slate-200">
              <div className="flex items-center gap-2.5">
                <PhoneCall className="w-4 h-4 text-teal-400 shrink-0" />
                <span>HD Voice, Video &amp; Screen Share</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
                <span>Unique User ID &amp; Privacy Controls</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Auth Form Column */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-7">
          <div className="flex items-center justify-between lg:hidden">
            <BrandLogo size="md" />
          </div>

          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {isOnboarding
                ? 'Choose your username'
                : mode === 'login'
                  ? 'Welcome back'
                  : 'Create your account'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {isOnboarding
                ? 'Set a unique @username so friends can find and message you.'
                : mode === 'login'
                  ? 'Sign in with your unique username or Google account.'
                  : 'Every account receives a unique User ID and customizable profile.'}
            </p>
          </div>

          {!isOnboarding && (
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-200/75 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setNeedsEmailProviderSetup(false);
                }}
                className={`py-2 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setNeedsEmailProviderSetup(false);
                }}
                className={`py-2 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="auth-username"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                  @
                </span>
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                  placeholder="alex_mercer"
                  required
                  minLength={3}
                  maxLength={24}
                  className="w-full pl-8 pr-10 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                {(mode === 'register' || isOnboarding) && username.length > 0 && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2">
                    {usernameStatus === 'checking' && (
                      <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                    )}
                    {usernameStatus === 'available' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    )}
                    {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                      <XCircle className="w-4 h-4 text-rose-500" />
                    )}
                  </span>
                )}
              </div>
              {(mode === 'register' || isOnboarding) && usernameStatus === 'taken' && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  This username is already in use.
                </p>
              )}
              {(mode === 'register' || isOnboarding) && usernameStatus === 'invalid' && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  Use 3–24 letters, numbers, or underscores.
                </p>
              )}
            </div>

            {(mode === 'register' || isOnboarding) && (
              <div>
                <label
                  htmlFor="auth-displayname"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Display Name
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-displayname"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Mercer"
                    maxLength={50}
                    required
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
            )}

            {!isOnboarding && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    required
                    minLength={6}
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300 space-y-2">
                <p>{error}</p>
                {needsEmailProviderSetup && (
                  <div className="pt-2 border-t border-rose-200 dark:border-rose-800/70 text-xs space-y-1.5 text-rose-800 dark:text-rose-200">
                    <p className="font-semibold">How to enable Username &amp; Password Auth:</p>
                    <ol className="list-decimal list-inside space-y-1">
                      <li>Open Firebase Console Authentication Sign-in methods.</li>
                      <li>Click &quot;Email/Password&quot; and toggle Enable ON, then Save.</li>
                      <li>Or click &quot;Continue with Google&quot; below to sign in right away.</li>
                    </ol>
                    <a
                      href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium underline"
                    >
                      Open Firebase Auth Providers
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {isOnboarding
                      ? 'Complete Setup'
                      : mode === 'login'
                        ? 'Sign In'
                        : 'Create Account'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {!isOnboarding && (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                <span className="shrink mx-3 text-xs text-slate-500 dark:text-slate-400">or</span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center justify-center gap-2.5 transition-colors min-h-[44px]"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
