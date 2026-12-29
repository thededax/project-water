import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { AlertCircle, Building2, CheckCircle2, Droplets, ShieldAlert, Truck } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { BRAND } from '../../config/brand';
import {
  isFirebaseConfigured,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from '../../lib/firebase';
import { api, ApiError, type CatalogResponse, type MeResponse } from '../../services/api';
import { homePathForRole, useAuth } from '../../hooks/useAuth';

export type LoginPortalTab = 'customer' | 'supplier' | 'delivery';

function resolveTabFromQuery(param: string | null): LoginPortalTab | null {
  if (param === 'supplier' || param === 'delivery' || param === 'customer') return param;
  return null;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Incorrect email or password. Please check your credentials and try again.',
  'auth/wrong-password': 'Incorrect email or password. Please check your credentials and try again.',
  'auth/user-not-found': 'No account found with this email address.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/email-already-in-use': 'An account already exists with this email. Try logging in instead.',
  'auth/weak-password': 'Password is too weak. Use at least 8 characters.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes before trying again.',
  'auth/popup-closed-by-user': 'Google sign-in was cancelled before completing.',
  'auth/network-request-failed': 'Network error. Check your internet connection and try again.',
};

function formatAuthError(err: unknown, fallback: string): string {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  if (code && AUTH_ERROR_MESSAGES[code]) {
    return AUTH_ERROR_MESSAGES[code];
  }
  if (err instanceof Error) {
    const match = /\((auth\/[a-z0-9-]+)\)/i.exec(err.message);
    if (match && AUTH_ERROR_MESSAGES[match[1]]) {
      return AUTH_ERROR_MESSAGES[match[1]];
    }
    return err.message;
  }
  return fallback;
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main id="main-content" className="flex min-h-screen flex-col items-center justify-center bg-porcelain px-4 py-8">
      <div className="w-full max-w-md rounded-lg border border-border-hair bg-surface p-6">
        <Link to="/" className="mb-5 inline-block">
          <BrandMark withWordmark size={30} subtitle={BRAND.city} />
        </Link>
        <h1 className="text-xl font-extrabold text-ink">{title}</h1>
        <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
        {!isFirebaseConfigured && (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-soft p-3 text-xs text-amber-text">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Firebase Authentication is not configured for this environment. Add <span className="font-mono">VITE_FIREBASE_*</span> variables per <span className="font-mono">FIREBASE_SETUP.md</span>.
            </span>
          </div>
        )}
        <div className="mt-5">{children}</div>
      </div>
    </main>
  );
}

export const LoginPage: React.FC<{ defaultRole?: LoginPortalTab }> = ({ defaultRole }) => {
  const navigate = useNavigate();
  const { staffId } = useParams<{ staffId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile, needsOnboarding, refreshProfile } = useAuth();

  const initialTab: LoginPortalTab =
    defaultRole ?? resolveTabFromQuery(searchParams.get('role')) ?? 'customer';
  const [tab, setTab] = useState<LoginPortalTab>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [roleMismatch, setRoleMismatch] = useState<{
    message: string;
    targetPath: string;
    targetLabel: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (defaultRole) setTab(defaultRole);
    else {
      const q = resolveTabFromQuery(searchParams.get('role'));
      if (q) setTab(q);
    }
  }, [defaultRole, searchParams]);

  const routeAfterAuth = (me: MeResponse | null, selectedTab: LoginPortalTab) => {
    if (!me) {
      if (selectedTab === 'supplier') {
        setRoleMismatch({
          message:
            'This account is not registered as a Supplier Owner. Only the authorized plant owner email can open the Supplier CRM.',
          targetPath: '/onboarding',
          targetLabel: 'Continue as Customer instead',
        });
        return;
      }
      if (selectedTab === 'delivery') {
        setRoleMismatch({
          message:
            'This email is not authorized for this delivery staff portal. Ask your plant owner to add your Gmail in Supplier CRM → Staff and share your personal link.',
          targetPath: '/onboarding',
          targetLabel: 'Continue as Customer instead',
        });
        return;
      }
      navigate('/onboarding', { replace: true });
      return;
    }

    const actualRole = me.user.role;
    const isAdmin = actualRole === 'SUPPLIER_ADMIN' || actualRole === 'SUPER_ADMIN';
    const isStaff = actualRole === 'DELIVERY_STAFF';

    if (selectedTab === 'delivery') {
      if (!isStaff) {
        setRoleMismatch({
          message: `Signed in as ${me.user.email}, which is registered as ${actualRole.replace('_', ' ')} — not a Delivery Staff account.`,
          targetPath: homePathForRole(actualRole),
          targetLabel: isAdmin ? 'Open Supplier CRM' : 'Open Customer App',
        });
        return;
      }
      if (staffId && me.staff?.id && me.staff.id !== staffId) {
        setRoleMismatch({
          message:
            'This personal link belongs to a different delivery staff member. Sign out and log in with the assigned account, or open your own Delivery Portal.',
          targetPath: '/delivery',
          targetLabel: 'Open My Delivery Portal',
        });
        return;
      }
      navigate('/delivery', { replace: true });
      return;
    }

    if (selectedTab === 'supplier') {
      if (!isAdmin) {
        setRoleMismatch({
          message: `Signed in as ${me.user.email}, which is registered as ${actualRole.replace('_', ' ')} — not a Supplier Owner account.`,
          targetPath: homePathForRole(actualRole),
          targetLabel: isStaff ? 'Open Delivery Portal' : 'Open Customer App',
        });
        return;
      }
      navigate('/supplier', { replace: true });
      return;
    }

    // Customer tab
    if (isAdmin || isStaff) {
      setRoleMismatch({
        message: `Signed in as ${me.user.email}, which is registered as ${actualRole.replace('_', ' ')}.`,
        targetPath: homePathForRole(actualRole),
        targetLabel: isStaff ? 'Open Delivery Portal' : 'Open Supplier CRM',
      });
      return;
    }

    navigate('/app', { replace: true });
  };

  useEffect(() => {
    if (profile) {
      routeAfterAuth(profile, tab);
    } else if (needsOnboarding && tab === 'customer') {
      navigate('/onboarding', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, needsOnboarding]);

  const switchTab = (next: LoginPortalTab) => {
    setTab(next);
    setError(null);
    setRoleMismatch(null);
    if (!defaultRole && !staffId) {
      setSearchParams({ role: next }, { replace: true });
    }
  };

  const resolveAfterFirebaseSignIn = async () => {
    setNeedsVerification(false);
    setVerifyNotice(null);
    let me = await refreshProfile();
    // 1-tap automatic activation when a pre-authorized delivery rider signs in on Delivery tab / personal link
    if (!me && tab === 'delivery') {
      try {
        await api.claimStaff(staffId);
        me = await refreshProfile();
      } catch (claimErr) {
        if (claimErr instanceof ApiError && claimErr.code === 'EMAIL_NOT_VERIFIED') {
          setNeedsVerification(true);
          setError('Your email address is not verified yet. Verify your inbox link (or tap Continue with Google) to activate your rider account.');
          return;
        }
        setError(
          claimErr instanceof Error
            ? claimErr.message
            : 'This account is not pre-authorized for this delivery staff link.'
        );
        return;
      }
    }
    routeAfterAuth(me, tab);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRoleMismatch(null);
    setBusy(true);
    try {
      await signInWithEmail(email, password);
      await resolveAfterFirebaseSignIn();
    } catch (err) {
      setError(formatAuthError(err, 'Unable to sign in.'));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setRoleMismatch(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      await resolveAfterFirebaseSignIn();
    } catch (err) {
      setError(formatAuthError(err, 'Google sign-in failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchAccount = async () => {
    setBusy(true);
    setError(null);
    setRoleMismatch(null);
    try {
      await signOutUser();
      await refreshProfile();
      setEmail('');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  const isSupplier = tab === 'supplier';
  const isDelivery = tab === 'delivery';

  const heading = isDelivery
    ? 'Delivery Staff Login'
    : isSupplier
      ? 'Supplier Owner Login'
      : 'Customer Login';

  const subheading = isDelivery
    ? 'Sign in with your pre-authorized Gmail to view your assigned drops, scan QR jars & collect returns.'
    : isSupplier
      ? 'Access your SahiJal plant CRM, orders, QR jars, riders & payments.'
      : 'Sign in to order 20L jars, manage weekly plans & track returns.';

  return (
    <AuthShell title={heading} subtitle={subheading}>
      {isDelivery && staffId && (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-petrol/25 bg-petrol-light px-3 py-2 text-xs font-semibold text-petrol">
          <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Personal staff link: <span className="font-mono">{staffId}</span> — only the assigned account can access.</span>
        </div>
      )}

      {!staffId && (
        <div
          role="tablist"
          aria-label="Choose login portal"
          className="mb-5 grid grid-cols-3 gap-1 rounded-md border border-border-hair bg-porcelain p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'customer'}
            onClick={() => switchTab('customer')}
            className={`tap-target inline-flex items-center justify-center gap-1 rounded px-2 text-xs font-bold transition-colors ${
              tab === 'customer'
                ? 'bg-petrol text-white'
                : 'text-ink-muted hover:bg-surface hover:text-ink'
            }`}
          >
            <Droplets className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Customer
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isSupplier}
            onClick={() => switchTab('supplier')}
            className={`tap-target inline-flex items-center justify-center gap-1 rounded px-2 text-xs font-bold transition-colors ${
              isSupplier
                ? 'bg-petrol text-white'
                : 'text-ink-muted hover:bg-surface hover:text-ink'
            }`}
          >
            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Supplier
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isDelivery}
            onClick={() => switchTab('delivery')}
            className={`tap-target inline-flex items-center justify-center gap-1 rounded px-2 text-xs font-bold transition-colors ${
              isDelivery
                ? 'bg-petrol text-white'
                : 'text-ink-muted hover:bg-surface hover:text-ink'
            }`}
          >
            <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Delivery
          </button>
        </div>
      )}

      {roleMismatch && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-4 rounded-md border border-accent-text bg-amber-soft p-3 text-xs text-amber-text"
        >
          <p className="font-semibold">{roleMismatch.message}</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => navigate(roleMismatch.targetPath, { replace: true })}
              className="tap-target flex-1 rounded-md bg-petrol px-3 text-xs font-semibold text-white hover:bg-petrol-dark"
            >
              {roleMismatch.targetLabel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleSwitchAccount}
              className="tap-target flex-1 rounded-md border border-border-input bg-surface px-3 text-xs font-semibold text-ink hover:bg-porcelain"
            >
              Switch account
            </button>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" aria-live="assertive" className="mb-4 space-y-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          <div>{error}</div>
          {needsVerification && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await resendVerificationEmail();
                  setVerifyNotice('Verification email sent — check your inbox, verify, and sign in again.');
                } catch (resendErr) {
                  setVerifyNotice(resendErr instanceof Error ? resendErr.message : 'Could not resend verification email.');
                }
              }}
              className="rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
            >
              Resend Verification Email
            </button>
          )}
          {verifyNotice && <div className="text-emerald-900">{verifyNotice}</div>}
        </div>
      )}
      <button
        type="button"
        disabled={busy || !isFirebaseConfigured}
        onClick={handleGoogle}
        className="tap-target-lg flex w-full items-center justify-center rounded-md border border-border-input bg-surface px-4 text-sm font-semibold text-ink hover:bg-porcelain disabled:opacity-100"
      >
        {isDelivery
          ? 'Continue with Google (Delivery Rider)'
          : isSupplier
            ? 'Continue with Google (Plant Owner)'
            : 'Continue with Google'}
      </button>
      <div className="my-4 flex items-center gap-3 text-xs text-ink-muted">
        <span className="h-px flex-1 bg-border-hair" />
        <span>or email</span>
        <span className="h-px flex-1 bg-border-hair" />
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="login-email" className="block text-xs font-semibold text-ink">
            {isDelivery ? 'Assigned Rider Email' : isSupplier ? 'Owner Email' : 'Email'}
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="tap-target mt-1 w-full rounded-md border border-border-input bg-surface px-3 text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor="login-password" className="block text-xs font-semibold text-ink">Password</label>
          <input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="tap-target mt-1 w-full rounded-md border border-border-input bg-surface px-3 text-sm text-ink"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !isFirebaseConfigured}
          className="tap-target-lg w-full rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-100"
        >
          {busy
            ? 'Signing in…'
            : isDelivery
              ? 'Open Delivery Portal'
              : isSupplier
                ? 'Sign in to Supplier CRM'
                : 'Log in as Customer'}
        </button>
      </form>
      <div className="mt-4 flex items-center justify-between gap-2 text-xs">
        <Link to="/forgot-password" className="font-semibold text-petrol hover:underline">Forgot password?</Link>
        {isDelivery ? (
          <Link to="/login" className="font-semibold text-petrol hover:underline">All login portals</Link>
        ) : isSupplier ? (
          <span className="text-right text-ink-muted">Authorized owners only</span>
        ) : (
          <Link to="/signup" className="font-semibold text-petrol hover:underline">Create customer account</Link>
        )}
      </div>
    </AuthShell>
  );
};

export const SignupPage: React.FC = () => {
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      const me = await refreshProfile();
      navigate(me ? homePathForRole(me.user.role) : '/onboarding', { replace: true });
    } catch (err) {
      setError(formatAuthError(err, 'Google sign-in failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await signUpWithEmail(email, password);
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setError(formatAuthError(err, 'Unable to create account.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create account" subtitle="Step 1 of 2: set up your login credentials.">
      {error && (
        <div role="alert" aria-live="assertive" className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}
      <button
        type="button"
        disabled={busy || !isFirebaseConfigured}
        onClick={handleGoogle}
        className="tap-target-lg flex w-full items-center justify-center rounded-md border border-border-input bg-surface px-4 text-sm font-semibold text-ink hover:bg-porcelain"
      >
        Continue with Google
      </button>
      <div className="my-4 flex items-center gap-3 text-xs text-ink-muted">
        <span className="h-px flex-1 bg-border-hair" />
        <span>or email</span>
        <span className="h-px flex-1 bg-border-hair" />
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="signup-email" className="block text-xs font-semibold text-ink">Email</label>
          <input
            id="signup-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="tap-target mt-1 w-full rounded-md border border-border-hair bg-surface px-3 text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor="signup-password" className="block text-xs font-semibold text-ink">Password (min 8 characters)</label>
          <input
            id="signup-password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="tap-target mt-1 w-full rounded-md border border-border-hair bg-surface px-3 text-sm text-ink"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !isFirebaseConfigured}
          className="tap-target-lg w-full rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-50"
        >
          {busy ? 'Creating…' : 'Continue to Delivery Details'}
        </button>
      </form>
      <p className="mt-4 text-center text-xs text-ink-muted">
        Already have an account? <Link to="/login" className="font-semibold text-petrol hover:underline">Log in</Link>
      </p>
    </AuthShell>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(formatAuthError(err, 'Unable to send reset email.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Reset password" subtitle="We will send a password reset link to your email.">
      {sent ? (
        <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Reset link sent if an account exists for {email}. Check your inbox.</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          {error && (
            <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{error}</div>
          )}
          <div>
            <label htmlFor="reset-email" className="block text-xs font-semibold text-ink">Email</label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="tap-target mt-1 w-full rounded-md border border-border-hair bg-surface px-3 text-sm text-ink"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !isFirebaseConfigured}
            className="tap-target-lg w-full rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-50"
          >
            {busy ? 'Sending…' : 'Send Reset Link'}
          </button>
        </form>
      )}
      <p className="mt-4 text-center text-xs">
        <Link to="/login" className="font-semibold text-petrol hover:underline">Back to Log in</Link>
      </p>
    </AuthShell>
  );
};

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { firebaseUser, profile, refreshProfile } = useAuth();
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [name, setName] = useState(firebaseUser?.displayName ?? '');
  const [mobile, setMobile] = useState('');
  const [serviceAreaId, setServiceAreaId] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile) {
      navigate(homePathForRole(profile.user.role), { replace: true });
      return;
    }
    api
      .getCatalog(BRAND.pilotSupplierId)
      .then(setCatalog)
      .catch(() => setError('Could not load serviceable localities. Refresh the page to try again.'));
  }, [profile, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.register({
        name: name.trim(),
        mobile: mobile.trim(),
        serviceAreaId,
        address: address.trim(),
        ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
      });
      await refreshProfile();
      navigate(homePathForRole(res.user.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Delivery details" subtitle="Step 2 of 2: tell us where to deliver your 20L water jars.">
      {!firebaseUser && (
        <p className="mb-3 rounded-md border border-amber-300 bg-amber-soft px-3 py-2 text-xs text-amber-text">
          Please <Link to="/login" className="font-bold underline">log in</Link> first to save your profile.
        </p>
      )}
      {error && (
        <div role="alert" aria-live="assertive" className="mb-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="ob-name" className="block text-xs font-semibold text-ink">Full Name</label>
          <input id="ob-name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair bg-surface px-3 text-sm text-ink" />
        </div>
        <div>
          <label htmlFor="ob-mobile" className="block text-xs font-semibold text-ink">Mobile Number (for delivery calls / WhatsApp)</label>
          <input id="ob-mobile" required pattern="[6-9][0-9]{9}" placeholder="9876543210" value={mobile} onChange={(e) => setMobile(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair bg-surface px-3 text-sm font-mono tabular-nums text-ink" />
        </div>
        <div>
          <label htmlFor="ob-area" className="block text-xs font-semibold text-ink">Locality</label>
          <select id="ob-area" required value={serviceAreaId} onChange={(e) => setServiceAreaId(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair bg-surface px-3 text-sm text-ink">
            <option value="">Select locality…</option>
            {(catalog?.serviceAreas ?? []).map((a) => (
              <option key={a.id} value={a.id}>{a.locality} ({a.pincode})</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="ob-address" className="block text-xs font-semibold text-ink">House / Flat / Street Address</label>
          <input id="ob-address" required minLength={5} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House 14, Lane 2" className="tap-target mt-1 w-full rounded-md border border-border-hair bg-surface px-3 text-sm text-ink" />
        </div>
        <div>
          <label htmlFor="ob-landmark" className="block text-xs font-semibold text-ink">Nearby Landmark (optional)</label>
          <input id="ob-landmark" value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Near Tilkamanjhi Chowk" className="tap-target mt-1 w-full rounded-md border border-border-hair bg-surface px-3 text-sm text-ink" />
        </div>
        <button
          type="submit"
          disabled={busy || !firebaseUser}
          className="tap-target-lg w-full rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Complete Setup'}
        </button>
      </form>
    </AuthShell>
  );
};

export const UnauthorizedPage: React.FC = () => (
  <AuthShell title="Access denied" subtitle="Your account does not have permission to open this portal.">
    <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Return to your assigned portal or sign out to switch accounts.</span>
    </div>
    <div className="mt-4 flex gap-2">
      <Link to="/" className="tap-target flex flex-1 items-center justify-center rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark">
        Home
      </Link>
      <Link to="/login" className="tap-target flex flex-1 items-center justify-center rounded-md border border-border-hair bg-surface px-4 text-sm font-semibold text-ink hover:bg-porcelain">
        Log in
      </Link>
    </div>
  </AuthShell>
);
