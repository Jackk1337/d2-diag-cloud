import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_UNITS, type UnitPrefs } from "./units";

export type Theme = "dark" | "light" | "system";

interface Settings {
  theme: Theme;
  setTheme: (t: Theme) => void;
  resolvedTheme: "dark" | "light";
  units: UnitPrefs;
  setUnits: (u: UnitPrefs) => void;
}

const KEY = "d2-settings";
const Ctx = createContext<Settings | null>(null);

function load(): { theme: Theme; units: UnitPrefs } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return { theme: p.theme ?? "dark", units: { ...DEFAULT_UNITS, ...(p.units ?? {}) } };
    }
  } catch {
    /* ignore */
  }
  return { theme: "dark", units: DEFAULT_UNITS };
}

function systemDark(): boolean {
  return typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(load, []);
  const [theme, setTheme] = useState<Theme>(initial.theme);
  const [units, setUnits] = useState<UnitPrefs>(initial.units);
  const [sysDark, setSysDark] = useState(systemDark());

  useEffect(() => {
    if (typeof matchMedia === "undefined") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const h = () => setSysDark(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);

  const resolvedTheme: "dark" | "light" = theme === "system" ? (sysDark ? "dark" : "light") : theme;

  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle("dark", resolvedTheme === "dark");
    el.classList.toggle("light", resolvedTheme === "light");
    el.setAttribute("data-theme", resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ theme, units }));
  }, [theme, units]);

  return (
    <Ctx.Provider value={{ theme, setTheme, resolvedTheme, units, setUnits }}>{children}</Ctx.Provider>
  );
}

export function useSettings(): Settings {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSettings must be used within SettingsProvider");
  return v;
}
