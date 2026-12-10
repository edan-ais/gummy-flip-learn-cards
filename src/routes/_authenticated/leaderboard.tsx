import { createFileRoute, Link } from "@tanstack/react-router";
import { Crown, Lock, Medal, UserPlus } from "lucide-react";
import { useFriends } from "@/lib/friends";
import { Avatar } from "./profile";

export const Route = createFileRoute("/_authenticated/leaderboard")({
  head: () => ({ meta: [
    { title: "Leaderboard · StudyLamb" },
    { name: "description", content: "See who is studying most this week." },
    { property: "og:title", content: "Leaderboard · StudyLamb" },
    { property: "og:description", content: "See who is studying most this week." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Leaderboard,
});

const MEDALS = ["#E5B80B", "#9AA3B2", "#C27C45"];

function Leaderboard() {
  const { data } = useFriends();
  const unlocked = (data?.me.daysCount ?? 0) >= 2;
  const rows = data ? [{ ...data.me, you: true }, ...data.friends.map((f) => ({ ...f, you: false }))].sort((a, b) => b.week - a.week || b.streak - a.streak) : [];
  if (data && !unlocked) {
    return (
      <main className="page leaderboard-page">
        <div className="podium gummy-card animate-rise" aria-hidden>
          {MEDALS.map((c, i) => (
            <div key={i} className="podium-row"><span className="podium-medal"><Medal size={28} color={c} aria-hidden /></span><span className="podium-face" /><span className="podium-bar" /></div>
          ))}
        </div>
        <p className="leaderboard-note"><Lock size={16} aria-hidden /> Review cards on <strong>2 different days</strong> to start competing on Leaderboards!</p>
      </main>
    );
  }
  const top = rows.slice(0, 3);
  return (
    <main className="page leaderboard-page">
      <h1 className="friends-title">This week</h1>
      {top.length > 0 && (
        <div className="podium podium-real gummy-card animate-rise">
          {[top[1], top[0], top[2]].map((p, i) => {
            const place = [2, 1, 3][i];
            return p ? (
              <div key={p.id} className="podium-row" data-place={place}>
                <span className="podium-medal">{place === 1 ? <Crown size={28} color={MEDALS[0]} aria-hidden /> : <Medal size={28} color={MEDALS[place - 1]} aria-hidden />}</span>
                <Avatar name={p.name} src={p.avatar} className="podium-face podium-photo" />
                <span className="podium-name">{p.you ? "You" : p.name.split(" ")[0]}</span>
                <span className="podium-bar" data-place={place}>{p.week}</span>
              </div>
            ) : <div key={i} className="podium-row" />;
          })}
        </div>
      )}
      <ol className="rank-list">
        {rows.map((p, i) => (
          <li key={p.id} className="gummy-card rank-row" data-you={p.you}>
            <span className="rank-n">{i + 1}</span>
            <Avatar name={p.name} src={p.avatar} className="friend-avatar" />
            <strong className="rank-name">{p.you ? "You" : p.name}</strong>
            <span className="rank-score">{p.week}</span>
          </li>
        ))}
      </ol>
      {data && !data.friends.length && (
        <Link to="/friends" className="gummy-btn w-full" data-variant="primary"><UserPlus size={18} aria-hidden /> Invite friends to compete</Link>
      )}
    </main>
  );
}
