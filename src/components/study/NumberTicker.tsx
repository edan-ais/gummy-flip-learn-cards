import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

const H = 52;

/** A number wheel: drag or scroll it sideways and the numbers spin past; the one in the middle is picked. */
export function NumberTicker({
  value,
  options,
  onChange,
  label,
}: {
  value: number;
  options: number[];
  onChange: (n: number) => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const idx = Math.max(0, options.indexOf(value));
  const [pos, setPos] = useState(idx);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const quiet = useRef(0);
  /** When the student last touched the wheel. Scrolling the page or leaving the screen must never change the number. */
  const touched = useRef(0);
  const touch = () => {
    touched.current = Date.now();
  };
  const target = useRef(idx);
  target.current = idx;
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || drag.current || Math.round(el.scrollLeft / H) === idx) return;
    quiet.current = Date.now() + 400;
    el.scrollTo({ left: idx * H, behavior: "instant" });
    setPos(idx);
  }, [idx]);
  // A mouse wheel spins the numbers instead of scrolling the page.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      touch();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  useEffect(
    () => () => {
      if (settle.current) clearTimeout(settle.current);
    },
    [],
  );

  const pick = (i: number) => {
    const next = options[Math.min(options.length - 1, Math.max(0, i))];
    if (next !== undefined && next !== value) onChange(next);
  };
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    setPos(el.scrollLeft / H);
    if (settle.current) clearTimeout(settle.current);
    if (Date.now() - touched.current > 4000) return;
    if (
      drag.current ||
      (Date.now() < quiet.current && Math.round(el.scrollLeft / H) === target.current)
    )
      return;
    settle.current = setTimeout(() => {
      if (el.isConnected && el.clientWidth > 0) pick(Math.round(el.scrollLeft / H));
    }, 140);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    drag.current = { x: e.clientX, left: ref.current.scrollLeft };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current && ref.current)
      ref.current.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
  };
  const up = () => {
    const el = ref.current;
    if (!drag.current || !el) return;
    drag.current = null;
    setDragging(false);
    const i = Math.min(options.length - 1, Math.max(0, Math.round(el.scrollLeft / H)));
    el.scrollTo({ left: i * H, behavior: "smooth" });
    pick(i);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? 1
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    if (settle.current) clearTimeout(settle.current);
    quiet.current = Date.now() + 400;
    target.current = Math.min(options.length - 1, Math.max(0, idx + step));
    pick(target.current);
  };

  return (
    <div
      ref={ref}
      className="ticker"
      data-dragging={dragging}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={options[0] ?? 0}
      aria-valuemax={options[options.length - 1] ?? 0}
      onScroll={onScroll}
      onPointerDown={(e) => {
        touch();
        down(e);
      }}
      onTouchStart={touch}
      onTouchMove={touch}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
    >
      <div className="ticker-list" aria-hidden>
        {options.map((n, i) => {
          const d = Math.max(-2, Math.min(2, i - pos));
          return (
            <span
              key={n}
              className="ticker-n"
              style={{
                transform: `rotateY(${d * -38}deg) scale(${1 - Math.abs(d) * 0.18})`,
                opacity: 1 - Math.min(1, Math.abs(d)) * 0.65,
              }}
            >
              {n}
            </span>
          );
        })}
      </div>
    </div>
  );
}
