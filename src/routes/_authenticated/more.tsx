import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Settings2, User, LifeBuoy, ScrollText, ShieldCheck, Accessibility, LogOut, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/more")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Account and help · StudyLamb" },
    { name: "description", content: "Your StudyLamb profile, settings and help." },
    { property: "og:title", content: "Account and help · StudyLamb" },
    { property: "og:description", content: "Your StudyLamb profile, settings and help." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: More,
});

const ROWS = [
  { to: "/profile", label: "Your profile", icon: User },
  { to: "/settings", label: "Settings", icon: Settings2 },
  { to: "/support", label: "Help Center", icon: LifeBuoy },
  { to: "/terms", label: "Terms", icon: ScrollText },
  { to: "/privacy", label: "Privacy Policy", icon: ShieldCheck },
  { to: "/accessibility", label: "Accessibility", icon: Accessibility },
] as const;

function More() {
  const nav = useNavigate();
  const qc = useQueryClient();
  return (
    <main className="page more-page">
      <ul className="gummy-card divide-y p-0">
        {ROWS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="more-row">
              <Icon size={20} aria-hidden />
              <span className="flex-1 font-bold">{label}</span>
              <ChevronRight size={18} className="text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <button
        className="gummy-btn mt-6 w-full"
        data-variant="ghost"
        onClick={async () => {
          await qc.cancelQueries();
          qc.clear();
          await supabase.auth.signOut();
          nav({ to: "/auth", replace: true });
        }}
      >
        <LogOut size={18} aria-hidden /> Sign out
      </button>
    </main>
  );
}
