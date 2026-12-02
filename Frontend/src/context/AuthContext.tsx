import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import api from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => void;
  refreshAuth: () => Promise<void>;
  hasPermission: (permOrPerms: string | string[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('hexachem_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('hexachem_token');
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const checkAuth = async () => {
      if (!token) {
        setIsLoading(false);
        return;
      }
      try {
        const res: any = await api.get('/auth/me');
        if (res.success && res.user) {
          setUser(res.user);
          localStorage.setItem('hexachem_user', JSON.stringify(res.user));
        }
      } catch (err) {
        logout();
      } finally {
        setIsLoading(false);
      }
    };
    checkAuth();
  }, [token]);

  const login = async (email: string, password = 'Password@12345') => {
    setIsLoading(true);
    try {
      const res: any = await api.post('/auth/login', { email, password });
      if (res.success) {
        setToken(res.token);
        setUser(res.user);
        localStorage.setItem('hexachem_token', res.token);
        localStorage.setItem('hexachem_user', JSON.stringify(res.user));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('hexachem_token');
    localStorage.removeItem('hexachem_user');
  };

  const refreshAuth = async () => {
    if (!token) return;
    try {
      const res: any = await api.get('/auth/me');
      if (res.success && res.user) {
        setUser(res.user);
        localStorage.setItem('hexachem_user', JSON.stringify(res.user));
      }
    } catch {
      // ignore transient error
    }
  };

  const hasPermission = (permOrPerms: string | string[]) => {
    if (!user) return false;
    const perms = user.permissions || [];
    if (user.role === 'SUPER_ADMIN' || perms.includes('admin:full_access')) return true;
    const required = Array.isArray(permOrPerms) ? permOrPerms : [permOrPerms];
    return required.some((p) => perms.includes(p));
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout, refreshAuth, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
