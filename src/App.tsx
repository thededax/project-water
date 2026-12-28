import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, homePathForRole, useAuth } from './hooks/useAuth';
import type { UserRole } from './services/api';
import { LandingPage } from './pages/public/LandingPage';
import { PoliciesPage } from './pages/public/PoliciesPage';
import {
  ForgotPasswordPage,
  LoginPage,
  OnboardingPage,
  SignupPage,
  UnauthorizedPage,
} from './pages/public/AuthPages';

const CustomerPortal = lazy(() => import('./pages/customer/CustomerPortal'));
const DeliveryPortal = lazy(() => import('./pages/delivery/DeliveryPortal'));
const SupplierPortal = lazy(() => import('./pages/supplier/SupplierPortal'));
const DemoSandboxPage = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/DemoSandboxPage'))
  : null;

function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-6 text-sm font-medium text-ink-muted">
      Loading…
    </div>
  );
}

function RequireRole({ allowed, children }: { allowed: UserRole[]; children: React.ReactNode }) {
  const { profile, loading, needsOnboarding, suspendedError, firebaseUser } = useAuth();
  if (loading) return <PageFallback />;
  if (!firebaseUser) return <Navigate to="/login" replace />;
  if (suspendedError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-porcelain p-6">
        <div className="max-w-md rounded-lg border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
          <h1 className="text-base font-bold">Account suspended</h1>
          <p className="mt-2">{suspendedError}</p>
        </div>
      </div>
    );
  }
  if (needsOnboarding || !profile) return <Navigate to="/onboarding" replace />;
  if (!allowed.includes(profile.user.role)) return <Navigate to="/unauthorized" replace />;
  return <>{children}</>;
}

function HomeRedirect() {
  const { profile, loading } = useAuth();
  if (loading) return <LandingPage />;
  if (profile) return <Navigate to={homePathForRole(profile.user.role)} replace />;
  return <LandingPage />;
}

export function App() {
  return (
    <ErrorBoundary>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<HomeRedirect />} />
              <Route path="/policies" element={<PoliciesPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/login/customer" element={<LoginPage defaultRole="customer" />} />
              <Route path="/login/supplier" element={<LoginPage defaultRole="supplier" />} />
              <Route path="/login/delivery" element={<LoginPage defaultRole="delivery" />} />
              <Route path="/login/delivery/:staffId" element={<LoginPage defaultRole="delivery" />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />

              <Route
                path="/app/*"
                element={
                  <RequireRole allowed={['CUSTOMER']}>
                    <ErrorBoundary>
                      <CustomerPortal />
                    </ErrorBoundary>
                  </RequireRole>
                }
              />

              <Route
                path="/delivery/*"
                element={
                  <RequireRole allowed={['DELIVERY_STAFF']}>
                    <ErrorBoundary>
                      <DeliveryPortal />
                    </ErrorBoundary>
                  </RequireRole>
                }
              />

              <Route
                path="/supplier/*"
                element={
                  <RequireRole allowed={['SUPPLIER_ADMIN', 'SUPER_ADMIN']}>
                    <ErrorBoundary>
                      <SupplierPortal />
                    </ErrorBoundary>
                  </RequireRole>
                }
              />

              {import.meta.env.DEV && DemoSandboxPage && (
                <Route path="/demo" element={<DemoSandboxPage />} />
              )}

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
