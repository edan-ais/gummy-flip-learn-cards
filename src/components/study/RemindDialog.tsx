import { Bell } from "lucide-react";
import { StudyDialog } from "./StudyDialog";

/**
 * The reminder opt-in as a pop-up. Shown during onboarding and once to existing
 * members who never chose. onPick(true) = REMIND ME TO STUDY, onPick(false) = NOT NOW
 * (also fired when the dialog is dismissed).
 */
export function RemindDialog({ open, minutes, onPick }: { open: boolean; minutes: number; onPick: (remind: boolean) => void }) {
  return (
    <StudyDialog open={open} onOpenChange={(o) => { if (!o) onPick(false); }} title="I'll give you a little nudge when it's time to study!" description="Gentle reminders about studying, your daily quest and exams. Only if you want them.">
      <div className="ob-notif remind-dialog-preview"><Bell size={22} /><div><b>StudyLamb</b><br />Time for today's {minutes} minutes!</div></div>
      <div className="remind-dialog-row">
        <button type="button" className="gummy-btn" data-variant="primary" onClick={() => onPick(true)}>REMIND ME TO STUDY</button>
        <button type="button" className="gummy-btn" data-variant="ghost" onClick={() => onPick(false)}>NOT NOW</button>
      </div>
    </StudyDialog>
  );
}
