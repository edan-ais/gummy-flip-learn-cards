import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const toDate = (v: string) => {
  const [y, m, d] = v.split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : undefined;
};
const toValue = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * A date as YYYY-MM-DD. Phones and tablets keep their own date wheel; with a mouse it opens the StudyLamb calendar.
 */
export function DateField({ value, onChange, min, label, className }: {
  value: string; onChange: (v: string) => void; min?: string; label: string; className?: string;
}) {
  const [web, setWeb] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setWeb(q.matches);
    sync();
    q.addEventListener("change", sync);
    return () => q.removeEventListener("change", sync);
  }, []);

  if (!web) return <input type="date" className={className} aria-label={label} value={value} min={min} onChange={(e) => onChange(e.target.value)} />;

  const picked = toDate(value);
  const floor = min ? toDate(min) : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={cn("date-field", className)} aria-label={picked ? `${label}: ${picked.toLocaleDateString(undefined, { dateStyle: "long" })}` : label} data-empty={!picked}>
          <CalendarDays size={18} aria-hidden />
          <span>{picked ? picked.toLocaleDateString(undefined, { weekday: "short", month: "long", day: "numeric", year: "numeric" }) : "Pick a date"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="date-pop w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={picked}
          defaultMonth={picked && (!floor || picked >= floor) ? picked : floor ?? picked}
          {...(floor ? { disabled: { before: floor } } : {})}
          onSelect={(d) => { if (d) { onChange(toValue(d)); setOpen(false); } }}
          autoFocus
          className={cn("pointer-events-auto p-3")}
        />
        {picked && <button type="button" className="date-clear" onClick={() => { onChange(""); setOpen(false); }}>Clear date</button>}
      </PopoverContent>
    </Popover>
  );
}
