import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  clearStoredTokens,
  getStoredAccessToken,
  getStoredRefreshToken,
  setStoredTokens,
} from '../services/api';
import { authApi } from '../services/payclearApi';
import { Merchant, MerchantRole, User } from '../types';

interface AuthContextValue {
  user: User | null;
  merchant: Merchant | null;
  role: MerchantRole | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    businessName: string;
    defaultCurrency: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [role, setRole] = useState<MerchantRole | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = async () => {
    const token = getStoredAccessToken();
    if (!token) {
      setIsLoading(false);
      return;
    }
    try {
      const data = await authApi.me();
      setUser(data.user);
      setMerchant(data.merchant);
      setRole(data.role);
    } catch {
      clearStoredTokens();
      setUser(null);
      setMerchant(null);
      setRole(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshProfile();
  }, []);

  const login = async (email: string, password: string) => {
    const data = await authApi.login({ email, password });
    setStoredTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setMerchant(data.merchant);
    setRole(data.role);
  };

  const register = async (payload: {
    fullName: string;
    email: string;
    password: string;
    businessName: string;
    defaultCurrency: string;
  }) => {
    const data = await authApi.register(payload);
    setStoredTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setMerchant(data.merchant);
    setRole(data.role);
  };

  const logout = async () => {
    const refreshToken = getStoredRefreshToken();
    try {
      await authApi.logout(refreshToken);
    } catch {
      // ignore
    } finally {
      clearStoredTokens();
      setUser(null);
      setMerchant(null);
      setRole(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        merchant,
        role,
        isLoading,
        isAuthenticated: Boolean(user && merchant),
        login,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
