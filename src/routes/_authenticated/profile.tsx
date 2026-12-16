import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, Settings2, Flame, Banknote, GraduationCap, ImagePlus, Pencil, Trophy, UserPlus, Medal, Star, Target, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useGems } from "@/lib/gems-client";
import { useStreak } from "@/lib/streak";
import { photoToAvatar, saveMyProfile, useMyProfile } from "@/lib/profile";
import { StudyDialog } from "@/components/study/StudyDialog";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/profile")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Your profile · StudyLamb" },
    { name: "description", content: "Manage your StudyLamb profile and see your study progress." },
    { property: "og:title", content: "Your profile · StudyLamb" },
    { property: "og:description", content: "Manage your StudyLamb profile and see your study progress." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = Route.useRouteContext();
  const router = useRouter();
  const streak = useStreak();
  const { balance } = useGems();
  const { profile, refresh } = useMyProfile();
  const stats = useQuery({
    queryKey: ["profile-stats"],
    queryFn: async () => {
      const classes = await supabase.from("courses").select("id", { count: "exact", head: true }).eq("is_sample", false);
      return { classes: classes.count ?? 0 };
    },
  });
  const [editing, setEditing] = useState(false);
  const name = profile?.name || String(user.user_metadata?.name ?? "").trim() || "StudyLamb friend";
  const handle = (user.email ?? "").split("@")[0];
  return (
    <main className="page profile-page">
      <div className="profile-toprow">
        <button className="gummy-icon" onClick={() => router.history.back()} aria-label="Back"><ChevronLeft /></button>
      </div>

      <section className="profile-hero animate-rise">
        <button type="button" className="profile-avatar-btn" onClick={() => setEditing(true)} aria-label="Edit your name and photo">
          <Avatar name={name} src={profile?.avatar ?? null} className="profile-avatar" />
          <span className="profile-avatar-edit" aria-hidden><Pencil size={16} /></span>
        </button>
        <button type="button" className="profile-name-btn" onClick={() => setEditing(true)}>{name}</button>
        <p className="profile-sub">@{handle}</p>
      </section>

      <div className="profile-chips">
        <span><Flame size={18} className="streak-icon" aria-hidden /> {streak ?? "…"}</span>
        <span><Banknote size={18} className="gem-icon" aria-hidden /> {balance ?? "…"}</span>
        <span><GraduationCap size={18} className="profile-icon" aria-hidden /> {stats.data?.classes ?? "…"}</span>
      </div>

      <nav className="profile-tiles" aria-label="Your stuff">
        <Link to="/friends" className="profile-tile"><UserPlus size={28} aria-hidden /><span>Friends</span></Link>
        <Link to="/leaderboard" className="profile-tile"><Trophy size={28} aria-hidden /><span>Ranks</span></Link>
        <Link to="/streak" className="profile-tile"><Flame size={28} aria-hidden /><span>Streak</span></Link>
        <Link to="/settings" className="profile-tile"><Settings2 size={28} aria-hidden /><span>Settings</span></Link>
      </nav>

      <section className="gummy-card profile-section">
        <h2 className="eyebrow">Badges</h2>
        <div className="badge-row">
          {[Medal, Flame, Star, Target].map((Badge, i) => (
            <span key={i} className="badge-locked" aria-label="Locked badge">
              <span className="badge-face"><Badge size={26} aria-hidden /></span>
              <Lock size={14} aria-hidden />
            </span>
          ))}
        </div>
      </section>

      {editing && <EditProfile name={name} avatar={profile?.avatar ?? null} onClose={() => setEditing(false)} onSaved={() => { refresh(); setEditing(false); }} />}
    </main>
  );
}

export function Avatar({ name, src, className }: { name: string; src: string | null; className: string }) {
  return src
    ? <img src={src} alt="" className={className} draggable={false} />
    : <img src="/lamby/avatar.webp" alt="" className={className} draggable={false} />;
}

function EditProfile({ name, avatar, onClose, onSaved }: { name: string; avatar: string | null; onClose: () => void; onSaved: () => void }) {
  const [n, setN] = useState(name === "StudyLamb friend" ? "" : name);
  const [pic, setPic] = useState<string | null>(avatar);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const pick = async (f?: File) => {
    if (!f) return;
    try { setPic(await photoToAvatar(f)); } catch { toast.error("That photo couldn't be opened. Try another one."); }
  };
  const save = async () => {
    setBusy(true);
    try {
      await saveMyProfile({ name: n, avatar: pic === avatar ? null : pic ?? "" });
      toast.success("Saved");
      onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save. Please try again."); }
    finally { setBusy(false); }
  };
  return (
    <StudyDialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }} title="Your profile" description="Change your name or photo." mascot={false}>
      <div className="edit-profile">
        <button type="button" className="profile-avatar-btn" onClick={() => file.current?.click()} aria-label="Choose a photo">
          <Avatar name={n || name} src={pic} className="profile-avatar" />
          <span className="profile-avatar-edit" aria-hidden><ImagePlus size={16} /></span>
        </button>
        <input ref={file} type="file" accept=".jpg,.jpeg,.png,.webp,.heic,.heif" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        {pic && <button type="button" className="lamby-reset" onClick={() => setPic(null)}>Remove photo</button>}
        <label className="edit-profile-field">
          <span className="eyebrow">Name</span>
          <input className="edit-profile-input" value={n} maxLength={40} onChange={(e) => setN(e.target.value)} autoComplete="name" />
        </label>
        <Button className="gummy-btn w-full" data-variant="primary" onClick={save} disabled={busy || !n.trim()}>Save</Button>
      </div>
    </StudyDialog>
  );
}
