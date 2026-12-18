import { Capacitor, registerPlugin } from "@capacitor/core";
import { useEffect, useRef } from "react";
import { useSettings } from "./settings";
import { answerCue, shouldOfferOpener, type SoundCue } from "./sound-cue-policy";

const pluginName = "StudyLambSounds";
const NativeSounds = registerPlugin<{ play(options: { cue: SoundCue }): Promise<void>; stop(): Promise<void> }>(pluginName);
let enabled = false; // Stay silent until the current Settings have loaded.
let native = false;
let ios = false;
let nativeVisible = false;
let player: HTMLAudioElement | undefined;
let opened = false;
let lastPlay = -Infinity;

type IosSoundMessage = { action: "play"; cue: SoundCue } | { action: "stop" };
function sendIosSound(message: IosSoundMessage) {
  const wk = window as Window & { webkit?: { messageHandlers?: { studyLambSoundAfterPaint?: { postMessage(value: IosSoundMessage): void } } } };
  const handler = wk.webkit?.messageHandlers?.studyLambSoundAfterPaint;
  if (!handler) return false; // Older iOS shells have no safe after-paint handler.
  try { handler.postMessage(message); return true; } catch { return false; }
}

function stopSoundCue() {
  player?.pause();
  if (ios) { sendIosSound({ action: "stop" }); return; }
  if (native && Capacitor.isPluginAvailable(pluginName)) void NativeSounds.stop().catch(() => undefined);
}

export function playSoundCue(cue: SoundCue) {
  if (!enabled || typeof document === "undefined" || document.hidden) return;
  // Feedback is optional; don't compete with a playing podcast or another media element.
  if (Array.from(document.querySelectorAll<HTMLMediaElement>("audio,video")).some((el) => el !== player && !el.paused && !el.muted && el.volume > 0)) return;
  if (cue === "correct" && performance.now() - lastPlay < 200) return;
  lastPlay = performance.now();
  if (ios) {
    if (nativeVisible) sendIosSound({ action: "play", cue });
    return;
  }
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
    ios = native && Capacitor.getPlatform() === "ios";
    nativeVisible = false;
    const wasEnabled = enabled;
    enabled = ready && s.soundCues;
    if (!enabled) { if (wasEnabled) stopSoundCue(); return; }
    let frame = 0;
    let settle = 0;
    let paintDeadline = performance.now() + 12_000;
    const eligibleRoute = shouldOfferOpener(pathname) || (ios && pathname === "/");
    const playOpener = () => {
      if (!opened && !document.hidden && (!ios || nativeVisible)) { opened = true; playSoundCue("opener"); }
    };
    const afterIosPaint = () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      if (document.hidden) return;
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (document.hidden) return;
          const main = Array.from(document.querySelectorAll("main")).some(el => el.getClientRects().length > 0);
          if (document.documentElement.classList.contains("sl-auth-check") || !main) {
            if (performance.now() < paintDeadline) settle = window.setTimeout(afterIosPaint, 120);
            return;
          }
          nativeVisible = true;
          if (eligibleRoute) playOpener();
        });
      });
    };
    const hidden = () => {
      if (document.hidden) { nativeVisible = false; clearTimeout(settle); stopSoundCue(); }
      else if (ios) { paintDeadline = performance.now() + 12_000; afterIosPaint(); }
    };
    document.addEventListener("visibilitychange", hidden);
    const onGesture = (event: Event) => {
      if (event.isTrusted && !(event instanceof KeyboardEvent && (event.repeat || ["Tab", "Shift", "Control", "Alt", "Meta", "Escape"].includes(event.key)))) playOpener();
    };
    if (ios) afterIosPaint();
    else if (eligibleRoute && !opened) {
      if (native) {
        playOpener();
        document.addEventListener("visibilitychange", playOpener);
      } else {
        document.addEventListener("click", onGesture, true);
        document.addEventListener("keydown", onGesture, true);
      }
    }
    return () => {
      clearTimeout(settle);
      cancelAnimationFrame(frame);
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
