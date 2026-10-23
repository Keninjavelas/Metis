"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

export type ThemeParadigm = "synthesis";
export type ThemeMode = "light" | "dark";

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
  theme: ThemeMode;
  toggleTheme: () => void;
  user: AuthUser | null;
  accessToken: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, fullName: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = "metis_auth";
const THEME_STORAGE_KEY = "metis_theme";
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

function applyTheme(theme: ThemeMode) {
  const root = window.document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [paradigm] = useState<ThemeParadigm>("synthesis");
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "light" || savedTheme === "dark") {
        setTheme(savedTheme);
        applyTheme(savedTheme);
      } else {
        applyTheme("dark");
      }
      const savedAuth = localStorage.getItem(AUTH_STORAGE_KEY);
      if (savedAuth) {
        setAuth(JSON.parse(savedAuth));
      }
    } catch {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    setLoading(false);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: ThemeMode = current === "dark" ? "light" : "dark";
      localStorage.setItem(THEME_STORAGE_KEY, next);
      applyTheme(next);
      return next;
    });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Login failed" }));
      throw new Error(typeof error.detail === "string" ? error.detail : "Login failed");
    }

    const data = await response.json();
    const state: AuthState = {
      access_token: data.access_token,
      user: data.user,
    };
    setAuth(state);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state));
  }, []);

  const signup = useCallback(async (email: string, fullName: string, password: string) => {
    const response = await fetch(`${API_BASE}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, full_name: fullName, password }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Signup failed" }));
      throw new Error(typeof error.detail === "string" ? error.detail : "Signup failed");
    }

    const data = await response.json();
    const state: AuthState = {
      access_token: data.access_token,
      user: data.user,
    };
    setAuth(state);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state));
  }, []);

  const logout = useCallback(() => {
    const token = auth?.access_token;
    if (token) {
      // Revoke the server-side session, but never block the local sign-out on it.
      fetch(`${API_BASE}/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    setAuth(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }, [auth?.access_token]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.add("paradigm-synthesis");
    root.setAttribute("data-paradigm", "synthesis");
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  return (
    <ThemeContext.Provider
      value={{
        paradigm,
        theme,
        toggleTheme,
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
