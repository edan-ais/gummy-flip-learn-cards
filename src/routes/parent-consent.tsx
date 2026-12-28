import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/study/BrandLogo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { giveParentConsent } from "@/lib/consent.functions";

export const Route = createFileRoute("/parent-consent")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }, { title: "Parent permission · StudyLamb" }] }),
  component: ParentConsent,
});

function ParentConsent() {
  const nav = useNavigate();
  const [token, setToken] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [childName, setChildName] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);

  useEffect(() => { setToken(window.location.hash.slice(1)); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agree || !token) return;
    setBusy(true);
    const r = await giveParentConsent({ data: { token, password: pw, childName, consent: true } }).catch(() => null);
    if (!r?.ok) {
      setBusy(false);
      if (r?.reason === "link") return setBad(true);
      return void toast.error(r?.reason === "exists" ? "This email already has a StudyLamb account. Sign in or reset the password." : "Not yet. Please try again.");
    }
    const signed = await supabase.auth.signInWithPassword({ email: r.email, password: pw });
    toast.success("Account created.");
    nav({ to: signed.error ? "/auth" : "/courses", replace: true });
  };

  return (
    <main id="main-content" className="page auth-page flex min-h-dvh flex-col justify-center">
      <div className="mb-8 text-center"><div className="flex justify-center"><BrandLogo /></div><h1 className="page-title mt-4">Parent permission</h1></div>
      <div className="gummy-card space-y-3">
        {bad || token === "" ? (
          <>
            <h2 className="text-lg font-bold">This link can't be used</h2>
            <p>Permission links stop working after 48 hours. Your child can send you a new one from StudyLamb.</p>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <p>Your child is under 13 and wants to use StudyLamb, a study app from wAIwiser. No account exists yet. It is created only if you agree.</p>
            <p><strong>What we collect:</strong> your email (used to sign in), a password, your child's first name if you add it, their age, the classes, notes, photos, documents and voice notes they add, their study activity, and any purchases.</p>
            <p><strong>How it's used:</strong> to run the app and build study material. Notes are processed by our AI and speech providers only to make that material. We don't sell data, show ads, or use creator tracking for children under 13.</p>
            <p><strong>Your choices:</strong> see, correct or delete your child's data, or take back permission, any time. Delete the account in Settings or write to us from this email. Details in the <Link to="/privacy">Privacy Policy</Link> and <Link to="/terms">Terms</Link>.</p>
            <label htmlFor="child-name" className="block text-sm font-bold text-foreground">Child's first name (optional)</label>
            <input id="child-name" className="gummy-input !mt-1" value={childName} maxLength={60} onChange={(e) => setChildName(e.target.value)} />
            <label htmlFor="parent-password" className="block text-sm font-bold text-foreground">Create a password</label>
            <input id="parent-password" className="gummy-input !mt-1" type="password" required minLength={6} placeholder="At least 6 characters" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <label className="flex items-start gap-3 text-sm font-bold text-foreground">
              <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>I am this child's parent or legal guardian, and I consent to StudyLamb collecting and using their information as described above.</span>
            </label>
            <Button type="submit" className="gummy-btn w-full" data-variant="primary" disabled={!agree || pw.length < 6 || busy || !token}>{busy ? "Creating…" : "I consent, create the account"}</Button>
            <p className="caption">Don't agree? Close this page. Nothing is created.</p>
          </form>
        )}
      </div>
    </main>
  );
}
