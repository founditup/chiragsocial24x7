import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

import { darkColors, lightColors, ThemeColors } from "@/src/theme";
import { storage } from "@/src/utils/storage";

export type ThemeMode = "light" | "dark";

type ThemeState = {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  setMode: (m: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeState | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("light");

  useEffect(() => {
    (async () => {
      const stored = await storage.getItem<string>("qb_theme_mode", "light");
      setModeState(stored === "dark" ? "dark" : "light");
    })();
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    storage.setItem("qb_theme_mode", m);
  }, []);

  const isDark = mode === "dark";
  const colors = isDark ? darkColors : lightColors;

  return (
    <ThemeContext.Provider value={{ mode, isDark, colors, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
