import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { askForReminders, reminderStatus, stopReminders, type ReminderStatus } from "@/lib/reminders";
import { pendingReminderCount, scheduleTestReminder } from "@/lib/smart-reminders";
import { clearPushTokens } from "@/lib/push";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { DeleteDialog } from "@/components/study/DeleteDialog";
import { deleteMyAccount } from "@/lib/iap.functions";
import { Accessibility, ChevronLeft, FileText, LifeBuoy, LogOut, ShieldCheck, Trash2 } from "lucide-react";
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
  const [remState, setRemState] = useState<ReminderStatus>("off");
  const [remBusy, setRemBusy] = useState(false);
  const [remPending, setRemPending] = useState<number | null>(null);
  const [testBusy, setTestBusy] = useState(false);
  useEffect(() => {
    reminderStatus().then(setRemState).catch(() => undefined);
    pendingReminderCount().then((n) => { if (n !== null) setRemPending(n); }).catch(() => undefined);
  }, []);
  const reminderNotes: Record<ReminderStatus, string> = {
    on: `On. Lamby nudges you about studying, your daily quest and exams.${remPending !== null ? ` ${remPending} reminders scheduled.` : ""}`,
    off: "Off. Tap Yes for gentle study nudges.",
    denied: "Blocked by this phone. Open the Settings app, tap StudyLamb, then Notifications, allow them, and tap Yes here again.",
    unavailable: "This version of the app can't send reminders. Update StudyLamb, then tap Yes again.",
  };
  const askReminders = async () => {
    setRemBusy(true);
    try {
      const r = await askForReminders(15);
      setRemState(r);
      pendingReminderCount().then((n) => { if (n !== null) setRemPending(n); }).catch(() => undefined);
      if (r === "on") toast.success("Reminders are on. Lamby will nudge you gently.");
      else if (r === "denied") toast.error("This phone is blocking StudyLamb notifications.");
      else if (r === "unavailable") toast.error("Reminders need the latest StudyLamb app.");
    } finally {
      setRemBusy(false);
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
        <Ask q="Is it hard to stay focused for a long time?" yes={s.adhd} onYes={() => set({ adhd: true, chunkSize: 4 })} onNo={() => set({ adhd: false, chunkSize: 5 })} />
        <Ask q="Should cards you find hard come back more often?" yes={s.spaced} onYes={() => set({ spaced: true })} onNo={() => set({ spaced: false })} />
        <Ask q="Would you like to see a study timer?" yes={s.timers} onYes={() => set({ timers: true })} onNo={() => set({ timers: false })} />
        <Ask q="Would you like friendly study reminders?" yes={remState === "on"} busy={remBusy} note={reminderNotes[remState]} onYes={askReminders} onNo={async () => { await stopReminders(); await clearPushTokens(); setRemState("off"); }} />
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
