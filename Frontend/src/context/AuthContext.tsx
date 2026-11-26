import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import api from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => void;
  switchRoleDemo: (role: string) => Promise<void>;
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

  // Demo helper to easily switch between test users for reviewers
  const switchRoleDemo = async (targetRole: string) => {
    const roleCredentials: Record<string, { email: string; pass: string }> = {
      SALES_EMPLOYEE: { email: 'emp.a@hexachem.com', pass: 'EmployeeA@12345' },
      SALES_OPERATIONS: { email: 'salesops@hexachem.com', pass: 'SalesOps@12345' },
      FINANCE: { email: 'finance@hexachem.com', pass: 'Finance@12345' },
      LOGISTICS: { email: 'logistics@hexachem.com', pass: 'Logistics@12345' },
      SUPER_ADMIN: { email: 'admin@hexachem.com', pass: 'Admin@12345' },
    };

    const cred = roleCredentials[targetRole] || roleCredentials['SALES_EMPLOYEE'];
    await login(cred.email, cred.pass);
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout, switchRoleDemo }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
