import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as Linking from "expo-linking";
import { DEFAULT_COUNTRY, countryByName } from "@/src/domain/country";
import { signInWithFirebaseGoogle } from "@/src/lib/firebase-google";
import { supabase } from "@/src/lib/supabase";

export type User = {
  id: string;
  email: string | null;
  username: string;
  display_name: string;
  is_guest: boolean;
  avatar: string | null;
  bio: string;
  country: string;
  country_code: string;
  currency_code: string;
  age: number | null;
  gender: string;
  quit_types: string[];
  daily_count: number;
  cost_per_day: number;
  years_addicted: number;
  reasons: string[];
  quit_date: string | null;
  streak_start: string | null;
  onboarded: boolean;
  xp: number;
  cravings_defeated: number;
  relapse_count?: number;
  created_at?: string;
  updated_at?: string;
};

type AuthState = {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  register: (email: string, password: string, username: string, displayName: string) => Promise<{ emailConfirmationRequired: boolean }>;
  resendConfirmation: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (u: User) => void;
};

const AuthContext = createContext<AuthState | null>(null);

const emailConfirmationRedirect = () => Linking.createURL("/oauth-callback");

function normalizeProfile(profile: Partial<User> & Pick<User, "id"> & { avatar_path?: string | null }): User {
  const inferred = countryByName(profile.country);
  return {
    id: profile.id,
    email: profile.email ?? null,
    username: profile.username || `user_${profile.id.slice(-8)}`,
    display_name: profile.display_name || "Breaksy User",
    is_guest: profile.is_guest ?? false,
    avatar: profile.avatar ?? profile.avatar_path ?? null,
    bio: profile.bio || "",
    country: profile.country || inferred.name || DEFAULT_COUNTRY.name,
    country_code: profile.country_code || inferred.countryCode,
    currency_code: profile.currency_code || inferred.currencyCode,
    age: profile.age ?? null,
    gender: profile.gender || "",
    quit_types: profile.quit_types || [],
    daily_count: profile.daily_count || 0,
    cost_per_day: profile.cost_per_day || 0,
    years_addicted: profile.years_addicted || 0,
    reasons: profile.reasons || [],
    quit_date: profile.quit_date ?? null,
    streak_start: profile.streak_start ?? null,
    onboarded: profile.onboarded ?? false,
    xp: profile.xp || 0,
    cravings_defeated: profile.cravings_defeated || 0,
    created_at: profile.created_at,
    updated_at: profile.updated_at,
  };
}

async function fetchProfile(accessToken: string): Promise<User> {
  const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !authData.user) throw authError || new Error("Your session could not be verified.");

  const userId = authData.user.id;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data: profile, error: profileError } = await supabase
      .from("qb_profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) throw new Error("We could not load your Breaksy profile. Please try again.");
    if (profile) {
      return normalizeProfile({
        ...profile,
        email: authData.user.email ?? null,
      });
    }

    // Older auth accounts can predate the profile trigger. Repair them
    // idempotently using a UUID-derived username that cannot collide in normal use.
    const displayName = String(authData.user.user_metadata?.display_name || "Breaksy User").trim().slice(0, 40) || "Breaksy User";
    const { data: created, error: createError } = await supabase
      .from("qb_profiles")
      .insert({
        id: userId,
        username: `user_${userId.replace(/-/g, "").slice(0, 12)}`,
        display_name: displayName,
      })
      .select("*")
      .maybeSingle();

    if (created) {
      return normalizeProfile({
        ...created,
        email: authData.user.email ?? null,
      });
    }

    // A concurrent trigger/request may have inserted the row after our read.
    if (createError?.code !== "23505" || attempt === 3) {
      throw new Error("We could not finish setting up your Breaksy profile. Please try again.");
    }
    await new Promise((resolve) => setTimeout(resolve, 75 * (attempt + 1)));
  }
  throw new Error("Your profile could not be created.");
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const sessionRevision = useRef(0);

  useEffect(() => {
    let active = true;
    const applySession = async (accessToken: string | null) => {
      const revision = ++sessionRevision.current;
      if (!active) return;
      setTokenState(accessToken);
      if (!accessToken) {
        setUserState(null);
        setLoading(false);
        return;
      }
      try {
        const profile = await fetchProfile(accessToken);
        if (active && revision === sessionRevision.current) setUserState(profile);
      } catch {
        // Token refreshes and brief network failures must not eject an already
        // authenticated user from the app. Explicit login still surfaces errors.
      } finally {
        if (active && revision === sessionRevision.current) setLoading(false);
      }
    };
    void supabase.auth.getSession().then(({ data }) => applySession(data.session?.access_token ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      // Supabase dispatches auth events while its client lock is held. Defer any
      // follow-up auth/database work so sign-in can finish releasing that lock.
      setTimeout(() => void applySession(session?.access_token ?? null), 0);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.session) throw new Error("Login did not return a valid session.");
    setTokenState(data.session.access_token);
    setUserState(await fetchProfile(data.session.access_token));
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const idToken = await signInWithFirebaseGoogle();
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: idToken,
    });
    if (error) throw error;
    if (!data.session) throw new Error("Google sign in did not return a valid session.");
    setTokenState(data.session.access_token);
    setUserState(await fetchProfile(data.session.access_token));
  }, []);

  const register = useCallback(async (email: string, password: string, username: string, displayName: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { username, display_name: displayName },
        emailRedirectTo: emailConfirmationRedirect(),
      },
    });
    if (error) throw error;
    if (!data.user) throw new Error("Account creation did not return a user.");
    if (!data.session) return { emailConfirmationRequired: true };
    setTokenState(data.session.access_token);
    setUserState(await fetchProfile(data.session.access_token));
    return { emailConfirmationRequired: false };
  }, []);

  const resendConfirmation = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: emailConfirmationRedirect() },
    });
    if (error) throw error;
  }, []);

  const logout = useCallback(async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
    setTokenState(null);
    setUserState(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    const accessToken = data.session?.access_token;
    if (!accessToken) {
      setTokenState(null);
      setUserState(null);
      return;
    }
    setTokenState(accessToken);
    setUserState(await fetchProfile(accessToken));
  }, []);

  const setUser = useCallback((next: User) => {
    setUserState(normalizeProfile(next));
  }, []);

  return <AuthContext.Provider value={{ user, token, loading, login, signInWithGoogle, register, resendConfirmation, logout, refreshUser, setUser }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
