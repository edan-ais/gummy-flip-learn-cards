import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { DeleteDialog } from "@/components/study/DeleteDialog";
import { Button } from "@/components/ui/button";
import { deleteMyAccount } from "@/lib/iap.functions";
import { ChevronLeft, ChevronRight, User, Gem, LifeBuoy, LogOut } from "lucide-react";
import { useSettings, type Settings } from "@/lib/settings";
import { syllables } from "@/lib/literacy";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings · StudyLamb" },
      { name: "description", content: "Learning supports: dyslexia, ADHD, read-aloud, spaced repetition, fonts and speed." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { s, set } = useSettings();
  const router = useRouter();
  const deleteAccount = useServerFn(deleteMyAccount);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <main className="page settings-page">
      <button className="gummy-icon mb-4" onClick={() => router.history.back()} aria-label="Back">
        <ChevronLeft />
      </button>

      <h2 className="eyebrow settings-label">Account</h2>
      <ul className="gummy-card settings-card divide-y p-0">
        <li>
          <Link to="/profile" className="settings-row">
            <User size={20} aria-hidden />
            <span className="flex-1 font-bold">Profile</span>
            <ChevronRight size={18} className="text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="/subscription" className="settings-row">
            <Gem size={20} aria-hidden />
            <span className="flex-1 font-bold">Subscription</span>
            <ChevronRight size={18} className="text-muted-foreground" aria-hidden />
          </Link>
        </li>
      </ul>

      <h2 className="eyebrow settings-label">Preferences</h2>
      <div className="gummy-card settings-card space-y-4 p-4">
        <Toggle k="spaced" label="Spaced repetition" desc="Things you know well become quick review. Things you're struggling with come back more often." />
        <Toggle k="dyslexia" label="Dyslexia support" desc="Readable font and spacing, syllable chunks, sound-letter and spelling patterns, and a guided Word lab with instant feedback." />
        <Toggle k="adhd" label="ADHD support" desc="Short chunks with breaks, answers split into bite-size bullets, chunk progress dots, and a quick focus check-in." />
        <Toggle k="timers" label="Show timers" desc="Off by default. Shows how long you've been studying." />
      </div>

      <h2 className="eyebrow settings-label">Goals</h2>
      <div className="gummy-card settings-card space-y-4 p-4">
        <Range label="Daily goal" value={s.dailyGoal} min={5} max={60} step={5} fmt={(v) => `${v} reviews`} onChange={(v) => set({ dailyGoal: v })} />
        <Range label="Chunk size (ADHD)" value={s.chunkSize} min={3} max={10} step={1} fmt={(v) => `${v} cards`} onChange={(v) => set({ chunkSize: v })} />
      </div>

      <h2 className="eyebrow settings-label">Text</h2>
      <div className="gummy-card settings-card space-y-4 p-4">
        <p className="font-bold">Lexend · easy read</p>
        <Range label="Text size" value={s.fontScale} min={0.9} max={1.5} step={0.05} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set({ fontScale: v })} />
        <Range label="Letter spacing" value={s.letterSpacing} min={0} max={0.15} step={0.01} fmt={(v) => (v ? `+${Math.round(v * 100)}` : "Normal")} onChange={(v) => set({ letterSpacing: v })} />
        <Range label="Line spacing" value={s.lineHeight} min={1.3} max={2.4} step={0.1} fmt={(v) => v.toFixed(1)} onChange={(v) => set({ lineHeight: v })} />
        <div className="preview-text">
          <p>Assimilation fits new experiences into an existing schema.</p>
          {s.dyslexia && (
            <p className="mt-2 flex flex-wrap gap-1">
              {syllables("assimilation").map((p, i) => (
                <span key={i} className="syl" data-alt={i % 2 === 1}>{p}</span>
              ))}
            </p>
          )}
        </div>
      </div>

      <h2 className="eyebrow settings-label">Audio</h2>
      <div className="gummy-card settings-card space-y-4 p-4">
        <Range label="Listening speed" value={s.speechRate} min={0.75} max={1.75} step={0.05} fmt={(v) => `${v.toFixed(2)}×`} onChange={(v) => set({ speechRate: v })} />
      </div>

      <h2 className="eyebrow settings-label">Support</h2>
      <ul className="gummy-card settings-card divide-y p-0">
        <li>
          <Link to="/support" className="settings-row">
            <LifeBuoy size={20} aria-hidden />
            <span className="flex-1 font-bold">Help Center</span>
            <ChevronRight size={18} className="text-muted-foreground" aria-hidden />
          </Link>
        </li>
      </ul>

      <div className="settings-legal">
        <Link to="/terms">Terms</Link>
        <Link to="/privacy">Privacy Policy</Link>
        <Link to="/accessibility">Accessibility</Link>
      </div>

      <button
        className="gummy-btn mt-6 w-full"
        data-variant="ghost"
        onClick={async () => {
          await supabase.auth.signOut();
          window.location.href = "/auth";
        }}
      >
        <LogOut size={18} aria-hidden /> Sign out
      </button>

      <div className="mt-8">
        <Button variant="destructive" className="gummy-btn" onClick={() => setConfirmDelete(true)}>Delete my account</Button>
        <p className="mt-2 text-sm text-muted-foreground">Permanently deletes your account, classes, study sets and BrainBucks.</p>
      </div>
      {confirmDelete && <DeleteDialog title="Delete your account?" description="This permanently deletes your account, classes, study sets and any BrainBucks left. It can't be undone."
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          try {
            await deleteAccount();
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "We couldn't delete your account just now.");
            return;
          }
          await supabase.auth.signOut();
          toast.success("Your account was deleted.");
          window.location.href = "/";
        }} />}

      <p className="mt-8 text-center text-xs font-bold text-muted-foreground">Powered by waiwiser</p>
    </main>
  );

  function Toggle({ k, label, desc }: { k: keyof Settings; label: string; desc: string }) {
    const on = Boolean(s[k]);
    return (
      <button className="setting-row" role="switch" aria-checked={on} onClick={() => set({ [k]: !on } as Partial<Settings>)}>
        <span className="min-w-0 flex-1 text-left">
          <span className="block font-extrabold">{label}</span>
          <span className="block text-sm text-muted-foreground">{desc}</span>
        </span>
        <span className="switch" data-on={on} />
      </button>
    );
  }
}

function Range(p: { label: string; value: number; min: number; max: number; step: number; fmt: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm font-extrabold">
        {p.label} <span className="text-muted-foreground">{p.fmt(p.value)}</span>
      </span>
      <input type="range" className="gummy-range mt-2 w-full" min={p.min} max={p.max} step={p.step} value={p.value} onChange={(e) => p.onChange(Number(e.target.value))} />
    </label>
  );
}
