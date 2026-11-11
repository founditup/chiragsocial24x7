import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getFoxyEvolution, type FoxyStage } from "@/src/features/progression/model";
import { useAuth } from "./AuthContext";

const STORAGE_KEY = "breakc.progression.v1";

export type ProgressionState = {
  xp: number;
  coins: number;
  checkInStreak: number;
  selfieStreak: number;
  lastCheckIn: string | null;
  lastSelfie: string | null;
  equippedAccessory: string;
  unlockedAccessories: string[];
  gameHighScores: Record<string, number>;
  lastGameRewardDates: Record<string, string>;
  completedGameRuns: string[];
  completedCrushLevels: number[];
  completedCrushDailyDates: string[];
};

type GameCompletionDetails = { level?: number; firstCompletion?: boolean; daily?: string | null };

type ProgressionContextValue = ProgressionState & {
  level: number;
  ready: boolean;
  levelProgress: number;
  foxLevel: number;
  foxStage: FoxyStage;
  earn: (xp: number, coins?: number) => void;
  completeCheckIn: () => void;
  completeSelfie: () => void;
  recordGame: (game: string, score: number, runId: string, details?: GameCompletionDetails) => { xp: number; coins: number } | null;
  equipAccessory: (accessory: string) => void;
  unlockAccessory: (accessory: string, cost: number) => boolean;
};

const initialState: ProgressionState = {
  xp: 0,
  coins: 0,
  checkInStreak: 0,
  selfieStreak: 0,
  lastCheckIn: null,
  lastSelfie: null,
  equippedAccessory: "none",
  unlockedAccessories: ["none"],
  gameHighScores: {},
  lastGameRewardDates: {},
  completedGameRuns: [],
  completedCrushLevels: [],
  completedCrushDailyDates: [],
};

const MAX_BALANCE = 1_000_000_000;
export const MAX_GAME_SCORE = 10_000_000;
export function validRunId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}
export function validDailyDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}
function bounded(value: unknown, max = MAX_BALANCE) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value))) : 0;
}
function restore(raw: string, fallback: ProgressionState): ProgressionState {
  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
  const accessories = Array.isArray(value.unlockedAccessories)
    ? value.unlockedAccessories.filter((item: unknown) => typeof item === "string" && item.length <= 80) : fallback.unlockedAccessories;
  return {
    ...fallback,
    xp: bounded(value.xp), coins: bounded(value.coins),
    checkInStreak: bounded(value.checkInStreak), selfieStreak: bounded(value.selfieStreak),
    lastCheckIn: typeof value.lastCheckIn === "string" ? value.lastCheckIn : null,
    lastSelfie: typeof value.lastSelfie === "string" ? value.lastSelfie : null,
    unlockedAccessories: Array.from(new Set(["none", ...accessories])) as string[],
    equippedAccessory: accessories.includes(value.equippedAccessory) ? value.equippedAccessory : "none",
    gameHighScores: Object.fromEntries(Object.entries(value.gameHighScores || {}).filter(([key]) => ["run", "crush"].includes(key)).map(([key, score]) => [key, bounded(score, MAX_GAME_SCORE)])),
    completedGameRuns: Array.isArray(value.completedGameRuns) ? value.completedGameRuns.filter((id: unknown) => typeof id === "string" && /^(run|crush):[a-zA-Z0-9_-]{1,128}$/.test(id)) : [],
    completedCrushLevels: Array.isArray(value.completedCrushLevels) ? Array.from(new Set(value.completedCrushLevels.filter((level: unknown) => typeof level === "number" && Number.isInteger(level) && level >= 1 && level <= 10000))) as number[] : [],
    completedCrushDailyDates: Array.isArray(value.completedCrushDailyDates) ? Array.from(new Set(value.completedCrushDailyDates.filter(validDailyDate))) as string[] : [],
  };
}

const ProgressionContext = createContext<ProgressionContextValue | null>(null);

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function ProgressionProvider({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const key = !loading && user?.id ? `${STORAGE_KEY}:${encodeURIComponent(user.id)}` : null;
  const [snapshot, setSnapshot] = useState({ key: null as string | null, state: initialState });
  const currentRef = useRef(snapshot);
  const writes = useRef(Promise.resolve());
  const ready = !!key && snapshot.key === key;
  const state = ready ? snapshot.state : initialState;

  useEffect(() => {
    let cancelled = false;
    currentRef.current = { key: null, state: initialState };
    if (!key) return;
    const fallback = initialState;
    void (async () => {
      let restored = fallback;
      try {
        await writes.current;
        const scoped = await AsyncStorage.getItem(key);
        const raw = scoped;
        if (raw) restored = restore(raw, fallback);
      } catch { /* A corrupt cache must not prevent a fresh start. */ }
      if (cancelled) return;
      const next = { key, state: restored };
      currentRef.current = next;
      setSnapshot(next);
    })();
    return () => { cancelled = true; };
  }, [key, user?.id]);

  const update = useCallback((recipe: (current: ProgressionState) => ProgressionState) => {
    if (!key || currentRef.current.key !== key) return false;
    const current = currentRef.current.state;
    const next = recipe(current);
    if (next === current) return false;
    next.xp = bounded(next.xp);
    next.coins = bounded(next.coins);
    currentRef.current = { key, state: next };
    setSnapshot(currentRef.current);
    writes.current = writes.current.then(() => AsyncStorage.setItem(key, JSON.stringify(next))).catch(() => undefined);
    return true;
  }, [key]);

  const earn = useCallback((xp: number, coins = 0) => {
    update((current) => ({ ...current, xp: current.xp + bounded(xp, 1000), coins: current.coins + bounded(coins, 1000) }));
  }, [update]);

  const completeCheckIn = useCallback(() => {
    const today = dayKey();
    update((current) => current.lastCheckIn === today ? current : {
      ...current,
      xp: current.xp + 25,
      coins: current.coins + 10,
      checkInStreak: current.checkInStreak + 1,
      lastCheckIn: today,
    });
  }, [update]);

  const completeSelfie = useCallback(() => {
    const today = dayKey();
    update((current) => current.lastSelfie === today ? current : {
      ...current,
      xp: current.xp + 20,
      coins: current.coins + 5,
      selfieStreak: current.selfieStreak + 1,
      lastSelfie: today,
    });
  }, [update]);

  const recordGame = useCallback((game: string, score: number, runId: string, details?: GameCompletionDetails) => {
    if (!["run", "crush"].includes(game) || !validRunId(runId) || !Number.isFinite(score) || score < 0 || score > MAX_GAME_SCORE) return null;
    if (game === "crush" && (!Number.isInteger(details?.level) || details!.level! < 1 || details!.level! > 10000 || typeof details?.firstCompletion !== "boolean")) return null;
    const today = dayKey();
    const daily = details?.daily ?? null;
    if (daily !== null && (game !== "crush" || !validDailyDate(daily) || daily !== today)) return null;
    let reward = { xp: 0, coins: 0 };
    const saved = update((current) => {
      const id = `${game}:${runId}`;
      if (current.completedGameRuns.includes(id)) return current;
      const level = details?.level ?? 0;
      const firstLevelCompletion = game === "crush" && daily === null && details?.firstCompletion === true && !current.completedCrushLevels.includes(level);
      // Daily entitlements are shared across modes and separate from numbered levels.
      const firstDailyCompletion = daily !== null && details?.firstCompletion === true && !current.completedCrushDailyDates.includes(daily);
      reward = game === "run" ? { xp: 30, coins: 10 }
        : firstDailyCompletion ? { xp: 250, coins: 100 }
        : firstLevelCompletion ? { xp: 100, coins: 50 } : { xp: 0, coins: 0 };
      return {
        ...current,
        xp: current.xp + reward.xp,
        coins: current.coins + reward.coins,
        completedGameRuns: [...current.completedGameRuns, id],
        completedCrushLevels: firstLevelCompletion ? [...current.completedCrushLevels, level] : current.completedCrushLevels,
        completedCrushDailyDates: firstDailyCompletion ? [...current.completedCrushDailyDates, daily!] : current.completedCrushDailyDates,
        gameHighScores: { ...current.gameHighScores, [game]: Math.max(Math.floor(score), current.gameHighScores[game] || 0) },
        lastGameRewardDates: { ...current.lastGameRewardDates, [game]: today },
      };
    });
    return saved ? reward : null;
  }, [update]);

  const equipAccessory = useCallback((equippedAccessory: string) => {
    update((current) => current.unlockedAccessories.includes(equippedAccessory) ? { ...current, equippedAccessory } : current);
  }, [update]);

  const unlockAccessory = useCallback((accessory: string, cost: number) => {
    if (!Number.isFinite(cost) || cost < 0 || !Number.isInteger(cost)) return false;
    if (state.unlockedAccessories.includes(accessory)) return true;
    if (state.coins < cost) return false;
    return update((current) => {
      if (current.unlockedAccessories.includes(accessory) || current.coins < cost) return current;
      return { ...current, coins: current.coins - cost, unlockedAccessories: [...current.unlockedAccessories, accessory] };
    });
  }, [state.coins, state.unlockedAccessories, update]);

  const value = useMemo<ProgressionContextValue>(() => {
    const level = Math.floor(state.xp / 250) + 1;
    const foxy = getFoxyEvolution(state.xp);
    return { ...state, ready, level, levelProgress: (state.xp % 250) / 250, foxLevel: foxy.level, foxStage: foxy.stage, earn, completeCheckIn, completeSelfie, recordGame, equipAccessory, unlockAccessory };
  }, [state, ready, earn, completeCheckIn, completeSelfie, recordGame, equipAccessory, unlockAccessory]);

  return <ProgressionContext.Provider value={value}>{children}</ProgressionContext.Provider>;
}

export function useProgression() {
  const value = useContext(ProgressionContext);
  if (!value) throw new Error("useProgression must be used inside ProgressionProvider");
  return value;
}
