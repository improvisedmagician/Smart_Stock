import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User } from '../types';
import api, { authApi } from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  initializing: boolean;
  login: (token: string, user: User, refreshToken?: string) => void;
  logout: () => void;
  isAuthenticated: boolean;
  isGerente: boolean;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

function readStoredUser(): User | null {
  try {
    const savedUser = localStorage.getItem('user');
    if (!savedUser || savedUser === 'undefined') return null;
    return JSON.parse(savedUser) as User;
  } catch {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(readStoredUser);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'));
  const [initializing, setInitializing] = useState<boolean>(() => Boolean(localStorage.getItem('token')));

  const clearSession = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    delete api.defaults.headers.common['Authorization'];
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const storedToken = localStorage.getItem('token');
    if (!storedToken) {
      setInitializing(false);
      return;
    }

    authApi
      .getProfile()
      .then((res) => {
        if (cancelled) return;
        const freshUser = res.data as User;
        if (freshUser && freshUser.id) {
          localStorage.setItem('user', JSON.stringify(freshUser));
          setUser(freshUser);
          setToken(localStorage.getItem('token'));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.response?.status === 401 || err?.response?.status === 404) {
          clearSession();
        }
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  useEffect(() => {
    const handleRefreshed = (e: Event) => {
      const detail = (e as CustomEvent<{ token?: string; user?: User }>).detail;
      if (detail?.token) setToken(detail.token);
      if (detail?.user) setUser(detail.user);
    };
    window.addEventListener('auth:refreshed', handleRefreshed);
    return () => window.removeEventListener('auth:refreshed', handleRefreshed);
  }, []);

  const login = (newToken: string, newUser: User, refreshToken?: string) => {
    localStorage.setItem('token', newToken);
    if (refreshToken) {
      localStorage.setItem('refreshToken', refreshToken);
    }
    localStorage.setItem('user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    setInitializing(false);
  };

  const logout = () => {
    const accessToken = localStorage.getItem('token') || undefined;
    const refreshToken = localStorage.getItem('refreshToken') || undefined;
    clearSession();
    authApi.logout(refreshToken, accessToken).catch(() => {});
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        initializing,
        login,
        logout,
        isAuthenticated: !!token && !!user,
        isGerente: user?.role === 'GERENTE'
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
