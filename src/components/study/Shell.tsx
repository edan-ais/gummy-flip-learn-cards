import { Link, useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { SyllabusUpload } from "@/components/study/SyllabusUpload";
import { Layers, Brain, Headphones, PenLine, Play, Pause, Loader2, Home, X, Star, Banknote, GraduationCap, Gem, Plus, ScrollText, Trophy, Gift, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState, type ReactNode } from "react";
import { usePlayer } from "@/lib/player";
import { useSettings } from "@/lib/settings";
import { useMyProfile } from "@/lib/profile";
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
    <nav className="tabbar study-tabbar" aria-label="Study sections">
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
      <Link to="/courses" className="tab" data-active={false}>
        <span className="tab-icon"><GraduationCap size={22} /></span>
        <span className="tab-label">Classes</span>
      </Link>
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
    </nav>
  );
}

/** Laptop-only top bar for class-level pages; hidden on phones. */
export function WebTopBar() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/exam/") || pathname.startsWith("/onboarding") || pathname.startsWith("/auth") || pathname === "/download" || pathname === "/") return null;
  return (
    <header className="web-only web-topbar">
      <Link to="/courses" className="side-brand"><BrandLogo compact /><span>StudyLamb</span></Link>
      <nav className="web-topnav">
        <Link to="/courses" data-active={pathname.startsWith("/courses")}>Classes</Link>
        <Link to="/subscription" data-active={pathname.startsWith("/subscription")}>Subscription</Link>
      </nav>
    </header>
  );
}

export function MiniPlayer() {
  const p = usePlayer();
  const { pathname } = useLocation();
  const params = useParams({ strict: false }) as { examId?: string };
  if (!p.started || !p.current || pathname.endsWith("/podcast")) return null;

  const close = () => {
    p.close();
    // The Close button is about to disappear. Keep the user in the current section.
    const currentTab = document.querySelector<HTMLAnchorElement>(
      ".study-tabbar .tab[data-active='true'], .app-tabbar .tab[data-active='true']",
    );
    if (currentTab) {
      currentTab.focus({ preventScroll: true });
    } else {
      const main = document.querySelector<HTMLElement>(".app-frame main");
      if (main) {
        if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
        main.focus({ preventScroll: true });
      }
    }
  };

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
      <Button variant="ghost" size="icon" className="gummy-icon sm shrink-0" onClick={close} aria-label="Close podcast player" title="Close podcast player"><X size={18} /></Button>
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
export function AppTopBar({ name, today }: { name: string; today?: number }) {
  const streak = useStreak();
  const { balance } = useGems();
  const { profile } = useMyProfile();
  const avatar = profile?.avatar ?? null;
  const initial = (profile?.name || name || "").trim().charAt(0).toUpperCase() || "S";
  return (
    <header className="app-topbar">
      <Link to="/profile" className="top-avatar" aria-label="Your profile">
        <img src={avatar ?? "/lamby/avatar.webp"} alt="" draggable={false} />
      </Link>
      <div className="top-stats">
        <Link to="/streak" className="top-chip" aria-label={`${streak ?? 0} day streak. See your streak`}>
          <Star size={16} className="streak-star" aria-hidden fill="currentColor" />
          {streak ?? "…"}
        </Link>
        {today !== undefined && <ProgressChip today={today} />}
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
  { to: "/add", label: "Add", icon: Plus },
  { to: "/quest", label: "My Plan", icon: Gift },
  { to: "/leaderboard", label: "Ranks", icon: Trophy },
  { to: "/subscription", label: "Store", icon: Gem },
] as const;

/** Add button in the bottom bar: new class, new script, final review, upload a syllabus. */
function AddTab() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const ask = (kind: "class" | "final") => {
    if (pathname.startsWith("/courses")) window.dispatchEvent(new CustomEvent("studylamb:add", { detail: kind }));
    else { try { sessionStorage.setItem("studylamb.add", kind); } catch { /* ignore */ } nav({ to: "/courses" }); }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="tab" data-active={false} aria-label="Add">
          <span className="tab-icon"><Plus size={22} /></span>
          <span className="tab-label">Add</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="center">
        <DropdownMenuItem onSelect={() => ask("class")}><Plus /> New class</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => nav({ to: "/scripts/new" })}><ScrollText /> New script</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => ask("final")}><GraduationCap /> Final review</DropdownMenuItem>
        <div className="px-2 py-1"><SyllabusUpload onDone={() => qc.invalidateQueries({ queryKey: ["courses"] })} compact /></div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** App-level bottom bar (class pages use ExamTabBar instead). */
export function AppTabBar() {
  const { pathname } = useLocation();
  return (
    <nav className="tabbar app-tabbar" aria-label="App sections">
      <Link to="/courses" className="web-only side-brand" aria-label="StudyLamb home">
        <BrandLogo compact /><span>StudyLamb</span>
      </Link>
      {APP_TABS.map(({ to, label, icon: Icon }) => {
        if (label === "Add") return <AddTab key="add" />;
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
