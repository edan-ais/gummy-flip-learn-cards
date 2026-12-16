import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/study/BrandLogo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

type Search = { token_hash?: string; type?: string };

export const Route = createFileRoute("/auth_/confirm")({
  staticData: { sitemap: false },
  // Some email apps leave "&amp;" in the link, which turns "type" into "amp;type": accept both.
  validateSearch: (s: Record<string, unknown>): Search => {
    const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
    const token_hash = text(s["token_hash"]);
    const type = text(s["type"]) || text(s["amp;type"]);
    return { ...(token_hash ? { token_hash } : {}), ...(type ? { type } : {}) };
  },
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { title: "Finish signing in · StudyLamb" },
      { name: "description", content: "Open your StudyLamb sign-in or password reset link." },
      { property: "og:title", content: "Finish signing in · StudyLamb" },
      { property: "og:description", content: "Open your StudyLamb sign-in or password reset link." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Confirm,
});

type LinkType = "recovery" | "magiclink";

const asLink = (hash?: string, type?: string): { hash: string; type: LinkType } | null =>
  hash && (type === "recovery" || type === "magiclink") ? { hash, type } : null;

function Confirm() {
  const nav = useNavigate();
  const { token_hash, type } = Route.useSearch();
  const [state, setState] = useState<"checking" | "reset" | "signin" | "bad">("checking");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const verified = useRef(false);
  const link = useRef(asLink(token_hash, type));

  // The link is used only when the student presses the button. Email apps that open links to scan them can't use it up first.
  useEffect(() => {
    setState(!link.current ? "bad" : link.current.type === "recovery" ? "reset" : "signin");
  }, []);

  const verify = async () => {
    if (verified.current) return true;
    if (!link.current) return false;
    const { error } = await supabase.auth.verifyOtp({ token_hash: link.current.hash, type: link.current.type });
    if (error) return false;
    verified.current = true;
    return true;
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (!(await verify())) { setBusy(false); return setState("bad"); }
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return void toast.error(/different|same/i.test(error.message) ? "Not yet. Pick a password you haven't used before." : "Not yet. Try a longer password with letters and numbers.");
    toast.success("New password saved. You're signed in.");
    nav({ to: "/courses", replace: true });
  };

  const signIn = async () => {
    setBusy(true);
    const ok = await verify();
    setBusy(false);
    if (!ok) return setState("bad");
    nav({ to: "/courses", replace: true });
  };

  return (
    <main className="page auth-page flex min-h-dvh flex-col justify-center">
      <div className="mb-8 text-center"><div className="flex justify-center"><BrandLogo /></div><h1 className="page-title mt-4">StudyLamb</h1></div>
      <div className="gummy-card space-y-3">
        {state === "checking" && <p>Opening your link…</p>}
        {state === "bad" && (
          <>
            <h2 className="text-lg font-bold">This link can't be used</h2>
            <p>Reset links work once and stop working after a while. Ask for a new one and use the newest email.</p>
            <Button asChild className="gummy-btn w-full" data-variant="primary"><Link to="/auth">Get a new link</Link></Button>
          </>
        )}
        {state === "signin" && (
          <>
            <h2 className="text-lg font-bold">Welcome to StudyLamb</h2>
            <p>Your email is confirmed. Tap below to open your classes.</p>
            <Button type="button" className="gummy-btn w-full" data-variant="primary" disabled={busy} onClick={signIn}>{busy ? "Opening…" : "Open StudyLamb"}</Button>
          </>
        )}
        {state === "reset" && (
          <form onSubmit={save} className="space-y-3">
            <h2 className="text-lg font-bold">Choose a new password</h2>
            <label htmlFor="new-password" className="block text-sm font-bold text-foreground">New password</label>
            <input id="new-password" autoFocus className="gummy-input !mt-1" type="password" required minLength={6} placeholder="At least 6 characters" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
            <Button type="submit" className="gummy-btn w-full" data-variant="primary" disabled={busy}>{busy ? "Saving…" : "Save password"}</Button>
          </form>
        )}
      </div>
    </main>
  );
}
