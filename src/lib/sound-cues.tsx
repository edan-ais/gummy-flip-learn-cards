import { Capacitor, registerPlugin } from "@capacitor/core";
import { useEffect, useRef } from "react";
import { useSettings } from "./settings";
import { answerCue, shouldOfferOpener, type SoundCue } from "./sound-cue-policy";

const pluginName = "StudyLambSounds";
const NativeSounds = registerPlugin<{ play(options: { cue: SoundCue }): Promise<void>; stop(): Promise<void> }>(pluginName);
let enabled = false; // Stay silent until the current Settings have loaded.
let native = false;
let player: HTMLAudioElement | undefined;
let opened = false;
let lastPlay = -Infinity;

function stopSoundCue() {
  player?.pause();
  if (native && Capacitor.isPluginAvailable(pluginName)) void NativeSounds.stop().catch(() => undefined);
}

export function playSoundCue(cue: SoundCue) {
  if (!enabled || typeof document === "undefined" || document.hidden) return;
  // Feedback is optional; don't compete with a playing podcast or another media element.
  if (Array.from(document.querySelectorAll<HTMLMediaElement>("audio,video")).some((el) => el !== player && !el.paused && !el.muted && el.volume > 0)) return;
  if (cue === "correct" && performance.now() - lastPlay < 200) return;
  lastPlay = performance.now();
  if (native) {
    // Older store builds have no silent-mode-aware bridge. Never bypass it with WebView media.
    if (Capacitor.isPluginAvailable(pluginName)) void NativeSounds.play({ cue }).catch(() => undefined);
    return;
  }
  try {
    player?.pause();
    player ??= new Audio();
    player.src = `/sounds/${cue}.mp3`;
    // Browsers may decline autoplay, especially for feedback after an async action. No retries.
    void player.play().catch(() => undefined);
  } catch { /* Sound must never interrupt studying. */ }
}

export function StudySoundController({ pathname }: { pathname: string }) {
  const { s, ready } = useSettings();
  useEffect(() => {
    native = Capacitor.isNativePlatform();
    // Build 16's iOS bridge is temporarily isolated from web boot, including the initial settings pass.
    if (native && Capacitor.getPlatform() === "ios") { enabled = false; return; }
    const wasEnabled = enabled;
    enabled = ready && s.soundCues;
    if (!enabled) { if (wasEnabled) stopSoundCue(); return; }
    const hidden = () => { if (document.hidden) stopSoundCue(); };
    document.addEventListener("visibilitychange", hidden);
    const playOpener = () => {
      if (!opened && !document.hidden) { opened = true; playSoundCue("opener"); }
    };
    const onGesture = (event: Event) => {
      if (event.isTrusted && !(event instanceof KeyboardEvent && (event.repeat || ["Tab", "Shift", "Control", "Alt", "Meta", "Escape"].includes(event.key)))) playOpener();
    };
    if (shouldOfferOpener(pathname) && !opened) {
      if (native) {
        playOpener();
        document.addEventListener("visibilitychange", playOpener);
      } else {
        document.addEventListener("click", onGesture, true);
        document.addEventListener("keydown", onGesture, true);
      }
    }
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      document.removeEventListener("visibilitychange", playOpener);
      document.removeEventListener("click", onGesture, true);
      document.removeEventListener("keydown", onGesture, true);
    };
  }, [pathname, ready, s.soundCues]);
  return null;
}

/** Local to a study run: misses reset it, and no score or reward rules change. */
export function useAnswerSound() {
  const consecutive = useRef(0);
  return {
    reset: () => { consecutive.current = 0; },
    mark: (correct: boolean, quiet = false) => {
      const next = answerCue(consecutive.current, correct);
      consecutive.current = next.run;
      if (next.cue && !quiet) playSoundCue(next.cue);
    },
  };
}
