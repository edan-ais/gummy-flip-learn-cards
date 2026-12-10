import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { refreshReminders } from "@/lib/reminders";
import { acceptInvite } from "@/lib/friends.functions";
import { syncWidgets } from "@/lib/widget-sync";
import { supabase } from "@/integrations/supabase/client";
import { useAutoCheckIn } from "@/lib/auto-checkin";
import { AppTabBar, AppTopBar } from "@/components/study/Shell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.href } });
    return { user: data.user };
  },
  component: Shell,
});

function Shell() {
  const { user } = Route.useRouteContext();
  const { pathname } = useLocation();
  const inClass = pathname.startsWith("/exam/");
  useAutoCheckIn(user.id);
  useEffect(() => {
    supabase.from("exams").select("title,exam_date").eq("is_sample", false).not("exam_date", "is", null).then(({ data }) =>
      refreshReminders((data ?? []).map((e) => ({ title: e.title, date: String(e.exam_date).slice(0, 10) }))).catch(() => undefined));
  }, [user.id]);
  const accept = useServerFn(acceptInvite);
  const qc = useQueryClient();
  useEffect(() => {
    const j = localStorage.getItem("sl_join");
    if (!j) return;
    localStorage.removeItem("sl_join");
    accept({ data: { inviter: j } }).then((r) => {
      if (r.ok && !r.already) toast.success(`You and ${r.name} are now friends`);
      qc.invalidateQueries({ queryKey: ["friends"] });
    }).catch(() => localStorage.setItem("sl_join", j));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);
  useEffect(() => {
    syncWidgets();
    const on = () => document.visibilityState === "visible" && syncWidgets();
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  const name = String(user.user_metadata?.name ?? user.email ?? "");
  return (
    <>
      {!inClass && !pathname.startsWith("/profile") && !pathname.startsWith("/settings") && !pathname.startsWith("/friends") && <AppTopBar name={name} />}
      <Outlet />
      {!inClass && <AppTabBar />}
    </>
  );
}
