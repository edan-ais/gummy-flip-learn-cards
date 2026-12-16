import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { speak } from "./study.functions";
import { useGems, useSpendGuard, actionError } from "./gems-client";

const blocked = (e: unknown) => (e as { name?: string })?.name === "NotAllowedError";
const BLOCKED_MSG = "Your browser paused the audio. Tap the speaker to play it.";

export function speechWords(text: string) {
  return Array.from(text.matchAll(/\S+/g), (match) => ({ text: match[0], start: match.index ?? 0 }));
}

export function wordAtOffset(text: string, offset: number) {
  const words = speechWords(text);
  return words.findIndex((word, i) => offset >= word.start && offset < (words[i + 1]?.start ?? text.length + 1));
}

const clips = new Map<string, { urls: string[]; texts: string[] }>();

/** Rough speaking time of one word: syllables carry most of it, and punctuation adds the narrator's pause. */
function spokenWeight(word: string) {
  const core = word.replace(/[^\p{L}\p{N}]/gu, "");
  if (!core) return 4; // "..." and dashes are a breath, not a word
  const digits = core.match(/\d/g)?.length ?? 0;
  const letters = core.replace(/\d/g, "");
  const acronym = letters.length > 1 && letters.length <= 5 && letters === letters.toUpperCase() && /[A-Z]/.test(letters);
  const syllables = digits * 2 + (acronym ? letters.length : letters.match(/[aeiouy]+/gi)?.length ?? (letters ? 1 : 0));
  const pause = /[.!?]["”’')\]]*$/.test(word) ? 5 : /[,;:]["”’')\]]*$/.test(word) ? 2.5 : 0;
  return 1.2 + Math.max(1, syllables) * 2 + letters.length * 0.3 + pause;
}
// Clips open and close with a short silence.
const LEAD = 0.03;
const TAIL = 0.04;

export function playbackWord(text: string, time: number, duration: number) {
  const words = speechWords(text);
  if (!words.length || !Number.isFinite(duration) || duration <= 0) return -1;
  const weights = words.map((w) => spokenWeight(w.text));
  const through = (time / duration - LEAD) / (1 - LEAD - TAIL);
  const target = Math.min(0.999999, Math.max(0, through)) * weights.reduce((sum, n) => sum + n, 0);
  let total = 0;
  return weights.findIndex((weight) => { total += weight; return total > target; });
}

/** How far through a clip (0 to 1) a word starts; the reverse of `playbackWord`. */
export function wordFraction(text: string, index: number) {
  const weights = speechWords(text).map((w) => spokenWeight(w.text));
  const total = weights.reduce((sum, n) => sum + n, 0);
  if (!total) return 0;
  const before = weights.slice(0, Math.max(0, index)).reduce((sum, n) => sum + n, 0);
  return LEAD + ((before + 0.05) / total) * (1 - LEAD - TAIL);
}

/** Shared podcast-narrator audio; highlighting estimates word position from playback time. */
export function useFlashcardSpeech(text: string, enabled: boolean, rate: number, autoKey?: string) {
  const fn = useServerFn(speak);
  const { confirmSpend, dialog } = useSpendGuard();
  const { refresh } = useGems();
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [word, setWord] = useState(-1);
  const [error, setError] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const token = useRef(0);
  const tick = useRef<number | undefined>(undefined);
  const stop = useCallback(() => {
    token.current++;
    window.clearInterval(tick.current);
    audio.current?.pause();
    audio.current = null;
    setPlaying(false);
    setLoading(false);
    setWord(-1);
  }, []);

  useEffect(() => {
    stop();
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    return () => { stop(); document.removeEventListener("visibilitychange", hide); };
  }, [text, enabled, autoKey, stop]);

  useEffect(() => { if (audio.current) audio.current.playbackRate = rate; }, [rate]);

  const start = async () => {
    if (!enabled || !text.trim()) return;
    stop();
    const my = token.current;
    setLoading(true);
    setError("");
    try {
      let clip = clips.get(text);
      if (!clip) {
        const quote = await fn({ data: { text, quoteOnly: true } });
        if (my !== token.current) return;
        if (quote.cost > 0 && !(await confirmSpend(quote.cost))) { if (my === token.current) stop(); return; }
        if (my !== token.current) return;
        clip = await Promise.race([
          fn({ data: { text } }),
          new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("Reading aloud took too long. Any BrainBucks used were returned. Try again.")), 120_000)),
        ]);
        clips.set(text, clip);
        refresh();
      }
      if (my !== token.current) return;
      const first = clip.urls[0];
      if (!first) throw new Error("No audio available for this card.");
      const a = new Audio(first);
      audio.current = a;
      a.playbackRate = rate;
      let part = 0;
      let offset = 0;
      a.onplaying = () => { if (my === token.current) { setLoading(false); setPlaying(true); setWord(offset); } };
      const track = () => {
        if (my === token.current && !a.paused) setWord(offset + playbackWord(clip.texts[part] ?? text, a.currentTime, a.duration));
      };
      a.ontimeupdate = track;
      // The browser reports time only a few times a second; check more often so no word is skipped.
      tick.current = window.setInterval(track, 60);
      a.onended = () => {
        if (my !== token.current) return;
        offset += speechWords(clip.texts[part] ?? "").length;
        part++;
        const next = clip.urls[part];
        if (!next) return stop();
        a.src = next;
        a.playbackRate = rate;
        a.play().catch(fail);
      };
      const fail = (e: unknown) => {
        if (my !== token.current) return;
        stop();
        if (blocked(e)) { setError(BLOCKED_MSG); toast(BLOCKED_MSG); return; }
        setError("Audio couldn't start. Tap the speaker to try again.");
        actionError(e, "Could not read this aloud.");
      };
      a.onerror = () => fail(new Error("Audio couldn't load. Try again."));
      // A stalled load must not leave the speaker spinning forever.
      const stalled = window.setTimeout(() => { if (my === token.current && !a.currentTime) fail(new Error("Audio took too long to load.")); }, 20_000);
      a.addEventListener("playing", () => window.clearTimeout(stalled), { once: true });
      a.addEventListener("ended", () => window.clearTimeout(stalled), { once: true });
      await a.play();
    } catch (e) {
      if (my !== token.current) return;
      stop();
      if (blocked(e)) { setError(BLOCKED_MSG); toast(BLOCKED_MSG); return; }
      setError("Audio couldn't start. Tap the speaker to try again.");
      actionError(e, "Could not read this aloud.");
    }
  };
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    if (enabled && autoKey !== undefined) void startRef.current();
    return stop;
  }, [text, enabled, autoKey, stop]);
  return { playing, loading, word, error, play: () => playing || loading ? stop() : void start(), stop, dialog };
}