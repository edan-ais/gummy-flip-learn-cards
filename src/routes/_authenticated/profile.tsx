import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Settings2, Flame, Banknote, GraduationCap, UserPlus, Lock, CircleCheck, Layers, Medal, Star, Target } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useGems } from "@/lib/gems-client";
import { useStreak, useTodayReviews } from "@/lib/streak";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = Route.useRouteContext();
  const streak = useStreak();
  const today = useTodayReviews();
  const { balance } = useGems();
  const stats = useQuery({
    queryKey: ["profile-stats"],
    queryFn: async () => {
      const [reviews, classes] = await Promise.all([
        supabase.from("study_events").select("id", { count: "exact", head: true }).eq("kind", "review"),
        supabase.from("courses").select("id", { count: "exact", head: true }).eq("is_sample", false),
      ]);
      return { reviews: reviews.count ?? 0, classes: classes.count ?? 0 };
    },
  });
  const name = String(user.user_metadata?.name ?? "").trim() || "StudyLamb friend";
  const initial = name.charAt(0).toUpperCase();
  const handle = (user.email ?? "").split("@")[0];
  const joined = user.created_at ? new Date(user.created_at).getFullYear() : new Date().getFullYear();
  return (
    <main className="page profile-page">
      <div className="profile-toprow">
        <span />
        <Link to="/settings" className="gummy-icon" aria-label="Settings">
          <Settings2 size={18} />
        </Link>
      </div>

      <section className="profile-hero animate-rise">
        <div className="profile-avatar" aria-hidden>{initial}</div>
        <p className="profile-name">{name}</p>
        <p className="profile-sub">@{handle} · joined {joined}</p>
      </section>

      <div className="profile-counts">
        <span><GraduationCap size={16} aria-hidden /> {stats.data?.classes ?? "…"} classes</span>
        <span><UserPlus size={16} aria-hidden /> 0 friends</span>
      </div>

      <section className="gummy-card profile-section">
        <h2 className="eyebrow">Overview</h2>
        <div className="profile-grid">
          <div className="profile-stat"><Flame size={18} className="streak-icon" aria-hidden /><p><strong>{streak ?? "…"}</strong> day streak</p></div>
          <div className="profile-stat"><Banknote size={18} className="gem-icon" aria-hidden /><p><strong>{balance ?? "…"}</strong> BrainBucks</p></div>
          <div className="profile-stat"><CircleCheck size={18} className="profile-icon" aria-hidden /><p><strong>{today}</strong> reviews today</p></div>
          <div className="profile-stat"><Layers size={18} className="profile-icon" aria-hidden /><p><strong>{stats.data?.reviews ?? "…"}</strong> all-time reviews</p></div>
        </div>
      </section>

      <section className="gummy-card profile-section">
        <h2 className="eyebrow">Friend streaks</h2>
        <div className="friend-row">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="friend-add" aria-hidden>+</span>
          ))}
        </div>
        <p className="profile-note">Friends are coming soon. Study together and keep streaks alive.</p>
      </section>

      <section className="gummy-card profile-section">
        <h2 className="eyebrow">Achievements</h2>
        <div className="badge-row">
          {[Medal, Flame, Star, Target].map((Badge, i) => (
            <span key={i} className="badge-locked" aria-label="Locked achievement">
              <span className="badge-face"><Badge size={26} aria-hidden /></span>
              <Lock size={14} aria-hidden />
            </span>
          ))}
        </div>
        <p className="profile-note">Keep studying to unlock achievements.</p>
      </section>
    </main>
  );
}
