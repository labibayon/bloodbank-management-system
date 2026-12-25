import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  googleProvider,
  testConnection,
} from '../lib/firebase';
import {
  checkIsAdminRecord,
  ensureUserProfile,
} from '../services/bloodBankService';
import type { UserProfile } from '../types/bloodBank';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isBootstrapAdmin: boolean;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isBootstrapAdmin, setIsBootstrapAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfileAndRole = useCallback(async (firebaseUser: User) => {
    const bootstrap =
      Boolean(firebaseUser.emailVerified) &&
      firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
    setIsBootstrapAdmin(bootstrap);

    try {
      const [userProf, hasAdminDoc] = await Promise.all([
        ensureUserProfile({
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || 'সদস্য',
          email: firebaseUser.email || '',
          isBootstrapAdmin: bootstrap,
        }),
        bootstrap ? Promise.resolve(true) : checkIsAdminRecord(firebaseUser.uid),
      ]);
      setProfile(userProf);
      setIsAdmin(bootstrap || hasAdminDoc);
    } catch (err) {
      console.error('Failed loading user profile:', err);
      setIsAdmin(bootstrap);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        await loadProfileAndRole(firebaseUser);
      } else {
        setProfile(null);
        setIsAdmin(false);
        setIsBootstrapAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadProfileAndRole]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('লগইন করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const logOut = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadProfileAndRole(auth.currentUser);
    }
  }, [loadProfileAndRole]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        isBootstrapAdmin,
        authReady,
        authLoading,
        authError,
        signInWithGoogle,
        logOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
