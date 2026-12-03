import { Link, useLocation, useParams } from "@tanstack/react-router";
import { Layers, Brain, Headphones, PenLine, Play, Pause, ChevronLeft, Settings2, Loader2, Home, X, Flame, Banknote, GraduationCap, Gem, MoreHorizontal, Trophy, Gift, Map } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState, type ReactNode } from "react";
import { usePlayer } from "@/lib/player";
import { useSettings } from "@/lib/settings";
import { BrandLogo } from "@/components/study/BrandLogo";
import { useGems } from "@/lib/gems-client";
import { useStreak } from "@/lib/streak";

const TABS = [
  { to: "/exam/$examId", label: "Home", icon: Home },
  { to: "/exam/$examId/podcast", label: "Listen", icon: Headphones },
  { to: "/exam/$examId/cards", label: "Cards", icon: Layers },
  { to: "/exam/$examId/memorize", label: "Memorize", icon: Brain },
  { to: "/exam/$examId/practice", label: "Practice", icon: PenLine },
] as const;

export function ExamTabBar({ examId, title, script = false }: { examId: string; title?: string; script?: boolean }) {
  const { pathname } = useLocation();
  return (
    <nav className="tabbar" aria-label="Study sections">
      <Link to="/courses" className="web-only side-brand" aria-label="All classes">
        <BrandLogo compact />
        <span>StudyLamb</span>
      </Link>
      {title && (
        <div className="web-only side-exam">
          <p className="eyebrow">Studying</p>
          <p className="side-exam-title">{title}</p>
        </div>
      )}
      {TABS.filter((tab) => !script || tab.label === "Home" || tab.label === "Listen" || tab.label === "Memorize").map(({ to, label, icon: Icon }) => {
        const path = to.replace("$examId", examId);
        const active = label === "Home" ? pathname.replace(/\/$/, "") === path : pathname.startsWith(path) || (label === "Practice" && pathname.endsWith("/sample-exam"));
        return (
          <Link key={to} to={to} params={{ examId }} className="tab" data-active={active}>
            <span className="tab-icon">
              <Icon size={22} strokeWidth={active ? 2.5 : 2} />
            </span>
            <span className="tab-label">{label}</span>
          </Link>
        );
      })}
      <div className="web-only side-foot">
        <Link to="/courses" className="side-link"><ChevronLeft size={16} /> All classes</Link>
        <Link to="/settings" className="side-link"><Settings2 size={16} /> Settings</Link>
      </div>
    </nav>
  );
}

/** Laptop-only top bar for class-level pages; hidden on phones. */
export function WebTopBar() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/exam/") || pathname.startsWith("/onboarding") || pathname.startsWith("/auth") || pathname === "/") return null;
  return (
    <header className="web-only web-topbar">
      <Link to="/courses" className="side-brand"><BrandLogo compact /><span>StudyLamb</span></Link>
      <nav className="web-topnav">
        <Link to="/courses" data-active={pathname.startsWith("/courses")}>Classes</Link>
        <Link to="/subscription" data-active={pathname.startsWith("/subscription")}>Subscription</Link>
        <Link to="/settings" data-active={pathname.startsWith("/settings")}>Settings</Link>
      </nav>
    </header>
  );
}

export function MiniPlayer() {
  const p = usePlayer();
  const { pathname } = useLocation();
  const params = useParams({ strict: false }) as { examId?: string };
  if (!p.started || !p.current || pathname.endsWith("/podcast")) return null;
  return (
    <div className="mini-player" data-tabs={!!params.examId}>
      <div className="flex min-w-0 flex-1 items-center gap-3 pl-1">
        <span className="mini-art">
          <Headphones size={18} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{p.current.title}</p>
          <p className="truncate text-xs text-muted-foreground">{p.current.subtitle}</p>
        </div>
      </div>
      <Button variant="ghost" size="icon" className="gummy-icon shrink-0" onClick={p.toggle} aria-label={p.playing ? "Pause" : "Play"}>
        {p.loading ? (
          <Loader2 size={18} className="animate-spin" />
        ) : p.playing ? (
          <Pause size={18} fill="currentColor" />
        ) : (
          <Play size={18} fill="currentColor" />
        )}
      </Button>
      <Button variant="ghost" size="icon" className="gummy-icon sm shrink-0" onClick={p.close} aria-label="Close podcast player" title="Close podcast player"><X size={18} /></Button>
      <span className="mini-progress" style={{ width: `${(p.time / (p.duration || 1)) * 100}%` }} />
    </div>
  );
}

/** Daily goal bar + optional session timer (timers are off by default). */
export function ProgressChip({ today }: { today: number }) {
  const { s } = useSettings();
  const pct = Math.min(1, today / Math.max(1, s.dailyGoal));
  return (
    <div className="goal-chip" aria-label={`${today} of ${s.dailyGoal} reviews today`}>
      <svg viewBox="0 0 36 36" width="22" height="22" aria-hidden>
        <circle cx="18" cy="18" r="15" className="goal-track" />
        <circle cx="18" cy="18" r="15" className="goal-fill" strokeDasharray={`${pct * 94.2} 94.2`} />
      </svg>
      <span>
        {today}/{s.dailyGoal}
      </span>
      {s.timers && <Timer />}
    </div>
  );
}

function Timer() {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="ml-1 tabular-nums text-muted-foreground">
      · {Math.floor(t / 60)}:{String(t % 60).padStart(2, "0")}
    </span>
  );
}

/** Top bar on every signed-in screen: profile top left, streak and BrainBucks top right. */
export function AppTopBar({ name }: { name: string }) {
  const streak = useStreak();
  const { balance } = useGems();
  const initial = (name || "").trim().charAt(0).toUpperCase() || "🐑";
  return (
    <header className="app-topbar">
      <Link to="/profile" className="top-avatar" aria-label="Your profile">
        {initial}
      </Link>
      <div className="top-stats">
        <span className="top-chip" aria-label={`${streak ?? 0} day streak`}>
          <Flame size={16} className="streak-icon" aria-hidden />
          {streak ?? "…"}
        </span>
        <Link to="/subscription" className="top-chip" aria-label={`${balance ?? "…"} BrainBucks. Get more`}>
          <Banknote size={16} className="gem-icon" aria-hidden />
          {balance ?? "…"}
        </Link>
      </div>
    </header>
  );
}

const APP_TABS = [
  { to: "/courses", label: "Classes", icon: GraduationCap },
  { to: "/subscription", label: "Subscription", icon: Gem },
  { to: "/more", label: "More", icon: MoreHorizontal },
  { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { to: "/quest", label: "Quest", icon: Gift },
  { to: "/roadmap", label: "Roadmap", icon: Map },
] as const;

/** App-level bottom bar (class pages use ExamTabBar instead). */
export function AppTabBar() {
  const { pathname } = useLocation();
  return (
    <nav className="tabbar app-tabbar" aria-label="App sections">
      {APP_TABS.map(({ to, label, icon: Icon }) => {
        const active = pathname.startsWith(to);
        return (
          <Link key={to} to={to} className="tab" data-active={active}>
            <span className="tab-icon">
              <Icon size={22} strokeWidth={active ? 2.5 : 2} />
            </span>
            <span className="tab-label">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function ExamHeader({ examId, today }: { examId: string; today: number }) {
  return (
    <header className="exam-header">
      <Link to="/exam/$examId" params={{ examId }} className="gummy-icon sm" aria-label="Exam home">
        <ChevronLeft size={18} />
      </Link>
      <span className="flex-1" />
      <ProgressChip today={today} />
    </header>
  );
}

export function Page({ title, eyebrow, children, action }: { title: string; eyebrow?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <main className="page">
      <header className="page-heading mb-5 grid min-w-0 gap-3 animate-rise">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1 className="page-title">{title}</h1>
        </div>
        {action}
      </header>
      {children}
    </main>
  );
}

export function SectionPills<T extends { id: string; title: string }>({
  sections,
  value,
  onChange,
  all = true,
}: {
  sections: T[];
  value: string | null;
  onChange: (id: string | null) => void;
  all?: boolean;
}) {
  return (
    <div className="pill-row scroll-x">
      {all && (
        <button className="pill" data-active={value === null} onClick={() => onChange(null)}>
          All
        </button>
      )}
      {sections.map((s) => (
        <button key={s.id} className="pill" data-active={value === s.id} onClick={() => onChange(s.id)}>
          {(s.title.split("·")[0] ?? s.title).trim()}
        </button>
      ))}
    </div>
  );
}
