import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { warmData, warmImages } from "@/lib/prefetch";
import { coursesQuery, pickContinueExam } from "@/lib/courses";
import { askForReminders, isNativeApp, markRemindersAsked, refreshReminders, reminderStatus, remindersAsked, remindersOn } from "@/lib/reminders";
import { refreshSmartReminders } from "@/lib/smart-reminders";
import { registerForPush } from "@/lib/push";
import { RemindDialog } from "@/components/study/RemindDialog";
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
  // Existing members never saw the reminder ask (it arrived after they joined):
  // show it once as a pop-up, only in the installed app, only when the phone has not already decided.
  const [showRemind, setShowRemind] = useState(false);
  useEffect(() => {
    if (!isNativeApp() || remindersAsked()) return;
    const t = window.setTimeout(() => {
      reminderStatus().then((st) => {
        markRemindersAsked();
        if (st === "off") setShowRemind(true);
      }).catch(() => undefined);
    }, 2500);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    supabase.from("exams").select("title,exam_date").eq("is_sample", false).not("exam_date", "is", null).then(({ data }) =>
      refreshReminders((data ?? []).map((e) => ({ title: e.title, date: String(e.exam_date).slice(0, 10) }))).catch(() => undefined));
    refreshSmartReminders(remindersOn()).catch(() => undefined);
    void registerForPush();
  }, [user.id]);
  const router = useRouter();
  const qc = useQueryClient();
  useEffect(() => {
    // Warm up the main screens in the background so tapping a tab shows it right away.
    const warm = () => {
      ["/courses", "/quest", "/leaderboard", "/subscription", "/profile", "/friends", "/streak"].forEach((to) => void router.preloadRoute({ to } as never).catch(() => undefined));
      // Warm the exam the Classes screen features, so tapping in shows it right away too.
      void qc.ensureQueryData(coursesQuery).then((data) => {
        let last: string | null = null;
        try { last = localStorage.getItem(`studylamb.continue.${user.id}`); } catch { /* Storage can be disabled. */ }
        const pick = pickContinueExam(data, last);
        if (pick) void router.preloadRoute({ to: "/exam/$examId", params: { examId: pick.exam.id } } as never).catch(() => undefined);
      }).catch(() => undefined);
    };
    const ric = (window as unknown as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback;
    const id = ric ? ric(warm) : window.setTimeout(warm, 1500);
    return () => { if (!ric) clearTimeout(id); };
  }, [router, qc, user.id]);
  const pickRemind = async (yes: boolean) => {
    setShowRemind(false);
    if (!yes) return;
    const r = await askForReminders(15);
    if (r === "on") toast.success("Reminders are on. Lamby will nudge you gently.");
    else if (r === "denied") toast.error("Notifications are blocked. Allow them in your phone's Settings app under StudyLamb.");
    else if (r === "unavailable") toast.error("Reminders need the latest StudyLamb app. Update and try again.");
  };
  const accept = useServerFn(acceptInvite);
  useEffect(() => { warmData(qc, user.id); warmImages(); }, [qc, user.id]);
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
      {showRemind && <RemindDialog open minutes={15} onPick={(yes) => { void pickRemind(yes); }} />}
    </>
  );
}
