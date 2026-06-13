"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

export type ThemeParadigm = "synthesis";

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  organization_id: string;
  created_at: string;
}

interface AuthState {
  access_token: string;
  user: AuthUser;
}

interface ThemeContextType {
  paradigm: ThemeParadigm;
  user: AuthUser | null;
  accessToken: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, fullName: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = "metis_auth";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [paradigm] = useState<ThemeParadigm>("synthesis");
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);

  // Load auth state from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setAuth(JSON.parse(saved));
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    setLoading(false);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
    const response = await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Login failed" }));
      throw new Error(error.detail || "Login failed");
    }

    const data = await response.json();
    const state: AuthState = {
      access_token: data.access_token,
      user: data.user,
    };
    setAuth(state);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, []);

  const signup = useCallback(async (email: string, fullName: string, password: string) => {
    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
    const response = await fetch(`${apiBase}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, full_name: fullName, password }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Signup failed" }));
      throw new Error(error.detail || "Signup failed");
    }

    const data = await response.json();
    const state: AuthState = {
      access_token: data.access_token,
      user: data.user,
    };
    setAuth(state);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, []);

  const logout = useCallback(() => {
    setAuth(null);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  // Apply synthesis class to html element
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.add("paradigm-synthesis");
    root.setAttribute("data-paradigm", "synthesis");
  }, []);

  // Don't render children until auth state is loaded from localStorage
  if (loading) {
    return null;
  }

  return (
    <ThemeContext.Provider
      value={{
        paradigm,
        user: auth?.user ?? null,
        accessToken: auth?.access_token ?? null,
        login,
        signup,
        logout,
        isAuthenticated: !!auth?.access_token,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}

/** Get the current access token for API calls. */
export function useAccessToken(): string | null {
  return useTheme().accessToken;
}
