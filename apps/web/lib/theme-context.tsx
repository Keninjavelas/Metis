"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { fetchClient, warmupApi } from "./api/client";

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
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "light" || savedTheme === "dark") {
        setTheme(savedTheme);
        applyTheme(savedTheme);
      } else {
        applyTheme("light");
      }
      const savedAuth = localStorage.getItem(AUTH_STORAGE_KEY);
      if (savedAuth) {
        setAuth(JSON.parse(savedAuth));
      }
    } catch {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    setLoading(false);
    // Start the free-tier API boot while the visitor reads the page, so the
    // first sign-in or demo click does not have to wait for a cold start.
    void warmupApi();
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
    const data = await fetchClient("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });

    const state: AuthState = {
      access_token: data.access_token,
      user: data.user,
    };
    setAuth(state);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state));
  }, []);

  const signup = useCallback(async (email: string, fullName: string, password: string) => {
    const data = await fetchClient("/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, full_name: fullName, password }),
    });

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
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-foreground font-display text-lg leading-none text-background">
            M
          </span>
          <span className="font-display text-2xl leading-none tracking-[-0.03em] text-foreground">Metis</span>
        </div>
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-secondary">
          Opening your workspace
        </p>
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
