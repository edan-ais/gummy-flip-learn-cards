import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({ build: z.string().uuid(), token: z.string().uuid() });

/**
 * Called by the database (never by the app) to do one study build. The caller stays connected
 * until it finishes, and a heartbeat lets the database restart a build that goes quiet.
 */
export const Route = createFileRoute("/api/study-build")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const body = Body.safeParse(await request.json().catch(() => null));
        if (!body.success) return new Response("bad request", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: taken } = await supabaseAdmin.rpc("take_study_build", { _build: body.data.build, _token: body.data.token });
        if (!taken) return new Response("nothing to do", { status: 409 });
        const { runBuild } = await import("@/lib/study-build.server");
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            const beat = setInterval(() => {
              try { controller.enqueue(encoder.encode(" ")); } catch { /* caller gone */ }
              void supabaseAdmin.from("study_builds").update({ heartbeat_at: new Date().toISOString() }).eq("id", body.data.build).then(() => undefined);
            }, 10_000);
            try { await runBuild(body.data.build); }
            finally {
              clearInterval(beat);
              try { controller.enqueue(encoder.encode("done")); controller.close(); } catch { /* caller gone */ }
            }
          },
        });
        return new Response(stream, { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
      },
    },
  },
});
