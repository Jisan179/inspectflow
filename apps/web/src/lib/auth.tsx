"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api, ApiError } from "./api";
import type { User } from "./types";
import { waitForApi } from "./wake";

async function requireApi(onSlow?: () => void) {
  if (!(await waitForApi(onSlow)))
    throw new Error(
      "The server is still waking up. Wait a minute, then try again.",
    );
}

interface AuthState {
  user: User | null;
  loading: boolean;
  error: Error | null;
  login: (email: string, password: string, onSlow?: () => void) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    onSlow?: () => void,
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refreshUser = useCallback(async () => {
    setError(null);
    try {
      setUser(await api<User>("/auth/me"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setUser(null);
      else
        setError(
          err instanceof Error
            ? err
            : new Error("Unable to check your session"),
        );
    }
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setLoading(false));
  }, [refreshUser]);

  const value: AuthState = {
    user,
    loading,
    error,
    refreshUser,
    login: async (email, password, onSlow) => {
      await requireApi(onSlow);
      const result = await api<{ user: User }>("/auth/login", {
        method: "POST",
        body: { email, password },
        auth: false,
      });
      setError(null);
      setUser(result.user);
    },
    register: async (name, email, password, onSlow) => {
      await requireApi(onSlow);
      const result = await api<{ user: User }>("/auth/register", {
        method: "POST",
        body: { name, email, password },
        auth: false,
      });
      setError(null);
      setUser(result.user);
    },
    logout: async () => {
      await api("/auth/logout", { method: "POST", auth: false });
      setError(null);
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
