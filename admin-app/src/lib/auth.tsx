import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { backendApiUrl, isSupabaseConfigured, supabase } from './supabase';
import { isAuthorizedAdminRole } from './rbac';
import type { AdminUserProfile, AnyPlatformRole } from '../types/admin';

const ADMIN_TOKEN_KEY = 'pure_krishi_admin_api_token_v2';
const ADMIN_PROFILE_CACHE_KEY = 'pure_krishi_admin_profile_v2';
const THEME_STORAGE_KEY = 'pure_krishi_admin_theme';

export type ThemeMode = 'light' | 'dark';

export interface AdminAuthContextValue {
  user: AdminUserProfile | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authMode: 'supabase' | 'backend' | 'unconfigured';
  authError: string | null;
  clearAuthError: () => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  signIn: (email: string, password: string) => Promise<AdminUserProfile>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

async function fetchActiveAdminProfile(
  userId: string,
): Promise<{ profile: AdminUserProfile | null; errorMessage?: string }> {
  if (!supabase) return { profile: null, errorMessage: 'Supabase client is not initialized.' };
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, name, phone, avatar_url, organization, location, role, status, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    return { profile: null, errorMessage: error.message };
  }
  if (!data) {
    return { profile: null };
  }

  return {
    profile: {
      id: String(data.id),
      email: String(data.email),
      name: String(data.name || 'Admin User'),
      phone: data.phone ? String(data.phone) : undefined,
      avatarUrl: data.avatar_url ? String(data.avatar_url) : undefined,
      organization: data.organization ? String(data.organization) : undefined,
      location: data.location ? String(data.location) : undefined,
      role: data.role as AnyPlatformRole,
      status: (data.status as AdminUserProfile['status']) || 'active',
      createdAt: String(data.created_at),
      updatedAt: data.updated_at ? String(data.updated_at) : undefined,
    },
  };
}

function formatMissingProfileError(email: string | undefined, userId: string): string {
  const accountLabel = email ? `${email} (Auth UID: ${userId})` : `Auth UID: ${userId}`;
  return `Access denied: No matching profile found in public.profiles for ${accountLabel}. Contact a Super Administrator to provision this account via admin_provision_staff_profile (or bootstrap_first_super_admin for initial setup).`;
}

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AdminUserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const isSigningInRef = useRef(false);
  const [accessToken, setAccessToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ADMIN_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(isSupabaseConfigured || backendApiUrl));
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const clearSessionState = useCallback(() => {
    setUser(null);
    setAccessToken(null);
    try {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      sessionStorage.removeItem(ADMIN_PROFILE_CACHE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const commitSession = useCallback((profile: AdminUserProfile, token: string | null) => {
    setAuthError(null);
    setUser(profile);
    setAccessToken(token);
    try {
      if (token) sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      sessionStorage.setItem(ADMIN_PROFILE_CACHE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, []);

  const validateSessionProfile = useCallback(
    async (
      userId: string,
      email: string | undefined,
    ): Promise<{ profile: AdminUserProfile | null; denialReason: string | null }> => {
      const { profile, errorMessage } = await fetchActiveAdminProfile(userId);
      if (errorMessage) {
        return {
          profile: null,
          denialReason: `Unable to verify administrator profile from database: ${errorMessage}`,
        };
      }
      if (!profile) {
        return {
          profile: null,
          denialReason: formatMissingProfileError(email, userId),
        };
      }
      if (profile.status !== 'active') {
        return {
          profile: null,
          denialReason: `Access denied: Account status is "${profile.status}". Contact a Super Administrator.`,
        };
      }
      if (!isAuthorizedAdminRole(profile.role)) {
        return {
          profile: null,
          denialReason: `Access denied: Role "${profile.role}" is not authorized for the Pure Krishi Admin application.`,
        };
      }
      return { profile, denialReason: null };
    },
    [],
  );

  const verifyCurrentSession = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData.session;
      if (session?.user) {
        // Always verify authoritative role & status against database profiles (never user_metadata)
        const { profile, denialReason } = await validateSessionProfile(
          session.user.id,
          session.user.email,
        );
        if (profile) {
          commitSession(profile, session.access_token);
          return;
        }
        await supabase.auth.signOut();
        clearSessionState();
        if (denialReason) setAuthError(denialReason);
        return;
      }
    }

    if (backendApiUrl) {
      const existingToken = (() => {
        try {
          return sessionStorage.getItem(ADMIN_TOKEN_KEY);
        } catch {
          return null;
        }
      })();
      if (existingToken) {
        try {
          const res = await fetch(`${backendApiUrl}/api/v1/auth/me`, {
            headers: { Authorization: `Bearer ${existingToken}` },
          });
          if (res.ok) {
            const me = (await res.json()) as AdminUserProfile;
            if (me.status === 'active' && isAuthorizedAdminRole(me.role)) {
              commitSession(me, existingToken);
              return;
            }
          }
        } catch {
          // invalid or unreachable token
        }
        clearSessionState();
      }
    }
  }, [clearSessionState, commitSession]);

  useEffect(() => {
    let mounted = true;
    verifyCurrentSession().finally(() => {
      if (mounted) setIsLoading(false);
    });

    const sb = supabase;
    if (!isSupabaseConfigured || !sb) {
      return () => {
        mounted = false;
      };
    }

    const { data: authListener } = sb.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        clearSessionState();
        return;
      }
      // Avoid racing with signIn()'s explicit verification & detailed error handling,
      // and defer DB calls outside the Supabase auth callback to avoid lock deadlocks.
      if (isSigningInRef.current) return;
      setTimeout(() => {
        if (!mounted || isSigningInRef.current) return;
        void validateSessionProfile(session.user.id, session.user.email).then(
          async ({ profile, denialReason }) => {
            if (!mounted || isSigningInRef.current) return;
            if (profile) {
              commitSession(profile, session.access_token);
            } else {
              await sb.auth.signOut();
              clearSessionState();
              if (denialReason) setAuthError(denialReason);
            }
          },
        );
      }, 0);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [clearSessionState, commitSession, validateSessionProfile, verifyCurrentSession]);

  const signIn = async (email: string, password: string): Promise<AdminUserProfile> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Administrator email and password are required.');
    }

    setAuthError(null);

    if (isSupabaseConfigured && supabase) {
      isSigningInRef.current = true;
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error || !data.user || !data.session) {
          throw new Error(error?.message || 'Invalid administrator credentials.');
        }

        const { profile, denialReason } = await validateSessionProfile(
          data.user.id,
          data.user.email || cleanEmail,
        );
        if (!profile) {
          await supabase.auth.signOut();
          clearSessionState();
          const msg = denialReason || formatMissingProfileError(cleanEmail, data.user.id);
          setAuthError(msg);
          throw new Error(msg);
        }

        commitSession(profile, data.session.access_token);

        await supabase
          .from('audit_logs')
          .insert({
            user_id: profile.id,
            actor_name: profile.name,
            actor_role: profile.role,
            action: 'ADMIN_SESSION_SIGN_IN',
            entity_type: 'profiles',
            entity_id: profile.id,
            new_values: { email: profile.email, role: profile.role },
          })
          .then(() => undefined, () => undefined);

        return profile;
      } finally {
        isSigningInRef.current = false;
      }
    }

    if (backendApiUrl) {
      const res = await fetch(`${backendApiUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      if (!res.ok) {
        const msg = await res.text().catch(() => 'Invalid credentials');
        throw new Error(msg || 'Authentication failed');
      }
      const data = await res.json();
      const role = data.user?.role as AnyPlatformRole;
      if (!isAuthorizedAdminRole(role)) {
        throw new Error(`Access denied: Role "${role}" is not permitted in the Admin application.`);
      }
      const profile: AdminUserProfile = {
        id: data.user.id,
        email: data.user.email,
        name: data.user.name || cleanEmail.split('@')[0],
        role,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      commitSession(profile, data.access_token);
      return profile;
    }

    throw new Error(
      'Admin authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (or VITE_API_URL).',
    );
  };

  const refreshProfile = async () => {
    await verifyCurrentSession();
  };

  const signOut = async () => {
    if (supabase && user) {
      await supabase
        .from('audit_logs')
        .insert({
          user_id: user.id,
          actor_name: user.name,
          actor_role: user.role,
          action: 'ADMIN_SESSION_SIGN_OUT',
          entity_type: 'profiles',
          entity_id: user.id,
        })
        .then(() => undefined, () => undefined);
      await supabase.auth.signOut();
    }
    setAuthError(null);
    clearSessionState();
  };

  const authMode: AdminAuthContextValue['authMode'] = isSupabaseConfigured
    ? 'supabase'
    : backendApiUrl
    ? 'backend'
    : 'unconfigured';

  return (
    <AdminAuthContext.Provider
      value={{
        user,
        accessToken,
        isAuthenticated: Boolean(user),
        isLoading,
        authMode,
        authError,
        clearAuthError,
        theme,
        toggleTheme,
        signIn,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
