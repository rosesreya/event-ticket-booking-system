
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { AuthContext } from './AuthContext';
import type { AuthContextValue } from './AuthContext';

import type { LoginInput, RegisterInput, User } from '../types/user';

import {
  getCurrentUser,
  loginUser,
  registerUser,
} from '../services/authService';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  const [loading, setLoading] = useState(
    () => Boolean(localStorage.getItem('accessToken')),
  );

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('accessToken');

    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
    } catch {
      localStorage.removeItem('accessToken');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');

    if (!token) {
      return;
    }

    getCurrentUser()
      .then((currentUser) => {
        setUser(currentUser);
      })
      .catch(() => {
        localStorage.removeItem('accessToken');
        setUser(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const login = async (data: LoginInput): Promise<void> => {
    const result = await loginUser(data);

    localStorage.setItem('accessToken', result.accessToken);
    setUser(result.user);
  };

  const register = async (data: RegisterInput): Promise<User> => {
    return registerUser(data);
  };

  const logout = (): void => {
    localStorage.removeItem('accessToken');
    setUser(null);
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated: user !== null,
      isAdmin: user?.role === 'ADMIN',
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, loading, refreshUser],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
