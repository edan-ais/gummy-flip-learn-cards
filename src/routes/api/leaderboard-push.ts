import { createFileRoute } from "@tanstack/react-router";
import { runLeaderboardPush } from "@/lib/leaderboard-push.server";

export const Route = createFileRoute("/api/leaderboard-push")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const auth = request.headers.get("authorization") ?? "";
        const secret = process.env.LEADERBOARD_JOB_SECRET;
        if (!secret || auth !== `Bearer ${secret}`) {
          return new Response(JSON.stringify({ ok: false }), { status: 401, headers: { "content-type": "application/json" } });
        }
        const summary = await runLeaderboardPush();
        return new Response(JSON.stringify({ ok: true, ...summary }), { headers: { "content-type": "application/json" } });
      },
    },
  },
});
