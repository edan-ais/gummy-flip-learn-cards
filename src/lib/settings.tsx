import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { LEVELS, levelFor, type Level } from "@/lib/levels";

export type Settings = {
  spaced: boolean;
  readAloud: boolean;
  flashcardAudio: boolean;
  soundCues: boolean;
  dyslexia: boolean;
  adhd: boolean;
  timers: boolean;
  font: "rounded" | "lexend";
  fontScale: number;
  letterSpacing: number;
  lineHeight: number;
  speechRate: number;
  dailyGoal: number;
  chunkSize: number;
};

export const DEFAULTS: Settings = {
  spaced: true,
  readAloud: true,
  flashcardAudio: false,
  soundCues: true,
  dyslexia: false,
  adhd: false,
  timers: false,
  font: "lexend",
  fontScale: 1,
  letterSpacing: 0,
  lineHeight: 1.6,
  speechRate: 1,
  dailyGoal: 20,
  chunkSize: 5,
};

type Ctx = { s: Settings; set: (p: Partial<Settings>) => void; ready: boolean; level: Level };
const SettingsCtx = createContext<Ctx>({ s: DEFAULTS, set: () => {}, ready: false, level: "college" });
export const useSettings = () => useContext(SettingsCtx);

export function applySettings(s: Settings) {
  const r = document.documentElement;
  r.style.setProperty("--font-scale", String(s.fontScale));
  r.style.setProperty("--ls", `${s.letterSpacing}em`);
  r.style.setProperty("--lh", String(s.lineHeight));
  r.dataset.font = s.dyslexia && s.font === "rounded" ? "lexend" : s.font;
  r.dataset.dyslexia = String(s.dyslexia);
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [level, setLevel] = useState<Level>("college");
  const loads = useRef(0);
  const saves = useRef<Promise<void>>(Promise.resolve());
  const queued = useRef<Settings | null>(null);

  useEffect(() => {
    const load = async (user: { id: string; user_metadata?: Record<string, unknown> } | null) => {
      const run = ++loads.current;
      const id = user?.id ?? null;
      setUid(id);
      if (!id) return setReady(true);
      const { data } = await supabase
        .from("profiles")
        .select("settings")
        .eq("id", id)
        .maybeSingle();
      // A newer load (the age is saved just after sign-up) wins over a slower older one.
      if (run !== loads.current) return;
      const mine = levelFor(user?.user_metadata?.age);
      const { dailyGoal, chunkSize } = LEVELS[mine];
      setLevel(mine);
      // Level sets the starting point; anything the student has chosen themselves stays.
      setS({
        ...DEFAULTS,
        dailyGoal,
        chunkSize,
        ...((data?.settings as Partial<Settings>) ?? {}),
        readAloud: true,
        font: "lexend",
      });
      setReady(true);
    };
    supabase.auth.getSession().then(({ data }) => load(data.session?.user ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((e, session) => {
      if (e === "SIGNED_IN" || e === "SIGNED_OUT" || e === "USER_UPDATED") load(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => applySettings(s), [s]);

  // Only the newest change waits to be saved, so quick changes (spinning a number wheel) end on the last value.
  const save = (id: string, next: Settings) => {
    const busy = queued.current !== null;
    queued.current = next;
    if (busy) return;
    saves.current = saves.current
      .then(async () => {
        const { data } = await supabase
          .from("profiles")
          .select("settings")
          .eq("id", id)
          .maybeSingle();
        const latest = queued.current ?? next;
        queued.current = null;
        await supabase
          .from("profiles")
          .upsert({ id, settings: { ...((data?.settings as object | null) ?? {}), ...latest } });
      })
      .catch(() => {
        queued.current = null;
      });
  };

  const set = (p: Partial<Settings>) => {
    setS((prev) => {
      const next = { ...prev, ...p };
      // Merge into what is stored so server-owned keys (the check-in history) are never overwritten.
      if (uid) save(uid, next);
      return next;
    });
  };
  return <SettingsCtx.Provider value={{ s, set, ready, level }}>{children}</SettingsCtx.Provider>;
}
