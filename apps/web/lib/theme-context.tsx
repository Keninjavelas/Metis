"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { fetchClient, warmupApi } from "./api/client";

export type ThemeParadigm = "synthesis";

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  organization_id: string;
  created_at: string;
  is_platform_admin?: boolean;
}

interface AuthState {
  access_token: string;
  user: AuthUser;
}

interface ThemeContextType {
  paradigm: ThemeParadigm;
  user: AuthUser | null;
  accessToken: string | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, fullName: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = "metis_auth";
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [paradigm] = useState<ThemeParadigm>("synthesis");
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let hasSession = false;
    try {
      const savedAuth = localStorage.getItem(AUTH_STORAGE_KEY);
      if (savedAuth) {
        setAuth(JSON.parse(savedAuth));
        hasSession = true;
      }
    } catch {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    setLoading(false);
    // A signed-in tab issues authenticated requests straight away, so the
    // health probe is only useful for visitors who have not signed in yet.
    if (!hasSession) void warmupApi();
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

  // A stored session is a cache, not the truth: older blobs predate
  // is_platform_admin, and the allowlist can change without the user signing out.
  useEffect(() => {
    if (!auth?.access_token) return;
    let stale = false;
    fetchClient("/auth/me")
      .then((fresh: AuthUser) => {
        if (stale || !fresh?.id) return;
        setAuth((current) => {
          if (!current) return current;
          const next = { ...current, user: fresh };
          localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next));
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [auth?.access_token]);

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

  return (
    <ThemeContext.Provider
      value={{
        paradigm,
        user: auth?.user ?? null,
        accessToken: auth?.access_token ?? null,
        authLoading: loading,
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
