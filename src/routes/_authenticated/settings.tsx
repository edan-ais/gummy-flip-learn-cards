import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { DeleteDialog } from "@/components/study/DeleteDialog";
import { Button } from "@/components/ui/button";
import { deleteMyAccount } from "@/lib/iap.functions";
import { ChevronLeft, ChevronRight, LifeBuoy, LogOut } from "lucide-react";
import { useSettings, type Settings } from "@/lib/settings";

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

      <h1 className="settings-title">Make StudyLamb feel right for you</h1>
      <p className="settings-lead">Just tap yes or no. You can change any answer later.</p>

      <div className="settings-qs">
        <Ask q="Do you have trouble reading small text?" yes={!!(s.fontScale > 1)} onYes={() => set({ fontScale: 1.25, letterSpacing: 0.05, lineHeight: 1.9 })} onNo={() => set({ fontScale: 1, letterSpacing: 0, lineHeight: 1.6 })} />
        <Ask q="Do letters and words sometimes get jumbled when you read?" yes={s.dyslexia} onYes={() => set({ dyslexia: true })} onNo={() => set({ dyslexia: false })} />
        <Ask q="Is it hard to stay focused for a long time?" yes={s.adhd} onYes={() => set({ adhd: true, chunkSize: 4 })} onNo={() => set({ adhd: false, chunkSize: 5 })} />
        <Ask q="Should cards you find hard come back more often?" yes={s.spaced} onYes={() => set({ spaced: true })} onNo={() => set({ spaced: false })} />
        <Ask q="Would you like to see a study timer?" yes={s.timers} onYes={() => set({ timers: true })} onNo={() => set({ timers: false })} />
        <Ask q="Would you like listening to be a bit slower?" yes={s.speechRate < 1} onYes={() => set({ speechRate: 0.85 })} onNo={() => set({ speechRate: 1 })} />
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
}

function Ask({ q, yes, onYes, onNo }: { q: string; yes: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="gummy-card settings-card ask-card">
      <p className="ask-q">{q}</p>
      <div className="ask-row">
        <button type="button" className="ask-btn" data-on={yes} aria-pressed={yes} onClick={onYes}>Yes</button>
        <button type="button" className="ask-btn" data-on={!yes} aria-pressed={!yes} onClick={onNo}>No</button>
      </div>
    </div>
  );
}
