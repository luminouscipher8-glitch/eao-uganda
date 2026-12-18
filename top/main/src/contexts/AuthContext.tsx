import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase, supabaseConfigurationError } from '../lib/supabaseClient.ts';

// User interface definition
interface User {
  id: string;
  email: string;
  role?: string;
  user_metadata?: {
    name?: string;
    role?: string;
  };
}

export type RoleSource = {
  app_metadata?: { role?: string | null } & Record<string, unknown> | null;
  user_metadata?: { role?: string | null } & Record<string, unknown> | null;
  role?: string | null;
};

export function getEffectiveRole(user?: RoleSource | null): 'admin' | 'authenticated' | null {
  const trustedRole = user?.app_metadata?.role;
  const normalizedRole = typeof trustedRole === 'string' ? trustedRole.trim().toLowerCase() : '';

  if (normalizedRole === 'admin') {
    return 'admin';
  }

  if (normalizedRole === 'authenticated') {
    return 'authenticated';
  }

  return null;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  configurationError: string | null;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [configurationError, setConfigurationError] = useState<string | null>(supabaseConfigurationError);

  // Only trust server-issued role claims; user_metadata is not an authorization boundary.
  const isAdmin = getEffectiveRole(user) === 'admin';

  // Initialize auth state
  useEffect(() => {
    const initializeAuth = async () => {
      if (!supabase) {
        console.error(supabaseConfigurationError);
        setConfigurationError(supabaseConfigurationError);
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (session?.user) {
          const effectiveRole = getEffectiveRole(session.user as RoleSource);
          const userData: User = {
            id: session.user.id,
            email: session.user.email || '',
            role: effectiveRole ?? undefined,
            user_metadata: session.user.user_metadata
          };
          setUser(userData);
        }
      } catch (error) {
        console.error('Error initializing auth:', error);
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();

    // Listen for auth changes
    if (supabase) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(
        async (_event, session) => {
          if (session?.user) {
            const effectiveRole = getEffectiveRole(session.user as RoleSource);
            const userData: User = {
              id: session.user.id,
              email: session.user.email || '',
              role: effectiveRole ?? undefined,
              user_metadata: session.user.user_metadata
            };
            setUser(userData);
          } else {
            setUser(null);
          }
          setLoading(false);
        }
      );

      return () => subscription.unsubscribe();
    }
  }, []);

  // Login function
  const login = async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    if (!supabase) {
      return { success: false, error: supabaseConfigurationError ?? 'Supabase authentication is unavailable.' };
    }

    try {
      setLoading(true);
      
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      if (getEffectiveRole(data.user as RoleSource) !== 'admin') {
        await supabase.auth.signOut();
        return { success: false, error: 'Access denied. Admin privileges required.' };
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: 'An unexpected error occurred' };
    } finally {
      setLoading(false);
    }
  };

  // Logout function
  const logout = async (): Promise<void> => {
    if (!supabase) return;
    
    try {
      await supabase.auth.signOut();
      setUser(null);
    } catch (error) {
      console.error('Error during logout:', error);
    }
  };

  // Refresh session
  const refreshSession = async (): Promise<void> => {
    if (!supabase) return;
    
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error) {
        console.error('Error refreshing session:', error);
        await logout();
      } else if (data.session?.user) {
        const effectiveRole = getEffectiveRole(data.session.user as RoleSource);
        const userData: User = {
          id: data.session.user.id,
          email: data.session.user.email || '',
          role: effectiveRole ?? undefined,
          user_metadata: data.session.user.user_metadata
        };
        setUser(userData);
      }
    } catch (error) {
      console.error('Error refreshing session:', error);
      await logout();
    }
  };

  const value: AuthContextType = {
    user,
    loading,
    configurationError,
    login,
    logout,
    refreshSession,
    isAdmin,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
