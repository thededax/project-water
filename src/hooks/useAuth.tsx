import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, isFirebaseConfigured, signOutUser } from '../lib/firebase';
import { api, ApiError, type MeResponse } from '../services/api';
import { countPendingForUser } from '../services/offlineQueue';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: MeResponse | null;
  loading: boolean;
  needsOnboarding: boolean;
  suspendedError: string | null;
  offlineError: string | null;
  configured: boolean;
  refreshProfile: () => Promise<MeResponse | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [suspendedError, setSuspendedError] = useState<string | null>(null);
  const [offlineError, setOfflineError] = useState<string | null>(null);

  const hydrate = useCallback(async (user: FirebaseUser | null): Promise<MeResponse | null> => {
    setSuspendedError(null);
    setOfflineError(null);
    if (!user) {
      setProfile(null);
      setNeedsOnboarding(false);
      return null;
    }
    try {
      const me = await api.getMe();
      setProfile(me);
      setNeedsOnboarding(false);
      return me;
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403 && err.code === 'USER_NOT_PROVISIONED') {
          setProfile(null);
          setNeedsOnboarding(true);
          return null;
        }
        if (err.status === 403 && err.code === 'ACCOUNT_SUSPENDED') {
          setProfile(null);
          setNeedsOnboarding(false);
          setSuspendedError(err.message);
          return null;
        }
        if (err.status === 404) {
          setProfile(null);
          setNeedsOnboarding(true);
          return null;
        }
        if (err.status === 0 || err.status >= 500) {
          setOfflineError(err.message);
          return null;
        }
      }
      setOfflineError('Unable to load your profile right now.');
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      await hydrate(user);
      setLoading(false);
    });
    return () => unsub();
  }, [hydrate]);

  const refreshProfile = useCallback(async () => {
    if (!auth?.currentUser) return null;
    return hydrate(auth.currentUser);
  }, [hydrate]);

  const logout = useCallback(async () => {
    if (profile?.user.id) {
      const pending = await countPendingForUser(profile.user.id);
      if (pending > 0 && !window.confirm(`You have ${pending} unsynced QR scan(s) on this device. Log out anyway?`)) {
        return;
      }
    }
    await signOutUser();
    setProfile(null);
    setNeedsOnboarding(false);
  }, [profile]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        needsOnboarding,
        suspendedError,
        offlineError,
        configured: isFirebaseConfigured,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function homePathForRole(role: MeResponse['user']['role'] | undefined): string {
  switch (role) {
    case 'SUPPLIER_ADMIN':
    case 'SUPER_ADMIN':
      return '/supplier';
    case 'DELIVERY_STAFF':
      return '/delivery';
    case 'CUSTOMER':
      return '/app';
    default:
      return '/login';
  }
}
