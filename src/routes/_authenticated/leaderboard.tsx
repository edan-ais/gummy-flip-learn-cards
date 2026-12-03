import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/leaderboard")({
  head: () => ({ meta: [
    { title: "Leaderboard · StudyLamb" },
    { name: "description", content: "View your StudyLamb leaderboard." },
    { property: "og:title", content: "Leaderboard · StudyLamb" },
    { property: "og:description", content: "View your StudyLamb leaderboard." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Leaderboard,
});

/** v1: locked-state podium, Duolingo style. Real rankings need friends, which come later. */
function Leaderboard() {
  return (
    <main className="page leaderboard-page">
      <div className="podium gummy-card animate-rise" aria-hidden>
        {[
          { place: 1, medal: "🥇" },
          { place: 2, medal: "🥈" },
          { place: 3, medal: "🥉" },
        ].map((p) => (
          <div key={p.place} className="podium-row">
            <span className="podium-medal">{p.medal}</span>
            <span className="podium-face" />
            <span className="podium-bar" />
          </div>
        ))}
      </div>
      <p className="leaderboard-note">
        Review cards on <strong>2 different days</strong> to start competing on Leaderboards!
      </p>
    </main>
  );
}
