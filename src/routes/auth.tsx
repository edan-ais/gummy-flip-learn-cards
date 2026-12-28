import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MailCheck } from "lucide-react";
import { BrandLogo } from "@/components/study/BrandLogo";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { studyPasswordReset, studySignUp } from "@/lib/hubl.functions";
import { isUnder13, markUnder13, markedUnder13 } from "@/lib/consent";
import { useAskParent } from "@/components/study/AskParent";

type Search = { redirect?: string };
const safe = (r?: string) => (r && r.startsWith("/") && !r.startsWith("//") ? r : "/courses");

export const Route = createFileRoute("/auth")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => ({ redirect: typeof s.redirect === "string" ? s.redirect : undefined }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { title: "Sign in · StudyLamb" },
      { name: "description", content: "Sign in to your classes, exams and study progress." },
      { property: "og:title", content: "Sign in · StudyLamb" },
      { property: "og:description", content: "Sign in to your classes, exams and study progress." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Auth,
});

function Auth() {
  const { redirect } = Route.useSearch();
  const nav = useNavigate();
  const [mode, setMode] = useState<"in" | "up" | "forgot" | "sent">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [age, setAge] = useState("");
  // Set once the age is submitted (never while typing), and kept for this device.
  const [child, setChild] = useState(false);
  useEffect(() => { setChild(markedUnder13()); }, []);
  const parent = useAskParent(age);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => data.session && nav({ to: safe(redirect), replace: true }));
    const { data } = supabase.auth.onAuthStateChange((e) => {
      if (e === "SIGNED_IN") nav({ to: safe(redirect), replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const em = email.trim().toLowerCase();
    if (mode === "up") await studySignUp({ data: { email: em, password: pw, age: Number(age) } }).catch(() => null);
    let r = await supabase.auth.signInWithPassword({ email: em, password: pw });
    if (r.error && mode === "up") { await new Promise((ok) => setTimeout(ok, 1200)); r = await supabase.auth.signInWithPassword({ email: em, password: pw }); }
    setBusy(false);
    if (r.error) return toast.error(mode === "up" ? "Not yet. Check your email, or try signing in." : r.error.message);
    if (mode === "up") await supabase.auth.updateUser({ data: { age: Number(age) } }).catch(() => null);
  };

  // Age is asked on its own, before any email or password.
  const [ageDone, setAgeDone] = useState(false);
  const submitAge = (e: React.FormEvent) => {
    e.preventDefault();
    if (isUnder13(age)) { markUnder13(); setChild(true); }
    setAgeDone(true);
  };

  const forgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await studyPasswordReset({ data: { email: email.trim().toLowerCase() } }).catch(() => null);
    setBusy(false);
    setMode("sent");
  };

  return (
    <main id="main-content" className="page auth-page flex min-h-dvh flex-col justify-center">
      <div className="mb-8 text-center animate-rise">
        <div className="flex justify-center"><BrandLogo /></div>
        <h1 className="page-title mt-4">StudyLamb</h1>
        <p className="mt-2 text-muted-foreground">Recall it. Draw it. Hear it.</p>
      </div>
      {mode === "sent" ? (
        <div className="gummy-card auth-sent space-y-3 animate-pop" role="status">
          <span className="auth-sent-icon" aria-hidden><MailCheck size={30} /></span>
          <h2>Check your email</h2>
          <p>If <strong>{email.trim().toLowerCase()}</strong> has a StudyLamb account, we just sent a link to choose a new password.</p>
          <ol>
            <li>Open the email called <strong>Reset your StudyLamb password</strong>.</li>
            <li>Tap <strong>Choose a new password</strong>.</li>
            <li>Type your new password and save it.</li>
          </ol>
          <p className="caption">It can take a minute. Look in your spam or junk folder too.</p>
          <Button type="button" className="gummy-btn w-full" data-variant="primary" onClick={() => setMode("in")}>Back to sign in</Button>
          <Button variant="link" type="button" className="w-full text-center text-sm font-bold text-primary" onClick={() => setMode("forgot")}>Use a different email or send it again</Button>
        </div>
      ) : mode === "forgot" ? (
        <div className="gummy-card space-y-3 animate-pop">
          <form onSubmit={forgot} className="space-y-3">
            <h2 className="text-lg font-bold">Reset your password</h2>
            <p className="text-muted-foreground">Type the email you signed up with. We'll send you a link to choose a new password.</p>
            <label htmlFor="reset-email" className="block text-sm font-bold text-foreground">Email</label>
            <input id="reset-email" autoFocus className="gummy-input !mt-1" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <Button type="submit" className="gummy-btn w-full" data-variant="primary" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</Button>
          </form>
          <Button variant="link" type="button" className="w-full text-center text-sm font-bold text-primary" onClick={() => setMode("in")}>Back to sign in</Button>
        </div>
      ) : mode === "up" && child ? (
        <div className="gummy-card space-y-3 animate-pop">
          {parent.state === "sent" ? (
            <p role="status">We emailed your grown-up. When they say yes, they'll make your account.</p>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); void parent.send(); }} className="space-y-3">
              <h2 className="text-lg font-bold">Ask a grown-up to help</h2>
              <p className="text-muted-foreground">You're under 13, so a parent or guardian has to say yes first. We'll only use their email to ask them.</p>
              <label htmlFor="parent-email" className="block text-sm font-bold text-foreground">Parent's email</label>
              <input id="parent-email" className="gummy-input !mt-1" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" required value={parent.email} onChange={(e) => parent.setEmail(e.target.value)} />
              {parent.state === "failed" && <p role="alert">We couldn't send the email. Please try again later.</p>}
              <Button type="submit" className="gummy-btn w-full" data-variant="primary" disabled={!parent.valid || parent.state === "sending"}>{parent.state === "sending" ? "Sending…" : "Ask my parent"}</Button>
            </form>
          )}
          <Button variant="link" type="button" className="w-full text-center text-sm font-bold text-primary" onClick={() => setMode("in")}>Have an account? Sign in</Button>
        </div>
      ) : mode === "up" && !ageDone ? (
        <div className="gummy-card space-y-3 animate-pop">
          <form onSubmit={submitAge} className="space-y-3">
            <label htmlFor="auth-age" className="block text-sm font-bold text-foreground">How old are you?</label>
            <input id="auth-age" className="gummy-input !mt-1" inputMode="numeric" required placeholder="Age" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} />
            <p className="caption">We'll use this to tune your study plan to your level. It's never shown to other users.</p>
            <Button type="submit" className="gummy-btn w-full" data-variant="primary" disabled={!age || Number(age) < 5}>Continue</Button>
          </form>
          <Button variant="link" type="button" className="w-full text-center text-sm font-bold text-primary" onClick={() => setMode("in")}>Have an account? Sign in</Button>
        </div>
      ) : (
        <div className="gummy-card space-y-3 animate-pop">
          <form onSubmit={submit} className="space-y-3">
            <label htmlFor="auth-email" className="block text-sm font-bold text-foreground">Email</label>
            <input id="auth-email" className="gummy-input !mt-1" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <label htmlFor="auth-password" className="block text-sm font-bold text-foreground">Password</label>
            <input id="auth-password" className="gummy-input !mt-1" type="password" required minLength={6} placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === "in" ? "current-password" : "new-password"} />
            <Button type="submit" className="gummy-btn w-full" data-variant="primary" disabled={busy}>
              {mode === "in" ? "Sign in" : "Create account"}
            </Button>
          </form>
          {mode === "in" && <Button variant="outline" type="button" className="gummy-btn w-full" data-variant="ghost" onClick={() => setMode("forgot")}>Forgot password?</Button>}
          <Button variant="link" type="button" className="w-full text-center text-sm font-bold text-primary" onClick={() => setMode(mode === "in" ? "up" : "in")}>
            {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
          </Button>
        </div>
      )}
      <p className="mt-8 text-center text-xs font-bold text-muted-foreground">Powered by waiwiser</p>
    </main>
  );
}
