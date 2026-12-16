import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

const H = 34;

/** A number wheel: drag or scroll it and the numbers spin past; the one in the middle is picked. */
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
  const drag = useRef<{ y: number; top: number } | null>(null);
  const quiet = useRef(0);
  const target = useRef(idx);
  target.current = idx;
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || drag.current || Math.round(el.scrollTop / H) === idx) return;
    quiet.current = Date.now() + 400;
    el.scrollTo({ top: idx * H, behavior: "instant" });
    setPos(idx);
  }, [idx]);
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
    setPos(el.scrollTop / H);
    if (settle.current) clearTimeout(settle.current);
    if (
      drag.current ||
      (Date.now() < quiet.current && Math.round(el.scrollTop / H) === target.current)
    )
      return;
    settle.current = setTimeout(() => pick(Math.round(el.scrollTop / H)), 140);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    drag.current = { y: e.clientY, top: ref.current.scrollTop };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current && ref.current)
      ref.current.scrollTop = drag.current.top - (e.clientY - drag.current.y);
  };
  const up = () => {
    const el = ref.current;
    if (!drag.current || !el) return;
    drag.current = null;
    setDragging(false);
    const i = Math.min(options.length - 1, Math.max(0, Math.round(el.scrollTop / H)));
    el.scrollTo({ top: i * H, behavior: "smooth" });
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
      onPointerDown={down}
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
                transform: `rotateX(${d * -38}deg) scale(${1 - Math.abs(d) * 0.18})`,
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
