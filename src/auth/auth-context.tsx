import type { Session, User } from '@supabase/supabase-js';
import { errorMessage } from '../lib/error-message';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type UserRole = 'user' | 'admin';

type AuthContextValue = {
  configured: boolean;
  loading: boolean;
  user: User | null;
  session: Session | null;
  role: UserRole;
  isAdmin: boolean;
  sessionError: string | null;
  clearSessionError: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [sessionError, setSessionError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession);
    });

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setSessionError(error.message);
        setSession(data.session);
      })
      .catch((error: unknown) => {
        if (active) {
          setSessionError(errorMessage(error, 'Could not restore your session.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const user = session?.user ?? null;
    const isAdmin = Array.isArray(user?.app_metadata?.roles) && user.app_metadata.roles.includes('admin');
    return {
      configured: isSupabaseConfigured,
      loading,
      user,
      session,
      role: isAdmin ? 'admin' : 'user',
      isAdmin,
      sessionError,
      clearSessionError: () => setSessionError(null),
    };
  }, [loading, session, sessionError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
