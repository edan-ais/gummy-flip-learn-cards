import { createFileRoute, Link } from "@tanstack/react-router";
import { Crown, Lock, Medal, UserPlus } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useFriends } from "@/lib/friends";
import { getRanks } from "@/lib/friends.functions";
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

type Row = { id: string; name: string; avatar: string | null; score: number; you: boolean };
const DUMMIES: Row[] = [
  { id: "d1", name: "Maya", avatar: null, score: 58, you: false },
  { id: "d2", name: "Leo", avatar: null, score: 34, you: false },
  { id: "d3", name: "Priya", avatar: null, score: 12, you: false },
];

function Leaderboard() {
  const { data: friends } = useFriends();
  const ranks = useServerFn(getRanks);
  const everyone = useQuery({ queryKey: ["ranks"], staleTime: 30_000, queryFn: () => ranks() });
  const [tab, setTab] = useState<"all" | "friends">("all");
  const unlocked = (friends?.me.daysCount ?? 0) >= 2;
  if (!friends || !everyone.data) return <main className="page leaderboard-page" />;
  if (!unlocked) {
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
  let rows: Row[] = tab === "all"
    ? everyone.data.rows
    : [{ ...friends.me, score: friends.me.week, you: true, name: "You" }, ...friends.friends.map((f) => ({ id: f.id, name: f.name, avatar: f.avatar, score: f.week, you: false }))];
  // Never an empty page: pad with 3 practice players until real people join.
  const others = rows.filter((r) => !r.you).length;
  if (others < 3) rows = [...rows, ...DUMMIES.slice(0, 3 - others)];
  rows = [...rows].sort((a, b) => b.score - a.score);
  const top = rows.slice(0, 3);
  return (
    <main className="page leaderboard-page">
      <h1 className="friends-title">This week</h1>
      <div className="rank-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "all"} data-on={tab === "all"} onClick={() => setTab("all")}>Everyone</button>
        <button role="tab" aria-selected={tab === "friends"} data-on={tab === "friends"} onClick={() => setTab("friends")}>Friends</button>
      </div>
      <div className="podium podium-real gummy-card animate-rise">
        {[top[1], top[0], top[2]].map((p, i) => {
          const place = [2, 1, 3][i];
          return p ? (
            <div key={p.id} className="podium-row" data-place={place}>
              {place === 1 && <span className="podium-medal"><Crown size={28} color={MEDALS[0]} aria-hidden /></span>}
              <Avatar name={p.name} src={p.avatar} className={`podium-face podium-photo${place === 1 ? " podium-first" : ""}`} />
              <span className="podium-name">{p.you ? "You" : p.name.split(" ")[0]}</span>
              <span className="podium-bar" data-place={place}>{p.score}</span>
            </div>
          ) : <div key={i} className="podium-row" />;
        })}
      </div>
      <ol className="rank-list">
        {rows.map((p, i) => (
          <li key={p.id} className="gummy-card rank-row" data-you={p.you}>
            <span className="rank-n">{i + 1}</span>
            <Avatar name={p.name} src={p.avatar} className="friend-avatar" />
            <strong className="rank-name">{p.you ? "You" : p.name}</strong>
            <span className="rank-score">{p.score}</span>
          </li>
        ))}
      </ol>
      <Link to="/friends" className="gummy-btn rank-invite w-full" data-variant="primary"><UserPlus size={18} aria-hidden /> Invite friends to compete</Link>
    </main>
  );
}
