import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { BellRing, Check, ChevronLeft, Copy, Flame, Gift, Link2, MessageSquare, Share2, UserPlus, Users, BookOpen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { clearNudges, nudgeFriend, shareClass, FRIEND_INVITE_PRIZE } from "@/lib/friends.functions";
import { inviteFromContacts, inviteLink, shareInvite, useFriends } from "@/lib/friends";
import { StudyDialog } from "@/components/study/StudyDialog";
import { Avatar } from "./profile";

export const Route = createFileRoute("/_authenticated/friends")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Friends · StudyLamb" }, { property: "og:title", content: "Friends · StudyLamb" }, { property: "og:description", content: "Study with friends and keep each other going." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "description", content: "Study with friends and keep each other going." }] }),
  component: FriendsPage,
});

function FriendsPage() {
  const { user } = Route.useRouteContext();
  const router = useRouter();
  const qc = useQueryClient();
  const { data, isLoading } = useFriends();
  const nudge = useServerFn(nudgeFriend);
  const clear = useServerFn(clearNudges);
  const [sharing, setSharing] = useState<{ id: string; name: string } | null>(null);
  const link = inviteLink(user.id);
  const invite = async () => {
    const r = await shareInvite(user.id);
    if (r === "copied") toast.success("Invite copied. Paste it in a message.");
  };
  const poke = async (id: string, name: string) => {
    try {
      const r = await nudge({ data: { friendId: id } });
      toast.success(r.ok ? `Nudged ${name}` : `You already nudged ${name} today`);
      qc.invalidateQueries({ queryKey: ["friends"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't send that. Try again."); }
  };
  return (
    <main className="page friends-page">
      <div className="profile-toprow">
        <button className="gummy-icon" onClick={() => router.history.back()} aria-label="Back"><ChevronLeft /></button>
      </div>
      <h1 className="friends-title">Friends</h1>

      {!!data?.nudges.length && (
        <section className="gummy-card friend-nudge" role="status">
          <BellRing size={24} aria-hidden />
          <span>{data.nudges.map((n) => n.name).filter((v, i, a) => a.indexOf(v) === i).join(", ")} want{data.nudges.length === 1 ? "s" : ""} you to study today.</span>
          <button className="gummy-icon" aria-label="Dismiss" onClick={async () => { await clear(); qc.invalidateQueries({ queryKey: ["friends"] }); }}><Check size={18} /></button>
        </section>
      )}

      <section className="gummy-card friend-invite animate-rise">
        <Gift size={34} aria-hidden />
        <p className="friend-invite-line">Invite a friend, get <strong>{FRIEND_INVITE_PRIZE} BrainBucks</strong></p>
        <button className="gummy-btn w-full" data-variant="primary" onClick={invite}><Share2 size={18} aria-hidden /> Invite friends</button>
        <div className="friend-invite-row">
          <button className="gummy-btn" data-variant="ghost" onClick={() => void inviteFromContacts(user.id)}><MessageSquare size={18} aria-hidden /> Contacts</button>
          <button className="gummy-btn" data-variant="ghost" onClick={async () => { await navigator.clipboard?.writeText(link); toast.success("Link copied"); }}><Copy size={18} aria-hidden /> Copy link</button>
        </div>
      </section>

      <h2 className="eyebrow friends-eyebrow">Your crew{data ? ` · ${data.friends.length}` : ""}</h2>
      {isLoading && <p className="friends-empty">Loading…</p>}
      {data && !data.friends.length && (
        <div className="gummy-card friends-empty-card"><Users size={32} aria-hidden /><p>No friends yet. Send your invite.</p></div>
      )}
      <ul className="friend-list">
        {data?.friends.map((f) => (
          <li key={f.id} className="gummy-card friend-row">
            <Avatar name={f.name} src={f.avatar} className="friend-avatar" />
            <div className="friend-main">
              <strong>{f.name}</strong>
              <span className="friend-sub">
                <Flame size={15} className="streak-icon" aria-hidden /> {f.streak}
                {f.together > 0 && <><Link2 size={15} aria-hidden /> {f.together} together</>}
              </span>
            </div>
            {f.studiedToday
              ? <span className="friend-done" aria-label="Studied today"><Check size={16} aria-hidden /> Done</span>
              : <button className="gummy-icon" onClick={() => poke(f.id, f.name)} aria-label={`Nudge ${f.name}`}><BellRing size={18} /></button>}
            <button className="gummy-icon" onClick={() => setSharing({ id: f.id, name: f.name })} aria-label={`Share a class with ${f.name}`}><BookOpen size={18} /></button>
          </li>
        ))}
      </ul>
      {sharing && <ShareClass friend={sharing} onClose={() => setSharing(null)} />}
    </main>
  );
}

function ShareClass({ friend, onClose }: { friend: { id: string; name: string }; onClose: () => void }) {
  const share = useServerFn(shareClass);
  const [busy, setBusy] = useState<string | null>(null);
  const { data } = useQuery({
    queryKey: ["my-classes"],
    queryFn: async () => (await supabase.from("courses").select("id,title").eq("is_sample", false).order("created_at")).data ?? [],
  });
  const go = async (id: string) => {
    setBusy(id);
    try { const r = await share({ data: { courseId: id, friendId: friend.id } }); toast.success(`Shared ${r.title} with ${friend.name}`); onClose(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't share. Try again."); }
    finally { setBusy(null); }
  };
  return (
    <StudyDialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }} title={`Share with ${friend.name}`} description="Pick a class to send.">
      <div className="share-class-list">
        {data && !data.length && <p className="friends-empty">You have no classes yet.</p>}
        {data?.map((c) => (
          <button key={c.id} className="gummy-btn w-full" data-variant="ghost" disabled={!!busy} onClick={() => go(c.id)}>
            <UserPlus size={18} aria-hidden /> {c.title}
          </button>
        ))}
      </div>
    </StudyDialog>
  );
}
