import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { askForReminders, reminderStatus, stopReminders, type ReminderStatus } from "@/lib/reminders";
import { scheduleTestReminder } from "@/lib/smart-reminders";
import { clearPushTokens } from "@/lib/push";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { DeleteDialog } from "@/components/study/DeleteDialog";
import { deleteMyAccount } from "@/lib/iap.functions";
import { Accessibility, ChevronLeft, FileText, LifeBuoy, LogOut, ShieldCheck, Trash2 } from "lucide-react";
import { useSettings, type Settings } from "@/lib/settings";
import { LEVELS } from "@/lib/levels";

export const Route = createFileRoute("/_authenticated/settings")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Settings · StudyLamb" }, { property: "og:title", content: "Settings · StudyLamb" }, { property: "og:description", content: "Learning supports: dyslexia, ADHD, read-aloud, spaced repetition, fonts and speed." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
      { name: "description", content: "Learning supports: dyslexia, ADHD, read-aloud, spaced repetition, fonts and speed." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { s, set, level } = useSettings();
  const router = useRouter();
  const deleteAccount = useServerFn(deleteMyAccount);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [remState, setRemState] = useState<ReminderStatus>("off");
  const remBusy = useRef(false);
  const [testBusy, setTestBusy] = useState(false);
  useEffect(() => {
    reminderStatus().then(setRemState).catch(() => undefined);
  }, []);
  // The buttons are never locked: a slow phone must not make the card feel frozen. A second tap while one is running is ignored.
  const askReminders = async () => {
    if (remBusy.current) return;
    remBusy.current = true;
    setRemState("on");
    try {
      const r = await askForReminders(15);
      setRemState(r);
      if (r === "on") toast.success("Reminders are on.");
      else if (r === "denied") toast("Notifications are turned off for StudyLamb in this phone's settings.");
      else toast("Reminders need the latest StudyLamb app.");
    } catch {
      setRemState("off");
    } finally {
      remBusy.current = false;
    }
  };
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
        <Ask q="Is it hard to stay focused for a long time?" yes={s.adhd} onYes={() => set({ adhd: true, chunkSize: Math.min(4, LEVELS[level].chunkSize) })} onNo={() => set({ adhd: false, chunkSize: LEVELS[level].chunkSize })} />
        <Ask q="Should cards you find hard come back more often?" yes={s.spaced} onYes={() => set({ spaced: true })} onNo={() => set({ spaced: false })} />
        <Ask q="Would you like gentle sound effects?" yes={s.soundCues} onYes={() => set({ soundCues: true })} onNo={() => set({ soundCues: false })} note="For opening StudyLamb and celebrating progress. This does not change read-aloud or podcasts." />
        <Ask q="Would you like to see a study timer?" yes={s.timers} onYes={() => set({ timers: true })} onNo={() => set({ timers: false })} />
        <Ask q="Would you like friendly study reminders?" yes={remState === "on"} onYes={askReminders} onNo={() => { setRemState("off"); void stopReminders().catch(() => undefined); void clearPushTokens().catch(() => undefined); }} />
        {remState === "on" && (
          <button
            type="button"
            className="gummy-btn settings-wide"
            data-variant="ghost"
            disabled={testBusy}
            onClick={async () => {
              setTestBusy(true);
              try {
                const ok = await scheduleTestReminder();
                if (ok) toast.success("Test reminder set. Close the app now: it pops up in about a minute.");
                else toast.error("Couldn't schedule the test. Check that notifications are allowed for StudyLamb.");
              } finally {
                setTestBusy(false);
              }
            }}
          >
            Send a test reminder in 1 minute
          </button>
        )}
        <Ask q="Would you like listening to be a bit slower?" yes={s.speechRate < 1} onYes={() => set({ speechRate: 0.85 })} onNo={() => set({ speechRate: 1 })} />
      </div>

      <nav className="settings-tiles" aria-label="Help and legal">
        <Link to="/support" className="settings-tile"><LifeBuoy size={24} aria-hidden /><span>Help</span></Link>
        <Link to="/terms" className="settings-tile"><FileText size={24} aria-hidden /><span>Terms</span></Link>
        <Link to="/privacy" className="settings-tile"><ShieldCheck size={24} aria-hidden /><span>Privacy</span></Link>
        <Link to="/accessibility" className="settings-tile"><Accessibility size={24} aria-hidden /><span>Access</span></Link>
      </nav>

      <button
        className="gummy-btn settings-wide mt-4"
        data-variant="ghost"
        onClick={async () => {
          await clearPushTokens();
          await supabase.auth.signOut();
          window.location.href = "/auth";
        }}
      >
        <LogOut size={18} aria-hidden /> Sign out
      </button>
      <button className="gummy-btn settings-wide settings-delete mt-3" onClick={() => setConfirmDelete(true)}>
        <Trash2 size={18} aria-hidden /> Delete account
      </button>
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

    </main>
  );
}

function Ask({ q, yes, onYes, onNo, note, busy }: { q: string; yes: boolean; onYes: () => void; onNo: () => void; note?: string; busy?: boolean }) {
  return (
    <div className="gummy-card settings-card ask-card">
      <p className="ask-q">{q}</p>
      <div className="ask-row">
        <button type="button" className="ask-btn" data-on={yes} aria-pressed={yes} disabled={busy} onClick={onYes}>Yes</button>
        <button type="button" className="ask-btn" data-on={!yes} aria-pressed={!yes} disabled={busy} onClick={onNo}>No</button>
      </div>
      {note && <p className="ask-note">{note}</p>}
    </div>
  );
}
