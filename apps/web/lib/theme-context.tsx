"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

export type ThemeParadigm = "synthesis";

interface AuthUser {
  email: string;
  orgCode: string;
}

interface ThemeContextType {
  paradigm: ThemeParadigm;
  user: AuthUser | null;
  login: (email: string, orgCode: string) => void;
  logout: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [paradigm] = useState<ThemeParadigm>("synthesis");
  const [user, setUser] = useState<AuthUser | null>(null);

  // Load user from localStorage on mount
  useEffect(() => {
    const savedUser = localStorage.getItem("metis_user");
    if (savedUser) {
      setUser(JSON.parse(savedUser));
    }
  }, []);

  const login = (email: string, orgCode: string) => {
    const newUser = { email, orgCode };
    setUser(newUser);
    localStorage.setItem("metis_user", JSON.stringify(newUser));
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("metis_user");
  };

  // Apply synthesis class to html element
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.add("paradigm-synthesis");
    root.setAttribute("data-paradigm", "synthesis");
  }, []);

  return (
    <ThemeContext.Provider value={{ paradigm, user, login, logout }}>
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
