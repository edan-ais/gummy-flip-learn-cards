import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getFriends } from "@/lib/friends.functions";

export const INVITE_ORIGIN = "https://studylamb.waiwiser.com";
export const inviteLink = (uid: string) => `${INVITE_ORIGIN}/auth?join=${uid}`;
export const inviteText = (link: string) => `Study with me on StudyLamb! Join with my link and we both build streaks: ${link}`;

export function useFriends() {
  const get = useServerFn(getFriends);
  return useQuery({ queryKey: ["friends"], staleTime: 30_000, queryFn: () => get({ data: { tz: new Date().getTimezoneOffset() } }) });
}

/** Opens the phone's share sheet (Messages, WhatsApp, contacts). Falls back to a text message link, then copy. */
export async function shareInvite(uid: string): Promise<"shared" | "copied" | "sms"> {
  const link = inviteLink(uid), text = inviteText(link);
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share) {
    try { await nav.share({ title: "StudyLamb", text, url: link }); return "shared"; } catch (e) { if ((e as Error).name === "AbortError") return "shared"; }
  }
  try { await navigator.clipboard.writeText(text); return "copied"; } catch { /* fall through */ }
  window.location.href = `sms:?&body=${encodeURIComponent(text)}`;
  return "sms";
}
