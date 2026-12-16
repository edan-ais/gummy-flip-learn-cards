import { useEffect, useRef } from "react";
import { Loader2, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { speechWords } from "@/lib/flashcard-speech";

export function FlashcardAudioButton({ playing, loading = false, play }: { playing: boolean; loading?: boolean; play: () => void }) {
  return <Button type="button" variant="ghost" size="icon" className="gummy-icon sm shrink-0" aria-label={playing || loading ? "Stop flashcard audio" : "Read flashcard aloud"} onClick={(event) => { event.stopPropagation(); play(); }} onKeyDown={(event) => event.stopPropagation()}>
    {loading ? <Loader2 className="animate-spin" /> : playing ? <Square /> : <Volume2 />}
  </Button>;
}

/** Words with the one being spoken highlighted, and a ball that hops in an arc from word to word. */
export function SpokenWords({ text, current }: { text: string; current: number }) {
  const words = speechWords(text);
  const ball = useRef<HTMLSpanElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const el = ball.current;
    const word = el?.parentElement?.querySelector<HTMLElement>(`:scope > span > .spoken-word[data-i="${current}"]`);
    if (!el || !word) { last.current = null; return; }
    let x = word.offsetLeft + word.offsetWidth / 2 - 4;
    let y = word.offsetTop - 10;
    // Scrolled boxes between the word and the box the ball is placed in shift what the reader sees.
    for (let p = word.parentElement; p && p !== el.offsetParent; p = p.parentElement) { x -= p.scrollLeft; y -= p.scrollTop; }
    const from = last.current;
    last.current = { x, y };
    const to = `translate(${x}px, ${y}px)`;
    el.style.transform = to;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof el.animate !== "function") return;
    const start = from ?? { x, y };
    const peak = Math.min(start.y, y) - (from ? 12 : 8);
    el.animate(
      [
        { transform: `translate(${start.x}px, ${start.y}px)`, easing: "cubic-bezier(.2,.7,.4,1)" },
        { transform: `translate(${(start.x + x) / 2}px, ${peak}px)`, easing: "cubic-bezier(.6,0,.8,.3)" },
        { transform: to },
      ],
      { duration: from && Math.abs(y - start.y) > 4 ? 260 : 190 },
    );
  }, [current, text]);
  return <>{words.map((word, i) => <span key={`${word.start}-${word.text}`}><span className="spoken-word" data-i={i} data-current={i === current}>{word.text}</span>{i < words.length - 1 ? " " : ""}</span>)}
    <span ref={ball} className="reading-ball" aria-hidden="true" hidden={current < 0} /></>;
}
